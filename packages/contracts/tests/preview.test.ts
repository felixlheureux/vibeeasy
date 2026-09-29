import { describe, expect, it } from "vitest";
import { encodeId, formatProjectId, newId, newUuidV7 } from "../src/ids.js";
import {
  buildPreviewHost,
  parsePreviewHost,
  validatePreviewBaseHost,
} from "../src/preview.js";

describe("preview host mapping (Task 67)", () => {
  const baseHost = "sandbox.vibeeasy.dev";

  it("maps development Projects to first-level p- hosts and rejects reserved names", () => {
    const projectId = formatProjectId(newUuidV7());
    const host = buildPreviewHost(projectId, "vibeeasy.dev", "p-");
    expect(host).toBe(`p-${projectId.slice(4)}.vibeeasy.dev`);
    expect(parsePreviewHost(host, "vibeeasy.dev", "p-")?.projectId).toBe(
      projectId,
    );
    expect(parsePreviewHost(host, "vibeeasy.dev")).toBeNull();
    for (const reserved of [
      "auth-dev",
      "api-dev",
      "apps",
      "www",
      "sandbox-dev",
    ]) {
      expect(
        parsePreviewHost(`${reserved}.vibeeasy.dev`, "vibeeasy.dev", "p-"),
      ).toBeNull();
    }
  });

  it("builds and parses canonical preview hostnames deterministically", () => {
    const rawUuid = newUuidV7();
    const projectId = formatProjectId(rawUuid);
    const host = buildPreviewHost(projectId, baseHost);

    expect(host).toBe(`project-${projectId.slice(4)}.${baseHost}`);

    const parsed = parsePreviewHost(host, baseHost);
    expect(parsed).not.toBeNull();
    expect(parsed?.projectId).toBe(projectId);
    expect(parsed?.projectInternalId).toBe(rawUuid);
    expect(parsed?.hostname).toBe(host);
  });

  it("satisfies round-trip invariants for canonical supported hosts", () => {
    for (let i = 0; i < 20; i++) {
      const rawUuid = newUuidV7();
      const projectId = formatProjectId(rawUuid);
      const built = buildPreviewHost(projectId, baseHost);
      const parsed = parsePreviewHost(built, baseHost);

      expect(parsed).not.toBeNull();
      expect(parsed?.projectId).toBe(projectId);
      expect(parsed?.projectInternalId).toBe(rawUuid);
      expect(parsed?.hostname).toBe(built);

      // build(parse(host)) === host
      expect(buildPreviewHost(parsed!.projectId, baseHost)).toBe(built);
    }
  });

  it("is independent of project rename or display slug", () => {
    const projectId = formatProjectId(newUuidV7());
    const host1 = buildPreviewHost(projectId, baseHost);
    // Simulating project with name "My App" vs "Renamed App"
    // Since buildPreviewHost consumes only the canonical project ID,
    // host mapping is strictly stable.
    const host2 = buildPreviewHost(projectId, baseHost);
    expect(host1).toBe(host2);
    expect(host1).not.toContain("my-app");
    expect(host1).not.toContain("renamed-app");
  });

  it("fails closed on non-canonical casing, trailing dots, or whitespace", () => {
    const projectId = formatProjectId(newUuidV7());
    const canonicalHost = buildPreviewHost(projectId, baseHost);

    // Uppercase in label
    expect(
      parsePreviewHost(canonicalHost.replace("project-", "PROJECT-"), baseHost),
    ).toBeNull();
    // Uppercase in payload
    expect(
      parsePreviewHost(
        canonicalHost.replace("project-", "project-").toUpperCase(),
        baseHost,
      ),
    ).toBeNull();
    // Uppercase in base host
    expect(
      parsePreviewHost(
        canonicalHost.replace(baseHost, baseHost.toUpperCase()),
        baseHost,
      ),
    ).toBeNull();
    // Trailing dot
    expect(parsePreviewHost(`${canonicalHost}.`, baseHost)).toBeNull();
    // Leading dot
    expect(parsePreviewHost(`.${canonicalHost}`, baseHost)).toBeNull();
    // Leading/trailing whitespace
    expect(parsePreviewHost(` ${canonicalHost}`, baseHost)).toBeNull();
    expect(parsePreviewHost(`${canonicalHost} `, baseHost)).toBeNull();
  });

  it("fails closed on extra or missing DNS labels", () => {
    const projectId = formatProjectId(newUuidV7());
    const canonicalHost = buildPreviewHost(projectId, baseHost);

    // Extra prefix label
    expect(parsePreviewHost(`extra.${canonicalHost}`, baseHost)).toBeNull();
    // Extra label inside base
    expect(
      parsePreviewHost(
        `project-${projectId.slice(4)}.extra.${baseHost}`,
        baseHost,
      ),
    ).toBeNull();
    // Missing project label
    expect(parsePreviewHost(baseHost, baseHost)).toBeNull();
    expect(parsePreviewHost(`project.${baseHost}`, baseHost)).toBeNull();
    expect(parsePreviewHost(`project-.${baseHost}`, baseHost)).toBeNull();
  });

  it("fails closed on wrong base host", () => {
    const projectId = formatProjectId(newUuidV7());
    const canonicalHost = buildPreviewHost(projectId, baseHost);

    expect(
      parsePreviewHost(canonicalHost, "other-base.vibeeasy.dev"),
    ).toBeNull();
    expect(parsePreviewHost(canonicalHost, "vibeeasy.dev")).toBeNull();
    expect(parsePreviewHost(canonicalHost, "evil.com")).toBeNull();
  });

  it("fails closed on malformed or non-canonical project ID payloads", () => {
    const validUuid = newUuidV7();
    const validPayload = encodeId(validUuid);

    // Shorter payload
    expect(
      parsePreviewHost(
        `project-${validPayload.slice(0, 25)}.${baseHost}`,
        baseHost,
      ),
    ).toBeNull();
    // Longer payload
    expect(
      parsePreviewHost(`project-${validPayload}a.${baseHost}`, baseHost),
    ).toBeNull();
    // Invalid characters (e.g. 'u', which is excluded in Crockford base32)
    expect(
      parsePreviewHost(
        `project-u${validPayload.slice(1)}.${baseHost}`,
        baseHost,
      ),
    ).toBeNull();
    // Non-alphanumeric characters
    expect(
      parsePreviewHost(
        `project-${validPayload.slice(0, 25)}!.${baseHost}`,
        baseHost,
      ),
    ).toBeNull();
    // Non-UUIDv7 ID payload (e.g. UUIDv4 or all zeros)
    const allZeroPayload = "00000000000000000000000000";
    expect(
      parsePreviewHost(`project-${allZeroPayload}.${baseHost}`, baseHost),
    ).toBeNull();
  });

  it("enforces DNS label and hostname bounds", () => {
    const projectId = formatProjectId(newUuidV7());
    const host = buildPreviewHost(projectId, baseHost);
    const label = host.split(".")[0];

    // Label length constraint: 1..63
    expect(label.length).toBe(34);
    expect(label.length).toBeLessThanOrEqual(63);

    // Hostname total length constraint: <= 253
    expect(host.length).toBeLessThanOrEqual(253);

    // Rejects overlength base host
    const longBaseHost =
      "a".repeat(60) +
      "." +
      "b".repeat(60) +
      "." +
      "c".repeat(60) +
      "." +
      "d".repeat(40) +
      ".com";
    expect(() => validatePreviewBaseHost(longBaseHost)).toThrow();
  });

  it("validates base host configuration strictly", () => {
    expect(() => validatePreviewBaseHost("")).toThrow();
    expect(() => validatePreviewBaseHost("   ")).toThrow();
    expect(() => validatePreviewBaseHost("sandbox.vibeeasy.dev ")).toThrow();
    expect(() => validatePreviewBaseHost("SANDBOX.vibeeasy.dev")).toThrow();
    expect(() => validatePreviewBaseHost(".sandbox.vibeeasy.dev")).toThrow();
    expect(() => validatePreviewBaseHost("sandbox.vibeeasy.dev.")).toThrow();
    expect(() => validatePreviewBaseHost("sandbox..vibeeasy.dev")).toThrow();
    expect(() =>
      validatePreviewBaseHost("sandbox_domain.vibeeasy.dev"),
    ).toThrow();

    expect(validatePreviewBaseHost("sandbox.vibeeasy.dev")).toBe(
      "sandbox.vibeeasy.dev",
    );
    expect(validatePreviewBaseHost("sandbox-dev.vibeeasy.workers.dev")).toBe(
      "sandbox-dev.vibeeasy.workers.dev",
    );
  });
});
