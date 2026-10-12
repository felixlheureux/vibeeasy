import type { Envelope } from "@sentry/react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorBoundary } from "react-error-boundary";
import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import {
  ApiFailure,
  ContractFailure,
  HttpFailure,
  MutationOutcomeUnknown,
  NetworkFailure,
  RequestCancelled,
} from "@/lib/api/client";
import { initializeBrowserReporting, reportUnexpectedError } from "./report";
import * as adapter from "./sentry";

vi.mock("@/lib/env", () => ({
  browserSentryConfig: {
    dsn: "https://public@o1.ingest.sentry.io/3",
    release: "a".repeat(40),
    environment: "development",
  },
}));

it("uses the actual SDK once, keeps expected failures quiet, and excludes private context", async () => {
  const envelopes: Envelope[] = [];
  const create = adapter.createBrowserDefectReporter;
  const native = create(
    {
      dsn: "https://public@o1.ingest.sentry.io/3",
      release: "a".repeat(40),
      environment: "development",
    },
    location.origin,
    () => ({
      send: async (envelope) => {
        envelopes.push(envelope);
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  );
  const setup = vi
    .spyOn(adapter, "createBrowserDefectReporter")
    .mockReturnValue(native);
  initializeBrowserReporting();
  initializeBrowserReporting();
  expect(setup).toHaveBeenCalledTimes(1);
  for (const error of [
    new HttpFailure(401),
    new NetworkFailure(),
    new ContractFailure(),
    new MutationOutcomeUnknown(),
    new RequestCancelled(),
    new ZodError([]),
    new DOMException("private", "AbortError"),
    new ApiFailure({
      type: "https://vibeeasy.dev/problems/auth.required",
      status: 401,
      code: "auth.required",
      title: "private",
      detail: "private",
      retry: "after_user_action",
    }),
  ])
    reportUnexpectedError(error, { boundary: "route" });
  await native.flush(2000);
  expect(envelopes).toHaveLength(0);
  const secrets = [
    "cookie-fixture",
    "password-fixture",
    "search-fixture",
    "https://preview.invalid/?token=preview-fixture",
    "customer-source-fixture",
  ];
  const error = Object.assign(new TypeError(secrets.join(" ")), {
    source: secrets,
    form: secrets,
    cause: new Error(secrets.join(" ")),
  });
  error.stack = `TypeError: ${error.message}\n    at privateFunction (${location.origin}/assets/index-test.js:12:9)\n    at ${secrets[3]}:1:2`;
  document.cookie = "test=cookie-fixture";
  history.replaceState({}, "", "/?search=search-fixture");
  const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});
  console.info(secrets.join(" "));
  consoleInfo.mockRestore();
  reportUnexpectedError(error, { boundary: "route" });
  reportUnexpectedError(error, { boundary: "app" });
  await native.flush(2000);
  expect(envelopes).toHaveLength(1);
  const body = JSON.stringify(envelopes);
  for (const secret of secrets) expect(body).not.toContain(secret);
  expect(body).not.toContain("privateFunction");
  const event = envelopes[0]?.[1][0]?.[1];
  expect(event).toMatchObject({
    release: "a".repeat(40),
    environment: "development",
    tags: { service: "control-panel", boundary: "route" },
    exception: {
      values: [
        {
          type: "TypeError",
          value: "Unexpected control-panel defect",
          stacktrace: {
            frames: [
              {
                filename: `${location.origin}/assets/index-test.js`,
                lineno: 12,
                colno: 9,
              },
            ],
          },
        },
      ],
    },
  });
  expect(event).toHaveProperty("user", { geo: {} });
  expect(body).toContain('"infer_ip":"never"');
  for (const key of [
    "request",
    "breadcrumbs",
    "extra",
    "contexts",
    "transaction",
  ])
    expect(event).not.toHaveProperty(key);
  history.replaceState({}, "", "/");
  document.cookie = "test=; Max-Age=0";
  setup.mockRestore();
});

describe("reporting failure", () => {
  it("preserves boundary fallback and user recovery when transport rejects", async () => {
    const native = adapter.createBrowserDefectReporter(
      {
        dsn: "https://public@o1.ingest.sentry.io/3",
        release: "a".repeat(40),
        environment: "development",
      },
      location.origin,
      () => ({
        send: async () => {
          throw new Error("blocked");
        },
        flush: async () => false,
      }),
    );
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let broken = true;
    function Defect() {
      if (broken) throw new Error("private");
      return <p>Recovered</p>;
    }
    render(
      <ErrorBoundary
        onError={(error) => native.report(error, { boundary: "app" })}
        fallbackRender={({ resetErrorBoundary }) => (
          <button
            type="button"
            onClick={() => {
              broken = false;
              resetErrorBoundary();
            }}
          >
            Try again
          </button>
        )}
      >
        <Defect />
      </ErrorBoundary>,
    );
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeTruthy();
    await native.flush(2000);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Recovered")).toBeTruthy();
    consoleError.mockRestore();
  });
});
