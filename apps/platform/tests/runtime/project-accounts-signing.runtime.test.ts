import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  EnvelopeSchema,
  verifyEnvelope,
} from "../../../../templates/app/src/server/accounts/protocol.js";
import {
  accountRequest,
  accountVerifier,
} from "../../src/project-accounts/protocol.js";

const root = "0123456789abcdef0123456789abcdef";
const projectId = parseProjectId(
  formatProjectId("01995b6f-0000-7000-8000-000000000004"),
);
it("signs the exact standalone App protocol in actual workerd using only public target verification material", async () => {
  const address = {
    projectId,
    target: "working" as const,
    origin: "https://app.test",
  };
  const verifier = JSON.parse(await accountVerifier(root, address));
  expect(Object.keys(verifier)).toEqual([
    "version",
    "project_id",
    "target",
    "origin",
    "public_key",
  ]);
  expect(verifier.public_key).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(await accountVerifier(root, address)).toBe(JSON.stringify(verifier));
  expect(
    JSON.parse(await accountVerifier(root, { ...address, target: "live" }))
      .public_key,
  ).not.toBe(verifier.public_key);
  for (const [operation, body] of [
    ["status", {}],
    [
      "create",
      {
        email: " First@Example.com ",
        name: "First 人",
        password: "  byte-exact-password  ",
      },
    ],
    ["reset", { password: "fresh-password", expected_version: 0 }],
  ] as const) {
    const request = await accountRequest(root, address, operation, body);
    expect(request.headers.has("cookie")).toBe(false);
    expect(request.headers.has("authorization")).toBe(false);
    const envelope = EnvelopeSchema.parse(await request.json());
    expect(
      await verifyEnvelope(
        envelope,
        verifier,
        new URL(request.url),
        Date.now(),
      ),
    ).toBe(true);
    expect(
      await verifyEnvelope(
        { ...envelope, target: "live" },
        verifier,
        new URL(request.url),
        Date.now(),
      ),
    ).toBe(false);
    expect(
      await verifyEnvelope(
        envelope,
        verifier,
        new URL("https://other.test/api/internal/accounts/first-user"),
        Date.now(),
      ),
    ).toBe(false);
    expect(
      await verifyEnvelope(
        envelope,
        verifier,
        new URL(request.url),
        envelope.expires_at,
      ),
    ).toBe(false);
    if (operation !== "status")
      expect(
        await verifyEnvelope(
          { ...envelope, body: { ...body, password: "tampered-password" } },
          verifier,
          new URL(request.url),
          Date.now(),
        ),
      ).toBe(false);
  }
  const raw = (await (
    await accountRequest(root, address, "status", {})
  ).json()) as Record<string, unknown>;
  expect(
    EnvelopeSchema.safeParse({
      ...raw,
      project_id: String(raw.project_id).toUpperCase().replace("PRJ_", "prj_"),
    }).success,
  ).toBe(false);
});
