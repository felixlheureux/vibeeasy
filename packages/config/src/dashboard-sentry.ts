/** Public build projection only; upload/read credentials never enter Vite. */
export function buildDashboardSentryConfig(
  source: NodeJS.ProcessEnv,
  deploy: boolean,
) {
  if (!deploy)
    return { dsn: "", release: "local", environment: "local", ingestion: "" };
  const dsn = source.SENTRY_CONTROL_PANEL_DSN?.trim() ?? "";
  let url: URL;
  try {
    url = new URL(dsn);
    if (
      url.protocol !== "https:" ||
      !/^[a-z0-9]+$/i.test(url.username) ||
      url.password ||
      url.port ||
      !/^o[0-9]+\.ingest(?:\.[a-z]+)?\.sentry\.io$/.test(url.hostname) ||
      !/^\/[0-9]+$/.test(url.pathname) ||
      url.search ||
      url.hash
    )
      throw new Error();
  } catch {
    throw new Error(
      "CONFIGURATION: Missing or invalid SENTRY_CONTROL_PANEL_DSN",
    );
  }
  if (
    !/^[0-9a-f]{40}$/.test(source.VIBEEASY_RELEASE ?? "") ||
    source.VIBEEASY_ENVIRONMENT !== "development"
  )
    throw new Error(
      "CONFIGURATION: Dashboard requires exact release and development environment",
    );
  return {
    dsn,
    release: source.VIBEEASY_RELEASE ?? "",
    environment: source.VIBEEASY_ENVIRONMENT,
    ingestion: `https://${url.host}/api${url.pathname}/envelope/`,
  };
}
