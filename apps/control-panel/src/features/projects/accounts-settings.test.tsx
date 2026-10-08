import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  newId,
  type ProjectAccountCreate,
  type ProjectAccountStatus,
} from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/query/keys";
import { AccountScopeProvider } from "@/lib/query/scope";
import * as projectApi from "./api";
import { ProjectAccountsSettings } from "./components/accounts-settings";

const projectId = newId("project");
const scope = "a".repeat(64);
let working: ProjectAccountStatus;
let live: ProjectAccountStatus;
let reads = 0;
const path = `/api/projects/${projectId}/accounts`;
const server = setupServer(
  http.get("/api/account", () =>
    HttpResponse.json({ email: "human@example.com" }),
  ),
  http.get(`/api/projects/${projectId}`, () =>
    HttpResponse.json({
      id: projectId,
      object: "project",
      name: "Accounts fixture",
      slug: "accounts-fixture",
      database_enabled: true,
      created_at: "2026-10-01T00:00:00Z",
      updated_at: "2026-10-01T00:00:00Z",
      last_activity_at: "2026-10-01T00:00:00Z",
    }),
  ),
  http.get(`${path}/:target`, ({ params }) => {
    reads++;
    return HttpResponse.json(params.target === "working" ? working : live);
  }),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
});
function open() {
  working = { target: "working", capability: true, state: "available" };
  live = {
    target: "live",
    capability: true,
    state: "unavailable",
    reason: "not_released",
  };
  reads = 0;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  let active = true;
  const view = render(
    <QueryClientProvider client={client}>
      <AccountScopeProvider
        value={{ accountScope: scope, isCurrent: () => active }}
      >
        <ProjectAccountsSettings projectId={projectId} />
      </AccountScopeProvider>
    </QueryClientProvider>,
  );
  return {
    client,
    ...view,
    replaceAccount: () => {
      active = false;
      view.unmount();
    },
  };
}
const workingSection = () =>
  within(screen.getByRole("region", { name: "Working · Private" }));
async function fill() {
  const region = workingSection();
  await userEvent.click(
    await region.findByRole("button", { name: "Create first user" }),
  );
  await userEvent.type(region.getByLabelText("Name"), "First 人");
  await waitFor(() =>
    expect((region.getByLabelText("Email") as HTMLInputElement).value).toBe(
      "human@example.com",
    ),
  );
}
function noCachedPassword(client: QueryClient, password: string) {
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map((entry) => entry.state),
    ).includes(password),
  ).toBe(false);
  expect(client.getMutationCache().getAll()).toHaveLength(0);
  expect(
    JSON.stringify({ ...localStorage, ...sessionStorage }).includes(password),
  ).toBe(false);
}

it("validates shared fields, submits once by Enter, displays/copies transient credentials and never caches them", async () => {
  let calls = 0;
  let body: ProjectAccountCreate | undefined;
  let settle: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.post(`${path}/working/first-user`, async ({ request }) => {
      calls++;
      body = (await request.json()) as ProjectAccountCreate;
      await pending;
      working = {
        target: "working",
        capability: true,
        state: "created",
        email: body.email,
        recovery: { state: "ready", version: 0 },
      };
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const view = open();
  const region = workingSection();
  await userEvent.click(
    await region.findByRole("button", { name: "Create first user" }),
  );
  await userEvent.click(region.getByRole("button", { name: "Create account" }));
  expect(calls).toBe(0);
  await userEvent.type(region.getByLabelText("Name"), "First 人");
  await userEvent.clear(region.getByLabelText("Email"));
  await userEvent.type(region.getByLabelText("Email"), "invalid");
  await userEvent.click(region.getByRole("button", { name: "Create account" }));
  expect(calls).toBe(0);
  await userEvent.clear(region.getByLabelText("Email"));
  await userEvent.type(
    region.getByLabelText("Email"),
    "First@Example.com{Enter}{Enter}",
  );
  await waitFor(() => expect(calls).toBe(1));
  expect(Boolean(body?.password.match(/^[A-Za-z0-9_-]{32}$/))).toBe(true);
  expect(body?.email).toBe("first@example.com");
  settle();
  await region.findByText(/Account created\. Save this password/);
  const password = body?.password ?? "missing";
  expect(region.getByText(password)).toBeTruthy();
  noCachedPassword(view.client, password);
  const copy = vi.fn().mockRejectedValue(new Error("denied"));
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: copy },
  });
  expect(copy).not.toHaveBeenCalled();
  await userEvent.click(
    region.getByRole("button", { name: "Copy credentials" }),
  );
  await region.findByText(/Could not copy credentials/);
  copy.mockResolvedValue(undefined);
  await userEvent.click(
    region.getByRole("button", { name: "Copy credentials" }),
  );
  await region.findByText(/Credentials copied/);
  expect(
    copy.mock.calls[1]?.[0] ===
      `Email: first@example.com\nPassword: ${password}`,
  ).toBe(true);
  await userEvent.click(
    region.getByRole("button", { name: "Dismiss credentials" }),
  );
  expect(region.queryByText(password)).toBeNull();
  expect(
    region.getByRole("button", { name: "Reset first user password" }),
  ).toBeTruthy();
});

