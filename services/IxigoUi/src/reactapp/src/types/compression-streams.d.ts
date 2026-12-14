// DecompressionStream is in every browser the UI supports, but not in the DOM types of TypeScript 4.9.
// Remove this file once TypeScript is upgraded (its lib.dom has it from 5.x).
declare class DecompressionStream {
  constructor(format: "gzip" | "deflate" | "deflate-raw");
  readonly readable: ReadableStream<Uint8Array>;
  readonly writable: WritableStream<Uint8Array>;
}
