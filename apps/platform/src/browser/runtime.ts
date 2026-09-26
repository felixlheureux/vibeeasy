/** Internal provider coordinate; never serialized into a public result. */
export type BrowserSessionHandle = string;

export interface BrowserRuntime {
  acquire(allowedHostname: string): Promise<BrowserSessionHandle>;
  alive(handle: BrowserSessionHandle): Promise<boolean>;
  openPreview(
    handle: BrowserSessionHandle,
    bootstrapUrl: string,
    origin: string,
  ): Promise<void>;
  close(handle: BrowserSessionHandle): Promise<void>;
}
