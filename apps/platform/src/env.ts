import type { ParsedPreviewHost } from "@vibeeasy/protocol";

export type Env = Cloudflare.Env & {
  PLATFORM_URL?: string;
  PREVIEW_BASE_HOST?: string;
  API_HOSTNAME?: string;
  PROJECT_PREVIEW?: ParsedPreviewHost;
};
