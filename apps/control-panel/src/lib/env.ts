import { dashboardQueryPolicy } from "@vibeeasy/config/browser";

/** No public upstream URL is needed: browser requests use same-origin routes. */
export const browserConfig = dashboardQueryPolicy;

// Public copy-only connection value, projected by Vite from the selected profile.
// It is never a browser fetch target or credential.
declare const __VIBEEASY_MCP_RESOURCE_URL__: string;
export const assistantConnectionUrl = __VIBEEASY_MCP_RESOURCE_URL__;

declare const __VIBEEASY_PREVIEW_BASE_HOST__: string;
declare const __VIBEEASY_PREVIEW_HOST_PREFIX__: string;
export const previewCoordinates = {
  baseHost: __VIBEEASY_PREVIEW_BASE_HOST__,
  prefix: __VIBEEASY_PREVIEW_HOST_PREFIX__,
};

// The single public build projection; no raw environment reads in browser source.
declare const __VIBEEASY_SENTRY_CONFIG__: {
  dsn: string;
  release: string;
  environment: string;
  ingestion: string;
};
export const browserSentryConfig = __VIBEEASY_SENTRY_CONFIG__;
