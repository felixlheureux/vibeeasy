import { createWriteStream, type WriteStream } from "node:fs";
import { resolve } from "node:path";
import type { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import { cleanTerminal, LOG_POLICY, SERVICES, type ServiceId } from "./local-dev-services.ts";

export class ServiceOutput {
  private readonly file: WriteStream;
  private bytes = 0;
  private failed = false;
  private truncated = false;
  private pending = new Set<Promise<void>>();

  constructor(readonly id: ServiceId, directory: string, private readonly visible: () => boolean) {
    this.file = createWriteStream(resolve(directory, `${id}.log`), { flags: "wx", mode: 0o600, highWaterMark: 64 * 1024 });
    this.file.on("error", (error) => this.fail(error));
  }

  private fail(error: Error): void {
    if (this.failed) return;
    this.failed = true;
    console.error(`${SERVICES[this.id].label} recorder failed: ${error.message}`);
  }

  private async record(line: string, stderr: boolean): Promise<void> {
    const safe = cleanTerminal(line);
    const text = `${SERVICES[this.id].label}${stderr ? " [stderr]" : ""} ${safe}\n`;
    if (this.visible()) (stderr ? process.stderr : process.stdout).write(text);
    if (this.failed || this.truncated) return;
    const bytes = Buffer.byteLength(text);
    if (this.bytes + bytes > LOG_POLICY.maxFileBytes) {
      this.truncated = true;
      const notice = `${SERVICES[this.id].label} [recording stopped: ${LOG_POLICY.maxFileBytes} byte limit]\n`;
      console.error(notice.trimEnd());
      this.file.write(notice);
      return;
    }
    this.bytes += bytes;
    if (!this.file.write(text)) await new Promise<void>((done) => this.file.once("drain", done));
  }

  attach(stream: Readable | null, stderr: boolean): void {
    if (!stream) return;
    const task = (async () => {
      const decoder = new StringDecoder("utf8");
      let partial = "";
      for await (const chunk of stream) {
        partial += decoder.write(chunk as Buffer);
        let split = partial.indexOf("\n");
        while (split !== -1) {
          await this.record(partial.slice(0, split).replace(/\r$/, ""), stderr);
          partial = partial.slice(split + 1);
          split = partial.indexOf("\n");
        }
        if (Buffer.byteLength(partial) > LOG_POLICY.maxLineBytes) {
          await this.record(`${partial.slice(0, LOG_POLICY.maxLineBytes)} [line truncated]`, stderr);
          partial = "";
        }
      }
      partial += decoder.end();
      if (partial) await this.record(partial, stderr);
    })().catch((error) => this.fail(error instanceof Error ? error : new Error(String(error))));
    this.pending.add(task);
    void task.finally(() => this.pending.delete(task));
  }

  async close(): Promise<void> {
    await Promise.all(this.pending);
    await new Promise<void>((done) => this.file.end(done));
  }
}
