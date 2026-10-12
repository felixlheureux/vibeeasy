declare const __VIBEEASY_SENTRY_INGESTION__: string;

/** One asset policy for the Worker and compiled-consumer browser proof. */
export function dashboardAssetContentSecurityPolicy(previewBaseHost: string) {
  const ingestion =
    typeof __VIBEEASY_SENTRY_INGESTION__ === "string"
      ? __VIBEEASY_SENTRY_INGESTION__
      : "";
  return `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'${ingestion ? ` ${ingestion}` : ""}; frame-src https://*.${previewBaseHost}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
}
