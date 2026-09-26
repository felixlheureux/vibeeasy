/** Internal provider coordinate; never serialized into a public result. */
export type BrowserSessionHandle = string;

import type { BrowserAction } from "@vibeeasy/protocol";

export interface BrowserRuntime {
  acquire(allowedHostname: string): Promise<BrowserSessionHandle>;
  alive(handle: BrowserSessionHandle): Promise<boolean>;
  openPreview(
    handle: BrowserSessionHandle,
    bootstrapUrl: string,
    origin: string,
  ): Promise<void>;
  close(handle: BrowserSessionHandle): Promise<void>;
  interact(
    handle: BrowserSessionHandle,
    origin: string,
    action: BrowserAction,
  ): Promise<{ status: "applied"; url: string }>;
}
