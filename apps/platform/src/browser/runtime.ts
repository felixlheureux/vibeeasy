/** Internal provider coordinate; never serialized into a public result. */
export type BrowserSessionHandle = string;

import type {
  BrowserAction,
  BrowserInteractResult,
  BrowserScreenshotInput,
} from "@vibeeasy/contracts";

export type BrowserPreviewState =
  | "ready"
  | "page_missing"
  | "page_crashed"
  | "access_invalid"
  | "session_gone";

export interface BrowserRuntime {
  acquire(allowedHostname: string): Promise<BrowserSessionHandle>;
  alive(handle: BrowserSessionHandle): Promise<boolean>;
  validatePreview(
    handle: BrowserSessionHandle,
    origin: string,
    projectPublicId: string,
  ): Promise<BrowserPreviewState>;
  openPreview(
    handle: BrowserSessionHandle,
    bootstrapUrl: string,
    origin: string,
    replaceCrashedPage?: boolean,
    beforeNavigate?: () => Promise<void>,
  ): Promise<void>;
  close(handle: BrowserSessionHandle): Promise<void>;
  interact(
    handle: BrowserSessionHandle,
    origin: string,
    action: BrowserAction,
  ): Promise<BrowserInteractResult>;
  screenshot(
    handle: BrowserSessionHandle,
    origin: string,
    size: Pick<BrowserScreenshotInput, "width" | "height">,
  ): Promise<Uint8Array>;
}
