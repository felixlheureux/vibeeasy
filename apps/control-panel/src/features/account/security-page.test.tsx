import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { App } from "@/app/app";

const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
  http.get("/api/account", () =>
    HttpResponse.json({ email: "person@example.com" }),
  ),
);
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());
async function open() {
  window.history.replaceState({}, "", "/account/security");
  render(<App />);
  await screen.findByRole("heading", { name: "Security" });
}
async function fill(
  current = "current bytes",
  next = "new bytes",
  confirm = next,
) {
  await userEvent.type(screen.getByLabelText("Current password"), current);
  await userEvent.type(
    screen.getByLabelText("New password", { exact: true }),
    next,
  );
  await userEvent.type(screen.getByLabelText("Confirm new password"), confirm);
}
const submit = () =>
  screen.getByRole("button", { name: "Change password", exact: true });

describe("Security controls", () => {
  it("groups the two operations with visible consequences and password-manager fields", async () => {
    await open();
    expect(
      screen.getByRole("region", { name: "Password", exact: true }),
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Other sessions", exact: true }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Changing your password also signs out/),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Sign out other sessions" })
        .getAttribute("aria-describedby"),
    ).toBe("sessions-description");
    expect(screen.queryByRole("alert")).toBeNull();
    for (const [name, autocomplete] of [
      ["Current password", "current-password"],
      ["New password", "new-password"],
      ["Confirm new password", "new-password"],
    ]) {
      const input = screen.getByLabelText(name, { exact: true });
      expect(input.getAttribute("type")).toBe("password");
      expect(input.getAttribute("autocomplete")).toBe(autocomplete);
    }
  });
  it("explains session-pending overlap without clearing the unsent password form", async () => {
    let settle: () => void = () => {};
    const blocked = new Promise<void>((resolve) => {
      settle = resolve;
    });
    let sessions = 0;
    let passwords = 0;
    server.use(
      http.post("/api/account/revoke-other-sessions", async () => {
        sessions++;
        await blocked;
        return new HttpResponse(null, { status: 204 });
      }),
      http.post("/api/account/change-password", () => {
        passwords++;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await open();
    await fill();
    await userEvent.dblClick(
      screen.getByRole("button", { name: "Sign out other sessions" }),
    );
    await waitFor(() => expect(sessions).toBe(1));
    await screen.findByText(
      "Wait for other sessions to be signed out before changing your password.",
    );
    expect((submit() as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(
      screen.getByLabelText("Confirm new password"),
      "{Enter}",
    );
    expect(passwords).toBe(0);
    settle();
    await screen.findByText("Other sessions signed out.");
    expect(
      (screen.getByLabelText("Current password") as HTMLInputElement).value,
    ).toBe("current bytes");
    expect(
      screen.queryByText(
        "Wait for other sessions to be signed out before changing your password.",
      ),
    ).toBeNull();
  });
  it.each(["change-password", "revoke-other-sessions"])(
    "fences a late %s result after route teardown",
    async (operation) => {
      let settle: () => void = () => {};
      const blocked = new Promise<void>((resolve) => {
        settle = resolve;
      });
      let requests = 0;
      server.use(
        http.post(`/api/account/${operation}`, async () => {
          requests++;
          await blocked;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      await open();
      await fill();
      await userEvent.click(
        operation === "change-password"
          ? submit()
          : screen.getByRole("button", { name: "Sign out other sessions" }),
      );
      await waitFor(() => expect(requests).toBe(1));
      await userEvent.click(
        screen.getByRole("link", { name: "Account", exact: true }),
      );
      await screen.findByText("person@example.com");
      settle();
      await userEvent.click(
        screen.getByRole("link", { name: "Security", exact: true }),
      );
      await screen.findByLabelText("Current password");
      expect(
        (screen.getByLabelText("Current password") as HTMLInputElement).value,
      ).toBe("");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText("Password updated")).toBeNull();
      expect(screen.queryByText("Sessions signed out")).toBeNull();
      expect(requests).toBe(1);
    },
  );
  it("retains the mounted form and focus when another tab changes appearance", async () => {
    await open();
    await fill();
    const current = screen.getByLabelText("Current password");
    current.focus();
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "vibeeasy-appearance",
        newValue: "dark",
      }),
    );
    await waitFor(() =>
      expect(document.documentElement.classList.contains("dark")).toBe(true),
    );
    expect(screen.getByLabelText("Current password")).toBe(current);
    expect((current as HTMLInputElement).value).toBe("current bytes");
    expect(document.activeElement).toBe(current);
    expect(
      (
        screen.getByLabelText("New password", {
          exact: true,
        }) as HTMLInputElement
      ).value,
    ).toBe("new bytes");
    localStorage.removeItem("vibeeasy-appearance");
    document.documentElement.classList.remove("dark", "light");
  });
  it("validates canonical password and UI-only confirmation before one Enter submission, clearing secrets on success", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/account/change-password", async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await open();
    expect(
      screen
        .getByRole("link", { name: "Security", exact: true })
        .getAttribute("aria-current"),
    ).toBe("page");
    await userEvent.click(submit());
    expect(bodies).toEqual([]);
    await fill("old", "short", "different");
    await userEvent.click(submit());
    await screen.findByText("Must be at least 8 characters long.");
    await screen.findByText("Passwords must match.");
    expect(bodies).toEqual([]);
    await userEvent.clear(
      screen.getByLabelText("New password", { exact: true }),
    );
    await userEvent.type(
      screen.getByLabelText("New password", { exact: true }),
      " new bytes ",
    );
    await userEvent.clear(screen.getByLabelText("Confirm new password"));
    await userEvent.type(
      screen.getByLabelText("Confirm new password"),
      " new bytes {Enter}",
    );
    await screen.findByText(
      "Password changed. Your other sessions were signed out.",
    );
    expect(bodies).toEqual([
      { current_password: "old", new_password: " new bytes " },
    ]);
    for (const label of [
      "Current password",
      "New password",
      "Confirm new password",
    ])
      expect(
        (screen.getByLabelText(label, { exact: true }) as HTMLInputElement)
          .value,
      ).toBe("");
    expect(
      screen.getByLabelText("Current password").getAttribute("autocomplete"),
    ).toBe("current-password");
    expect(
      screen
        .getByLabelText("New password", { exact: true })
        .getAttribute("autocomplete"),
    ).toBe("new-password");
  });
  it("prevents duplicate pending password and session submissions", async () => {
    let settle: () => void = () => {};
    const blocked = new Promise<void>((resolve) => {
      settle = resolve;
    });
    let requests = 0;
    server.use(
      http.post("/api/account/change-password", async () => {
        requests++;
        await blocked;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await open();
    await fill();
    await userEvent.dblClick(submit());
    await waitFor(() => expect(requests).toBe(1));
    expect(
      (
        screen.getByRole("button", {
          name: "Changing password…",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Sign out other sessions",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    settle();
    await screen.findByText(
      "Password changed. Your other sessions were signed out.",
    );
    expect(requests).toBe(1);
  });
  it.each([400, 503, "network"] as const)(
    "reports %s safely without replay or invented success",
    async (status) => {
      let requests = 0;
      let inspections = 0;
      server.use(
        http.get("/api/identity", () => {
          inspections++;
          return HttpResponse.json({
            authenticated: true,
            accountScope: "a".repeat(64),
          });
        }),
        http.post("/api/account/change-password", () => {
          requests++;
          return status === "network"
            ? HttpResponse.error()
            : HttpResponse.json(
                { error: "secret unsafe provider body" },
                { status },
              );
        }),
      );
      await open();
      await fill();
      const before = inspections;
      await userEvent.click(submit());
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain(
        status === 400 ? "rejected" : "could not be confirmed",
      );
      expect(alert.textContent).not.toContain("secret unsafe");
      if (status !== 400) {
        await waitFor(() => expect(inspections).toBeGreaterThan(before));
        expect((submit() as HTMLButtonElement).disabled).toBe(true);
        expect(submit().getAttribute("aria-describedby")).toBe(
          "password-result",
        );
        expect(screen.getByText("Change unconfirmed")).toBeTruthy();
        await userEvent.click(submit());
      }
      expect(requests).toBe(1);
      expect(
        screen.queryByText(
          "Password changed. Your other sessions were signed out.",
        ),
      ).toBeNull();
      expect(
        (screen.getByLabelText("Current password") as HTMLInputElement).value,
      ).toBe("");
      expect(Object.values(localStorage).join(" ")).not.toContain(
        "current bytes",
      );
    },
  );
  it("inspects uncertain revocation, allows explicit convergence and clears form/feedback on route departure", async () => {
    let requests = 0;
    server.use(
      http.post("/api/account/revoke-other-sessions", () =>
        ++requests === 1
          ? HttpResponse.error()
          : new HttpResponse(null, { status: 204 }),
      ),
    );
    await open();
    await fill();
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out other sessions" }),
    );
    await screen.findByText(
      /Signing out other sessions could not be confirmed/,
    );
    expect(requests).toBe(1);
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Sign out other sessions",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out other sessions" }),
    );
    await screen.findByText("Other sessions signed out.");
    expect(requests).toBe(2);
    await userEvent.click(
      screen.getByRole("link", { name: "Account", exact: true }),
    );
    await screen.findByText("person@example.com");
    await userEvent.click(
      screen.getByRole("link", { name: "Security", exact: true }),
    );
    await screen.findByLabelText("Current password");
    expect(
      (screen.getByLabelText("Current password") as HTMLInputElement).value,
    ).toBe("");
    expect(screen.queryByText("Other sessions signed out.")).toBeNull();
  });
  it.each(["replace", "logout"])(
    "discards passwords and feedback when authoritative identity says %s",
    async (transition) => {
      let changed = false;
      server.use(
        http.get("/api/identity", () =>
          changed && transition === "logout"
            ? new HttpResponse(null, { status: 401 })
            : HttpResponse.json({
                authenticated: true,
                accountScope: (changed ? "b" : "a").repeat(64),
              }),
        ),
        http.post("/api/account/revoke-other-sessions", () => {
          changed = true;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      await open();
      await fill();
      await userEvent.click(
        screen.getByRole("button", { name: "Sign out other sessions" }),
      );
      if (transition === "logout") {
        await screen.findByRole("heading", { name: "Welcome back" });
        expect(screen.queryByLabelText("Current password")).toBeNull();
      } else {
        await waitFor(() =>
          expect(
            (screen.getByLabelText("Current password") as HTMLInputElement)
              .value,
          ).toBe(""),
        );
      }
      expect(screen.queryByText("Other sessions signed out.")).toBeNull();
    },
  );
});
