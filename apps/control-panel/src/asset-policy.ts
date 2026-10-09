/** One asset policy for the Worker and compiled-consumer browser proof. */
export function dashboardAssetContentSecurityPolicy(previewBaseHost: string) {
  return `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src https://*.${previewBaseHost}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
}
