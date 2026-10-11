import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId, type ProjectResource } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { HttpFailure } from "@/lib/api/client";
import { AccountScopeProvider } from "@/lib/query/scope";
import { downloadProjectSource } from "../api";
import { SourceDownloadError } from "../source-download/errors";
import { SourceDownload } from "./source-download";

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
