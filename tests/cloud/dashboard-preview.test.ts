import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DashboardPreview } from "./dashboard-preview.js";
import type { CloudIdentity } from "./oauth.js";

const identity: CloudIdentity = {
  email: "fixture@example.invalid",
  password: "synthetic-password",
  sessionCookie: "platform-session=must-not-be-copied",
  accessToken: "must-not-be-forwarded",
};

describe("dashboard preview fixture HTTP boundary", () => {
  let server: Server;
  let fixture: DashboardPreview;
  let origin: string;
  let requests: {
    path: string;
    cookie: string | undefined;
    authorization: string | undefined;
    origin: string | undefined;
    body: string;
  }[];
  let capabilityStatus: number;
  let noStore: boolean;
  let capability: unknown;

  beforeEach(async () => {
    requests = [];
    capabilityStatus = 200;
    noStore = true;
    capability = {
      preview_url: "https://private.invalid/s/synthetic-capability",
    };
    server = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      requests.push({
        path: req.url ?? "",
        cookie: req.headers.cookie,
        authorization: req.headers.authorization,
        origin: req.headers.origin,
        body,
      });
      if (noStore) res.setHeader("Cache-Control", "no-store");
      if (req.url === "/api/sign-in") {
        res.setHeader(
          "Set-Cookie",
          "dashboard-session=synthetic; Path=/; HttpOnly; SameSite=Lax",
        );
        res.writeHead(204).end();
      } else if (req.url === "/api/sign-out") {
        res.writeHead(204).end();
      } else {
        res
          .writeHead(capabilityStatus, { "Content-Type": "application/json" })
          .end(JSON.stringify(capability));
      }
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    fixture = new DashboardPreview(origin);
  });

  afterEach(async () => {
    noStore = true;
    await fixture?.close();
    if (!server.listening) return;
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

  it("logs in ordinarily, uses only its dashboard Cookie for fresh BFF capabilities, then signs out", async () => {
    expect(await fixture.url(identity, "project-a")).toBe(
      "https://private.invalid/s/synthetic-capability",
    );
    await fixture.url(identity, "project-b");
    await fixture.close();
    expect(requests.map((r) => r.path)).toEqual([
      "/api/sign-in",
      "/api/projects/project-a/workspace/preview-url",
      "/api/projects/project-b/workspace/preview-url",
      "/api/sign-out",
    ]);
    expect(JSON.parse(requests[0]?.body ?? "")).toEqual({
      email: identity.email,
      password: identity.password,
    });
    expect(requests[0]?.cookie).toBeUndefined();
    for (const req of requests) {
      expect(req.authorization).toBeUndefined();
      expect(req.origin).toBe(origin);
      expect(req.cookie ?? "").not.toContain("platform-session");
    }
    expect(requests[1]?.cookie).toBe("dashboard-session=synthetic");
    expect(requests[2]?.body).toBe("");
  });

  it("never replays a denied capability and suppresses credential-bearing response details", async () => {
    capabilityStatus = 403;
    capability = { preview_url: "private-token", error: "private-token" };
    await expect(fixture.url(identity, "foreign")).rejects.toThrow("HTTP 403");
    expect(requests.filter((r) => r.path.includes("preview-url"))).toHaveLength(
      1,
    );
  });

  it("rejects a malformed capability without exposing its contents", async () => {
    capability = { credential: "must-not-appear-in-error" };
    await expect(fixture.url(identity, "project-a")).rejects.toThrow(
      "capability contract invalid",
    );
  });

  it("requires no-store before accepting a credential response", async () => {
    noStore = false;
    await expect(fixture.url(identity, "project-a")).rejects.toThrow(
      "must be no-store",
    );
    expect(requests).toHaveLength(1);
  });

  it("rejects identity replacement without a second login or mint", async () => {
    await fixture.url(identity, "project-a");
    await expect(
      fixture.url(
        { ...identity, email: "foreign@example.invalid" },
        "project-a",
      ),
    ).rejects.toThrow("identity changed");
    expect(requests).toHaveLength(2);
  });
});
