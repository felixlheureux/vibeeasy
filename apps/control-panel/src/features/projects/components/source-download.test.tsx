import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId, type ProjectResource } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { HttpFailure } from "@/lib/api/client";
import { initializeBrowserReporting } from "@/lib/errors/report";
import * as adapter from "@/lib/errors/sentry";
import { AccountScopeProvider } from "@/lib/query/scope";
import { downloadProjectSource } from "../api";
import { SourceConversionFailure } from "../source-download/diagnostics";
import { SourceDownloadError } from "../source-download/errors";
import { SourceDownload } from "./source-download";

vi.mock("@/lib/env", () => ({
  browserSentryConfig: {
    dsn: "https://public@o1.ingest.sentry.io/3",
    release: "a".repeat(40),
    environment: "test",
  },
}));
vi.mock("../api", () => ({ downloadProjectSource: vi.fn() }));
const project: ProjectResource = {
  id: newId("project"),
  object: "project",
  name: "Long / unsafe Project",
  slug: "source",
  database_enabled: false,
  development_state: "unknown",
  checkpoint_available: true,
  created_at: "",
  updated_at: "",
  last_activity_at: "",
};
function open(value = project, isCurrent = () => true) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AccountScopeProvider value={{ accountScope: "a", isCurrent }}>
        <SourceDownload project={value} />
      </AccountScopeProvider>
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});
it.each([false, undefined])(
  "disables absent/unknown checkpoint %s without a request",
  async (available) => {
    open({ ...project, checkpoint_available: available });
    const button = screen.getByRole("button", { name: "Download source code" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByText(
        available === false
          ? "Save a checkpoint before downloading."
          : /availability is unknown/,
      ),
    ).toBeTruthy();
    await userEvent.click(button);
    expect(downloadProjectSource).not.toHaveBeenCalled();
  },
);
it("downloads an archived Project once with verified commit filename and releases the URL", async () => {
  let finish!: (value: { blob: Blob; commit: string }) => void;
  vi.mocked(downloadProjectSource).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:owned");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function () {
      expect(this.download).toBe("Long-unsafe-Project-aaaaaaaaaaaa.zip");
      expect(this.isConnected).toBe(true);
    });
  open({ ...project, archived_at: "2026-10-11" });
  await userEvent.click(
    screen.getByRole("button", { name: "Download source code" }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Preparing source ZIP…" }),
  );
  expect(downloadProjectSource).toHaveBeenCalledTimes(1);
  finish({ blob: new Blob(["zip"]), commit: "a".repeat(40) });
  await screen.findByText(/Source ZIP prepared/);
  await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:owned"));
  expect(create).toHaveBeenCalledTimes(1);
  expect(click).toHaveBeenCalledTimes(1);
});
it.each(["cancel", "unmount", "account"])(
  "discards late ZIP on %s",
  async (mode) => {
    let finish!: (value: { blob: Blob; commit: string }) => void;
    let signal!: AbortSignal;
    let current = true;
    vi.mocked(downloadProjectSource).mockImplementation((_id, input) => {
      signal = input;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const create = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:owned");
    const view = open(project, () => current);
    await userEvent.click(
      screen.getByRole("button", { name: "Download source code" }),
    );
    if (mode === "cancel")
      await userEvent.click(
        screen.getByRole("button", { name: "Cancel download" }),
      );
    else if (mode === "unmount") view.unmount();
    else current = false;
    finish({ blob: new Blob(["zip"]), commit: "a".repeat(40) });
    await waitFor(() => expect(downloadProjectSource).toHaveBeenCalledTimes(1));
    expect(create).not.toHaveBeenCalled();
    if (mode !== "account") expect(signal.aborted).toBe(true);
  },
);
it.each([
  new HttpFailure(403),
  new HttpFailure(409),
  new HttpFailure(413),
  new SourceDownloadError("integrity"),
  new SourceDownloadError("invalid_archive"),
])("shows safe download failure %s without saving", async (error) => {
  vi.mocked(downloadProjectSource).mockRejectedValue(error);
  const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:owned");
  open();
  await userEvent.click(
    screen.getByRole("button", { name: "Download source code" }),
  );
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(create).not.toHaveBeenCalled();
  expect(
    screen
      .getByRole("button", { name: "Download source code" })
      .hasAttribute("disabled"),
  ).toBe(false);
});

it("reports one actual safe conversion envelope through the current download consumer and ignores stale failure", async () => {
  const envelopes: unknown[] = [];
  const reporter = adapter.createBrowserDefectReporter(
    {
      dsn: "https://public@o1.ingest.sentry.io/3",
      release: "a".repeat(40),
      environment: "test",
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
  vi.spyOn(adapter, "createBrowserDefectReporter").mockReturnValue(reporter);
  initializeBrowserReporting();
  const original = new TypeError("source-file-canary password=secret-canary", {
    cause: new RangeError("archive-text-canary"),
  });
  const failure = new SourceConversionFailure("zip.add", original);
  expect(failure.cause).toBe(original);
  vi.mocked(downloadProjectSource).mockRejectedValue(failure);
  const create = vi.spyOn(URL, "createObjectURL");
  open();
  await userEvent.click(
    screen.getByRole("button", { name: "Download source code" }),
  );
  await waitFor(() =>
    expect(
      screen.getByText("Source conversion is unavailable in this browser."),
    ).toBeTruthy(),
  );
  await reporter.flush(2000);
  expect(envelopes).toHaveLength(1);
  const body = JSON.stringify(envelopes);
  expect(body).toContain("zip.add");
  expect(body).toContain("TypeError");
  expect(body).toContain("RangeError");
  expect(body).toContain("untrusted error text");
  expect(body).not.toMatch(
    /source-file-canary|secret-canary|archive-text-canary/,
  );
  expect(create).not.toHaveBeenCalled();
  cleanup();
  let rejectOld: ((error: Error) => void) | undefined;
  let current = true;
  vi.mocked(downloadProjectSource).mockImplementation(
    () =>
      new Promise((_, reject) => {
        rejectOld = reject;
      }),
  );
  open(project, () => current);
  await userEvent.click(
    screen.getByRole("button", { name: "Download source code" }),
  );
  current = false;
  rejectOld?.(new SourceConversionFailure("worker.error", original));
  await reporter.flush(2000);
  expect(envelopes).toHaveLength(1);
  expect(create).not.toHaveBeenCalled();
});
