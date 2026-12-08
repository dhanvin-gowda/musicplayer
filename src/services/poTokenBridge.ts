export interface BotGuardSnapshotPayload {
  program: string;
  globalName: string;
  interpreterJavascript: string;
}

export interface PoTokenWebViewRunner {
  runCommand: (command: Record<string, unknown>) => void;
}

type PendingResolver = {
  resolve: (value: string) => void;
  reject: (reason?: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
};

let runnerRef: PoTokenWebViewRunner | null = null;
let isWebViewReady = false;
let readyWaiters: Array<() => void> = [];
let seqCounter = 0;
const pendingRequests = new Map<string, PendingResolver>();

function flushReadyWaiters(): void {
  const waiters = readyWaiters;
  readyWaiters = [];
  for (const fn of waiters) {
    fn();
  }
}

async function waitForRunnerReady(timeoutMs = 5000): Promise<PoTokenWebViewRunner | null> {
  if (runnerRef && isWebViewReady) {
    return runnerRef;
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve(runnerRef && isWebViewReady ? runnerRef : null);
    }, timeoutMs);

    readyWaiters.push(() => {
      clearTimeout(timer);
      resolve(runnerRef);
    });
  });
}

function sendRpc(command: Record<string, unknown>, timeoutMs = 8000): Promise<string> {
  return waitForRunnerReady(5000).then((runner) => {
    if (!runner) {
      return Promise.reject(new Error('PO token WebView runner is unavailable.'));
    }

    const requestId = `pot-${++seqCounter}-${Date.now()}`;
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingRequests.delete(requestId);
        reject(new Error(`PO token WebView command timed out (${String(command.type)})`));
      }, timeoutMs);

      pendingRequests.set(requestId, { resolve, reject, timer });
      runner.runCommand({ ...command, requestId });
    });
  });
}

export const poTokenBridge = {
  registerRunner(runner: PoTokenWebViewRunner | null): void {
    runnerRef = runner;
    if (!runner) {
      isWebViewReady = false;
      for (const [, entry] of pendingRequests) {
        clearTimeout(entry.timer);
        entry.reject(new Error('PO token runner unmounted.'));
      }
      pendingRequests.clear();
    }
  },

  markReady(): void {
    isWebViewReady = true;
    flushReadyWaiters();
  },

  handleMessage(rawData: string): void {
    try {
      const msg = JSON.parse(rawData) as {
        type?: string;
        requestId?: string;
        value?: string;
        error?: string;
      };

      if (msg.type === 'READY') {
        poTokenBridge.markReady();
        return;
      }

      if (!msg.requestId) return;
      const pending = pendingRequests.get(msg.requestId);
      if (!pending) return;

      clearTimeout(pending.timer);
      pendingRequests.delete(msg.requestId);

      if (msg.error) {
        pending.reject(new Error(msg.error));
      } else {
        pending.resolve(msg.value ?? '');
      }
    } catch {
      // Ignore malformed WebView bridge messages
    }
  },

  initBotGuardAndSnapshot(payload: BotGuardSnapshotPayload): Promise<string> {
    return sendRpc(
      {
        type: 'INIT_VM',
        program: payload.program,
        globalName: payload.globalName,
        interpreterJavascript: payload.interpreterJavascript,
      },
      10000
    );
  },

  initMinter(integrityToken: string): Promise<boolean> {
    return sendRpc(
      {
        type: 'INIT_MINTER',
        integrityToken,
      },
      6000
    ).then((res) => res === 'ok');
  },

  mint(contentBinding: string): Promise<string> {
    return sendRpc(
      {
        type: 'MINT',
        contentBinding,
      },
      5000
    );
  },
};
