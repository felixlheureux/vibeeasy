import { dashboardQueryPolicy } from "@vibeeasy/config/browser";

/** No public upstream URL is needed: browser requests use same-origin routes. */
export const browserConfig = dashboardQueryPolicy;

// Public copy-only connection value, projected by Vite from the selected profile.
// It is never a browser fetch target or credential.
declare const __VIBEEASY_MCP_RESOURCE_URL__: string;
export const assistantConnectionUrl = __VIBEEASY_MCP_RESOURCE_URL__;
