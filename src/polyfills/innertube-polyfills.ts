import 'react-native-get-random-values';
import 'event-target-polyfill';

const g = globalThis as Record<string, unknown>;

if (typeof g.CustomEvent !== 'function') {
  const EventCtor = g.Event as new (
    type: string,
    eventInitDict?: { bubbles?: boolean; cancelable?: boolean; composed?: boolean }
  ) => Event;

  class CustomEventPolyfill<T = unknown> extends EventCtor {
    detail: T | null;

    constructor(
      type: string,
      params?: { bubbles?: boolean; cancelable?: boolean; composed?: boolean; detail?: T }
    ) {
      super(type, params);
      this.detail = params?.detail ?? null;
    }
  }

  g.CustomEvent = CustomEventPolyfill;
}

if (typeof g.crypto === 'object' && g.crypto !== null) {
  const cryptoObj = g.crypto as Crypto & { randomUUID?: () => string };
  if (typeof cryptoObj.randomUUID !== 'function' && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.randomUUID = () => {
      const bytes = new Uint8Array(16);
      cryptoObj.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
      return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
    };
  }
}

if (typeof g.TextDecoder !== 'function') {
  class Utf8TextDecoder {
    decode(input?: ArrayBufferView | ArrayBuffer | null): string {
      if (!input) return '';
      const bytes =
        input instanceof ArrayBuffer
          ? new Uint8Array(input)
          : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      let out = '';
      for (let i = 0; i < bytes.length; i += 1) {
        const b1 = bytes[i];
        if (b1 < 0x80) {
          out += String.fromCharCode(b1);
        } else if (b1 >= 0xc0 && b1 < 0xe0 && i + 1 < bytes.length) {
          const b2 = bytes[++i];
          out += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f));
        } else if (b1 >= 0xe0 && b1 < 0xf0 && i + 2 < bytes.length) {
          const b2 = bytes[++i];
          const b3 = bytes[++i];
          out += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f));
        } else if (b1 >= 0xf0 && i + 3 < bytes.length) {
          const b2 = bytes[++i];
          const b3 = bytes[++i];
          const b4 = bytes[++i];
          const cp =
            (((b1 & 0x07) << 18) |
              ((b2 & 0x3f) << 12) |
              ((b3 & 0x3f) << 6) |
              (b4 & 0x3f)) -
            0x10000;
          out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        }
      }
      return out;
    }
  }

  g.TextDecoder = Utf8TextDecoder;
}
