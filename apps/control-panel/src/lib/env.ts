import { dashboardQueryPolicy } from "@vibeeasy/config/browser";

/** No public upstream URL is needed: browser requests use same-origin routes. */
export const browserConfig = dashboardQueryPolicy;