it("never treats same-email creation after a lost reply as password proof", async () => {
  let calls = 0;
  let password = "";
  server.use(
    http.post(`${path}/working/first-user`, async ({ request }) => {
      calls++;
      const body = (await request.json()) as ProjectAccountCreate;
      password = body.password;
      working = {
        target: "working",
        capability: true,
        state: "created",
        email: body.email,
        recovery: { state: "ready", version: 0 },
      };
      return HttpResponse.error();
    }),
  );
  const view = open();
  await fill();
  await userEvent.click(
    workingSection().getByRole("button", { name: "Create account" }),
  );
  await workingSection().findByText(
    /Account status cannot confirm this password/,
  );
  expect(workingSection().getByText(password)).toBeTruthy();
  expect(screen.queryByText(/Account created/)).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Retry same credentials" }),
  ).toBeNull();
  await userEvent.click(
    workingSection().getByRole("button", { name: "Check account status" }),
  );
  expect(calls).toBe(1);
  noCachedPassword(view.client, password);
});

it("an empty authoritative status allows only explicit retry of exact pending credentials", async () => {
  const bodies: ProjectAccountCreate[] = [];
  server.use(
    http.post(`${path}/working/first-user`, async ({ request }) => {
      bodies.push((await request.json()) as ProjectAccountCreate);
      return bodies.length === 1
        ? HttpResponse.error()
        : new HttpResponse(null, { status: 204 });
    }),
  );
  open();
  await fill();
  await userEvent.click(
    workingSection().getByRole("button", { name: "Create account" }),
  );
  await workingSection().findByText(/No account exists now/);
  expect(bodies).toHaveLength(1);
  await userEvent.click(
    workingSection().getByRole("button", { name: "Retry same credentials" }),
  );
  await workingSection().findByText(/Account created/);
  expect(bodies).toHaveLength(2);
  expect(JSON.stringify(bodies[0]) === JSON.stringify(bodies[1])).toBe(true);
});

it("requires reset confirmation, generates a fresh password and keeps lost reset replies unknown despite version changes", async () => {
  let resetCalls = 0;
  let password = "";
  open();
  working = {
    target: "working",
    capability: true,
    state: "created",
    email: "first@example.com",
    recovery: { state: "ready", version: 3 },
  };
  server.use(
    http.post(`${path}/working/reset-password`, async ({ request }) => {
      resetCalls++;
      const body = (await request.json()) as {
        password: string;
        expected_version: number;
      };
      password = body.password;
      expect(body.expected_version).toBe(3);
      working = { ...working, recovery: { state: "ready", version: 4 } };
      return HttpResponse.error();
    }),
  );
  const region = workingSection();
  await userEvent.click(
    await region.findByRole("button", { name: "Reset first user password" }),
  );
  await userEvent.click(
    region.getByRole("button", { name: "Reset password", exact: true }),
  );
  expect(resetCalls).toBe(0);
  await userEvent.click(region.getByRole("checkbox"));
  await userEvent.click(
    region.getByRole("button", { name: "Reset password", exact: true }),
  );
  await region.findByText(/Account status cannot confirm this password/);
  expect(region.getByText(password)).toBeTruthy();
  expect(
    region.queryByRole("button", { name: "Retry same credentials" }),
  ).toBeNull();
  await userEvent.click(
    region.getByRole("button", { name: "Check account status" }),
  );
  expect(resetCalls).toBe(1);
});

it("retains pending password through status outages, and clears it and aborts on account teardown", async () => {
  let password = "";
  let lost = false;
  server.use(
    http.get(`${path}/working`, () =>
      lost ? HttpResponse.error() : HttpResponse.json(working),
    ),
    http.post(`${path}/working/first-user`, async ({ request }) => {
      password = ((await request.json()) as ProjectAccountCreate).password;
      lost = true;
      return HttpResponse.error();
    }),
  );
  const view = open();
  await fill();
  await userEvent.click(
    workingSection().getByRole("button", { name: "Create account" }),
  );
  await screen.findByText(/Account status is unavailable/);
  expect(screen.getByText(password)).toBeTruthy();
  view.replaceAccount();
  expect(screen.queryByText(password)).toBeNull();
  noCachedPassword(view.client, password);
});

