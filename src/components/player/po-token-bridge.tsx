import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { poTokenBridge } from '@/services/poTokenBridge';

const BOTGUARD_HOST_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body>
<script>
(function () {
  var webPoSignalOutput = [];
  var mintCallback = null;

  function postResult(requestId, value, error) {
    if (!window.ReactNativeWebView) return;
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'RPC_RESULT',
      requestId: requestId,
      value: value || '',
      error: error ? String(error) : undefined
    }));
  }

  function base64ToU8(b64) {
    var mod = String(b64 || '').replace(/[-_.]/g, function (m) {
      return m === '-' ? '+' : m === '_' ? '/' : '=';
    });
    var bin = atob(mod);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }

  function u8ToBase64Url(u8) {
    var chunks = [];
    for (var i = 0; i < u8.length; i++) {
      chunks.push(String.fromCharCode(u8[i]));
    }
    return btoa(chunks.join('')).replace(/\\+/g, '-').replace(/\\//g, '_');
  }

  async function handleInitVm(cmd) {
    var scriptCode = cmd.interpreterJavascript;
    var globalName = cmd.globalName;
    var program = cmd.program;
    if (!scriptCode || !globalName || !program) {
      throw new Error('Missing BotGuard challenge parameters');
    }

    (new Function(scriptCode))();

    var vm = window[globalName];
    if (!vm || typeof vm.a !== 'function') {
      throw new Error('BotGuard VM unavailable in WebView');
    }

    var asyncSnapshotFn = null;
    var vmSetupCallback;
    var setupPromise = new Promise(function (resolve) {
      vmSetupCallback = function (fn) {
        asyncSnapshotFn = fn;
        resolve(fn);
      };
    });

    var noop = function () {};
    var loggerFns = [noop, noop, noop, noop, noop];
    await vm.a(program, vmSetupCallback, true, undefined, noop, [[], []], undefined, false, loggerFns);

    await Promise.race([
      setupPromise,
      new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('BotGuard setup timed out')); }, 5000);
      })
    ]);

    if (typeof asyncSnapshotFn !== 'function') {
      throw new Error('BotGuard asyncSnapshotFunction missing');
    }

    webPoSignalOutput = [];
    mintCallback = null;

    var snapshotResult = await new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error('BotGuard snapshot timed out'));
      }, 5000);
      asyncSnapshotFn(function (resp) {
        clearTimeout(timer);
        resolve(resp);
      }, [undefined, undefined, webPoSignalOutput, undefined]);
    });

    return snapshotResult;
  }

  async function handleInitMinter(cmd) {
    var getMinter = webPoSignalOutput && webPoSignalOutput[0];
    if (typeof getMinter !== 'function') {
      throw new Error('WebPO minter signal missing');
    }
    var bytes = base64ToU8(cmd.integrityToken);
    var fn = await getMinter(bytes);
    if (typeof fn !== 'function') {
      throw new Error('WebPO mint callback invalid');
    }
    mintCallback = fn;
    return 'ok';
  }

  async function handleMint(cmd) {
    if (typeof mintCallback !== 'function') {
      throw new Error('WebPO minter not initialized');
    }
    var bindingBytes = new TextEncoder().encode(String(cmd.contentBinding || ''));
    var out = await mintCallback(bindingBytes);
    if (!out || !(out instanceof Uint8Array)) {
      throw new Error('Invalid minted PO bytes');
    }
    return u8ToBase64Url(out);
  }

  window.__runPoCommand = async function (cmd) {
    var reqId = cmd && cmd.requestId;
    try {
      var result = '';
      if (cmd.type === 'INIT_VM') {
        result = await handleInitVm(cmd);
      } else if (cmd.type === 'INIT_MINTER') {
        result = await handleInitMinter(cmd);
      } else if (cmd.type === 'MINT') {
        result = await handleMint(cmd);
      }
      postResult(reqId, result, undefined);
    } catch (err) {
      postResult(reqId, '', err && err.message ? err.message : String(err));
    }
  };

  if (window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'READY' }));
  }
})();
</script>
</body>
</html>`;

export function PoTokenBridge() {
  const webViewRef = useRef<WebView<{}>>(null);

  useEffect(() => {
    poTokenBridge.registerRunner({
      runCommand(command) {
        const serialized = JSON.stringify(command);
        webViewRef.current?.injectJavaScript(
          `window.__runPoCommand && window.__runPoCommand(${serialized}); true;`
        );
      },
    });

    return () => {
      poTokenBridge.registerRunner(null);
    };
  }, []);

  const onMessage = (event: WebViewMessageEvent) => {
    poTokenBridge.handleMessage(event.nativeEvent.data);
  };

  return (
    <View style={styles.hiddenContainer} pointerEvents="none">
      <WebView<{}>
        ref={webViewRef}
        source={{
          html: BOTGUARD_HOST_HTML,
          baseUrl: 'https://www.youtube.com',
        }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        onMessage={onMessage}
        style={styles.hiddenWebView}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hiddenContainer: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    left: -10,
    top: -10,
    overflow: 'hidden',
  },
  hiddenWebView: {
    width: 1,
    height: 1,
    backgroundColor: 'transparent',
  },
});
