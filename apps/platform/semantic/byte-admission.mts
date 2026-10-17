import { Transform } from "node:stream";

const MAX_FRAME_BYTES = 8 * 1024 * 1024;

// The pinned reader buffers incomplete headers/bodies without a limit. Admit only
// bounded frame bytes before it can allocate; the library still parses and dispatches.
export class BoundedFrameStream extends Transform {
  private header: number[] = [];
  private remaining = 0;
  private complete = true;
  override _transform(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
    try {
      let offset = 0;
      while (offset < chunk.length) {
        if (this.remaining > 0) {
          const count = Math.min(this.remaining, chunk.length - offset);
          this.push(chunk.subarray(offset, offset + count));
          this.remaining -= count;
          offset += count;
          if (this.remaining === 0) this.complete = true;
          continue;
        }
        this.complete = false;
        const byte = chunk[offset++]!;
        this.header.push(byte);
        if (this.header.length > 8192) throw new Error("language_server_output_limit");
        const length = this.header.length;
        if (length < 4 || this.header[length - 4] !== 13 || this.header[length - 3] !== 10 ||
            this.header[length - 2] !== 13 || this.header[length - 1] !== 10) continue;
        const text = Buffer.from(this.header).toString("ascii");
        const lengths = text.slice(0, -4).split("\r\n").filter(line => /^Content-Length:/i.test(line));
        const declared = lengths.length === 1 ? Number(/^Content-Length: (\d+)$/i.exec(lengths[0]!)?.[1]) : NaN;
        if (!Number.isSafeInteger(declared) || declared < 1 || declared + length > MAX_FRAME_BYTES)
          throw new Error("language_server_frame_invalid");
        this.push(Buffer.from(this.header));
        this.header = [];
        this.remaining = declared;
      }
      callback();
    } catch (error) { callback(error instanceof Error ? error : new Error("language_server_frame_invalid", { cause: error })); }
  }
  override _flush(callback: (error?: Error | null) => void) {
    callback(this.complete ? undefined : new Error("language_server_frame_invalid"));
  }
}
