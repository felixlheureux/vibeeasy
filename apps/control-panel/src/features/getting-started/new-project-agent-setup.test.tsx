import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { assistantConnectionUrl } from "@/lib/env";
import { assistantGuides } from "./guides";
import { NewProjectAgentSetup } from "./new-project-agent-setup";
import { buildNewProjectPrompt, buildProjectPrompt } from "./project-prompt";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("distinguishes new intent from existing continuation and bounds creation and payment permission", () => {
  const prompt = buildNewProjectPrompt();
  expect(prompt).toContain("build a new application");
  expect(prompt).toContain("goals, users, features and appearance");
  expect(prompt).toContain("current included catalog");
  expect(prompt).toContain(
    "existing matching Project; ask before continuing it",
  );
  expect(prompt).toContain("When I’m ready to build, create one new Project");
  expect(prompt).toContain("Brainstorming alone is not permission to create");
  expect(prompt).toContain("build and test it");
  expect(prompt).toContain("Live in the VibeEasy dashboard");
  expect(prompt).toContain("Never purchase upgrades, incur charges");
  expect(prompt).toContain("passwords or payment tokens");
  expect(prompt).toContain("quota is full");
  expect(prompt).toContain("If creation is unconfirmed, check my Projects");
  expect(prompt).not.toMatch(
    /prj_|public ID|already exists|<name>|https?:|workspace\.|projects\./,
  );
  expect(buildProjectPrompt({ name: "Existing" })).toContain(
    "The Project already exists",
  );
});

it("copies without a provider and reuses every guide without connection, creation or network effects", async () => {
  const user = userEvent.setup();
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue();
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<NewProjectAgentSetup />);
  expect(screen.queryByRole("textbox")).toBeNull();
  const policy = screen.getByText(
    "VibeEasy officially supports ChatGPT and Claude. Other AI assistants are not officially supported and may not work correctly.",
  );
  expect(policy).toBeVisible();
  expect(
    screen
      .getAllByRole("radio")
      .map((radio) => radio.closest("label")?.textContent),
  ).toEqual(["ChatGPT", "Claude", "Other (unsupported)"]);
  expect(
    policy.compareDocumentPosition(
      screen.getByRole("group", { name: "AI assistant" }),
    ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.queryByRole("radio", { name: "Gemini" })).toBeNull();
  expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  expect(clipboard).toHaveBeenLastCalledWith(buildNewProjectPrompt());
  expect(
    screen.getByText("Copied—paste it into your assistant."),
  ).toBeVisible();
  for (const guide of assistantGuides) {
    await user.click(screen.getByRole("radio", { name: guide.name }));
    expect(screen.getByText(guide.availability)).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Copy connection URL" }),
    );
    expect(clipboard).toHaveBeenLastCalledWith(assistantConnectionUrl);
    if (guide.openUrl) {
      const link = screen.getByRole("link", {
        name: guide.openLabel ?? `Open ${guide.name}`,
      });
      expect(link).toHaveAttribute("href", guide.openUrl);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  }
  await user.click(screen.getByRole("button", { name: "Already connected" }));
  expect(screen.queryByRole("radio")).toBeNull();
  expect(
    screen.getByRole("heading", { name: "3. Send your Project prompt" }),
  ).toHaveFocus();
  expect(
    screen.getByText(/Opening your assistant does not send/),
  ).toBeVisible();
  expect(
    screen.queryByText(/^(Connected|Project created|Building|Published)$/),
  ).toBeNull();
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  expect(clipboard).toHaveBeenLastCalledWith(buildNewProjectPrompt());
  await user.click(
    screen.getByRole("button", { name: "Show connection steps" }),
  );
  expect(
    screen.getByRole("radio", { name: "Other (unsupported)" }),
  ).toBeChecked();
  expect(fetch).not.toHaveBeenCalled();
});

it("leaves manual copy after denial or missing clipboard and resets selection on account/route teardown", async () => {
  const user = userEvent.setup();
  const write = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValue(new Error("denied"));
  const view = render(<NewProjectAgentSetup key="account-a" />);
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  expect(
    await screen.findByText(/Could not copy. Select the text/),
  ).toBeVisible();
  expect(
    screen.getByText(buildNewProjectPrompt(), { normalizer: (text) => text }),
  ).toBeVisible();
  await user.click(screen.getByRole("radio", { name: "ChatGPT" }));
  let finish: (() => void) | undefined;
  write.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  view.rerender(<NewProjectAgentSetup key="account-b" />);
  await act(async () => {
    finish?.();
  });
  expect(screen.queryByText(/Copied—/)).toBeNull();
  expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Already connected" }));
  view.rerender(<NewProjectAgentSetup key="new-route-entry" />);
  expect(
    screen.getByRole("button", { name: "Already connected" }),
  ).toBeVisible();
  write.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  view.unmount();
  await act(async () => {
    finish?.();
  });
  render(<NewProjectAgentSetup />);
  expect(screen.queryByText(/Copied—/)).toBeNull();
  vi.spyOn(navigator, "clipboard", "get").mockReturnValue(
    undefined as unknown as Clipboard,
  );
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  expect(
    await screen.findByText(/Could not copy. Select the text/),
  ).toBeVisible();
});

it("keeps both handoffs focused on product preferences, verified interactions and truthful release consequences", () => {
  for (const prompt of [
    buildNewProjectPrompt(),
    buildProjectPrompt({ name: "Existing", projectId: newId("project") }),
    buildProjectPrompt({ name: "Existing", idea: "Show salon services" }),
  ]) {
    expect(prompt).toContain(
      "Ask only missing questions about my goals, users, features and appearance",
    );
    expect(prompt).toContain("choose routine technical details yourself");
    expect(prompt).toContain("Inspect current source");
    expect(prompt).toContain("including its requested interactions");
    expect(prompt).toContain("what remains unverified");
    expect(prompt).toContain("Live in the VibeEasy dashboard");
    expect(prompt).toContain("Only call it Live after confirming the release");
    expect(prompt).toContain(
      "You may save and release stable work when appropriate",
    );
    expect(prompt).toContain("saving queues an update");
    expect(prompt).toContain("Only call it Live after confirming the release");
    expect(prompt).toContain("Never purchase upgrades, incur charges");
    expect(prompt).toContain("included option is unavailable or quota is full");
    expect(prompt).not.toMatch(
      /React|Astro|D1|Git|framework|https?:|workspace\.|projects\./,
    );
  }
});
