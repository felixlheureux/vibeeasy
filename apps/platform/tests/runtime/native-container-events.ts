import { StringDecoder } from "node:string_decoder";

export type Creation = { id: string; name: string; image: string };

// Fixture-local safety bounds. Exceeding either fails acceptance rather than
// discarding ownership evidence and reporting successful cleanup.
const MAX_EVENT_LINE_BYTES = 16 * 1024;
const MAX_CREATIONS = 2048;

export class ContainerCreations {
  private readonly decoder = new StringDecoder("utf8");
  private pending = "";
  private readonly records = new Map<string, Creation>();

  append(chunk: Buffer): Creation[] {
    this.pending += this.decoder.write(chunk);
    const added: Creation[] = [];
    for (;;) {
      const end = this.pending.indexOf("\n");
      if (end === -1) break;
      const line = this.pending.slice(0, end);
      this.pending = this.pending.slice(end + 1);
      if (Buffer.byteLength(line) > MAX_EVENT_LINE_BYTES)
        throw new Error("Native Docker event line exceeded its bound");
      if (!line) continue;
      const event = JSON.parse(line);
      const { ID: id, Attributes: attributes } = event.Actor ?? {};
      if (
        event.Type !== "container" ||
        event.Action !== "create" ||
        typeof id !== "string" ||
        !/^[0-9a-f]{64}$/.test(id) ||
        typeof attributes?.name !== "string" ||
        typeof attributes?.image !== "string"
      )
        throw new Error("Invalid native Docker creation event");
      if (this.records.has(id)) continue;
      if (this.records.size === MAX_CREATIONS)
        throw new Error("Native Docker creation count exceeded its bound");
      const creation = { id, name: attributes.name, image: attributes.image };
      this.records.set(id, creation);
      added.push(creation);
    }
    if (Buffer.byteLength(this.pending) > MAX_EVENT_LINE_BYTES)
      throw new Error("Native Docker event line exceeded its bound");
    return added;
  }

  finish(): void {
    if (this.pending || this.decoder.end())
      throw new Error("Incomplete native Docker creation event");
  }

  owned(image: string): Creation[] {
    const mains = [...this.records.values()].filter((c) => c.image === image);
    const proxies = new Set(mains.map((c) => `${c.name}-proxy`));
    return [...this.records.values()].filter(
      (c) => c.image === image || proxies.has(c.name),
    );
  }
}