it("passively reads each target and disables stopped Working and unreleased Live without writes", async () => {
  open();
  working = {
    target: "working",
    capability: true,
    state: "unavailable",
    reason: "not_ready",
  };
  await screen.findByText(/Working is stopped/);
  await screen.findByText("No Live app has been released yet.");
  expect(
    screen
      .getByRole("button", { name: "Create first user" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(
    screen
      .getByRole("button", { name: "Create first Live user" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(reads).toBe(2);
});

it("creates and resets Live independently, showing a fresh password only after bodyless acknowledgement", async () => {
  const passwords: string[] = [];
  let writes = 0;
  server.use(
    http.post(`${path}/live/first-user`, async ({ request }) => {
      writes++;
      const body = (await request.json()) as ProjectAccountCreate;
      passwords.push(body.password);
      live = {
        target: "live",
        capability: true,
        state: "created",
        email: body.email,
        recovery: { state: "ready", version: 0 },
      };
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${path}/live/reset-password`, async ({ request }) => {
      writes++;
      const body = (await request.json()) as {
        password: string;
        expected_version: number;
      };
      passwords.push(body.password);
      expect(body.expected_version).toBe(0);
      live = { ...live, recovery: { state: "ready", version: 1 } };
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const view = open();
  live = { target: "live", capability: true, state: "available" };
  const region = within(screen.getByRole("region", { name: "Live · Public" }));
  await userEvent.click(
    await region.findByRole("button", { name: "Create first Live user" }),
  );
  expect(document.activeElement).toBe(region.getByLabelText("Name"));
  await userEvent.type(region.getByLabelText("Name"), "Live first user");
  await userEvent.click(region.getByRole("button", { name: "Create account" }));
  await region.findByText(/Account created/);
  await userEvent.click(
    region.getByRole("button", { name: "Dismiss credentials" }),
  );
  expect(document.activeElement).toBe(
    region.getByRole("button", { name: "Reset first user password" }),
  );
  await userEvent.click(
    region.getByRole("button", { name: "Reset first user password" }),
  );
  expect(document.activeElement).toBe(region.getByRole("checkbox"));
  await userEvent.click(region.getByRole("checkbox"));
  await userEvent.click(
    region.getByRole("button", { name: "Reset password", exact: true }),
  );
  await region.findByText(/Password reset\. Save this password/);
  expect(passwords.length === 2 && passwords[0] !== passwords[1]).toBe(true);
  expect(writes).toBe(2);
  expect(working.state).toBe("available");
  for (const password of passwords) noCachedPassword(view.client, password);
});

it("aborts a pending password POST on identity teardown and ignores its late acknowledgement", async () => {
  let signal: AbortSignal | undefined;
  let settle: () => void = () => {};
  const blocked = new Promise<undefined>((resolve) => {
    settle = () => resolve(undefined);
  });
  const submit = vi
    .spyOn(projectApi, "createProjectFirstUser")
    .mockImplementation((_id, _target, _input, requestSignal) => {
      signal = requestSignal;
      return blocked;
    });
  const view = open();
  await fill();
  await userEvent.click(
    workingSection().getByRole("button", { name: "Create account" }),
  );
  expect(submit).toHaveBeenCalledTimes(1);
  expect(signal?.aborted).toBe(false);
  view.replaceAccount();
  expect(signal?.aborted).toBe(true);
  settle();
  await waitFor(() => expect(screen.queryByText(/Account created/)).toBeNull());
  expect(view.client.getMutationCache().getAll()).toHaveLength(0);
});

it.each([403, 404])(
  "renders safe unavailable status without account actions for HTTP %s",
  async (status) => {
    server.use(
      http.get(`${path}/:target`, () =>
        HttpResponse.json({ private: "provider secret" }, { status }),
      ),
    );
    open();
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
    expect(screen.queryByRole("button", { name: /Create first/ })).toBeNull();
    expect(screen.queryByText(/provider secret/)).toBeNull();
  },
);

it("discards one-time credentials during background identity verification even when the shell stays mounted", async () => {
  let password = "";
  server.use(
    http.post(`${path}/working/first-user`, async ({ request }) => {
      const body = (await request.json()) as ProjectAccountCreate;
      password = body.password;
      working = {
        target: "working",
        capability: true,
        state: "created",
        email: body.email,
        recovery: { state: "ready", version: 0 },
      };
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const view = open();
  await fill();
  await userEvent.click(
    workingSection().getByRole("button", { name: "Create account" }),
  );
  await screen.findByText(/Account created/);
  expect(screen.getByText(password)).toBeTruthy();
  let release: () => void = () => {};
  const pending = new Promise<{ accountScope: string }>((resolve) => {
    release = () => resolve({ accountScope: scope });
  });
  const read = view.client.fetchQuery({
    queryKey: queryKeys.identity(),
    queryFn: () => pending,
  });
  await screen.findByText("Checking your session…");
  expect(screen.queryByText(password)).toBeNull();
  release();
  await read;
  const recovered = within(
    await screen.findByRole("region", { name: "Working · Private" }),
  );
  await recovered.findByRole("button", { name: "Reset first user password" });
  expect(screen.queryByText(password)).toBeNull();
  noCachedPassword(view.client, password);
});
