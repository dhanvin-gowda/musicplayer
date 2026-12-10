declare module 'crypto' {
  export function randomUUID(): string;
  export function randomBytes(size: number): Uint8Array & {
    readUInt32BE(offset?: number): number;
  };
}
