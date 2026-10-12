import {
  buildDashboardSentryConfig,
  buildSentryUploadEnv,
} from "@vibeeasy/config";
import { expect, it } from "vitest";

const source = {
  SENTRY_CONTROL_PANEL_DSN: "https://public@o1.ingest.us.sentry.io/3",
  VIBEEASY_RELEASE: "a".repeat(40),
  VIBEEASY_ENVIRONMENT: "development",
  SENTRY_AUTH_TOKEN: "upload-only",
  SENTRY_VERIFICATION_TOKEN: "read-only",
  SENTRY_ORG: "org",
  SENTRY_CONTROL_PANEL_PROJECT: "dashboard",
};
it("projects only intentional public browser fields and isolates upload credentials", () => {
  expect(buildDashboardSentryConfig(source, true)).toEqual({
    dsn: source.SENTRY_CONTROL_PANEL_DSN,
    release: source.VIBEEASY_RELEASE,
    environment: "development",
    ingestion: "https://o1.ingest.us.sentry.io/api/3/envelope/",
  });
  expect(buildSentryUploadEnv("control_panel", source)).toMatchObject({
    SENTRY_PROJECT: "dashboard",
    SENTRY_AUTH_TOKEN: "upload-only",
  });
  expect(buildSentryUploadEnv("control_panel", source)).not.toHaveProperty(
    "SENTRY_CONTROL_PANEL_DSN",
  );
  expect(buildSentryUploadEnv("control_panel", source)).not.toHaveProperty(
    "SENTRY_VERIFICATION_TOKEN",
  );
  expect(buildDashboardSentryConfig(source, false)).toEqual({
    dsn: "",
    release: "local",
    environment: "local",
    ingestion: "",
  });
});
it("fails before deployment for missing or invalid public coordinates", () => {
  for (const patch of [
    { SENTRY_CONTROL_PANEL_DSN: "" },
    { SENTRY_CONTROL_PANEL_DSN: "https://public@evil.invalid/3" },
    {
      SENTRY_CONTROL_PANEL_DSN: `${source.SENTRY_CONTROL_PANEL_DSN}?token=private`,
    },
    { SENTRY_CONTROL_PANEL_DSN: "https://public:secret@o1.ingest.sentry.io/3" },
    { VIBEEASY_RELEASE: "dirty" },
    { VIBEEASY_ENVIRONMENT: "production" },
  ])
    expect(() =>
      buildDashboardSentryConfig({ ...source, ...patch }, true),
    ).toThrow("CONFIGURATION:");
});
