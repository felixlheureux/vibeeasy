import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { expect, it } from "vitest";
import {
  artifactFingerprint,
  artifactKey,
  buildPayload,
  digest,
  verifyArtifact,
} from "./build-artifact.js";
import { migrationBundle } from "./migration-bundle.js";

const provenance = {
  deploymentId: crypto.randomUUID(),
  checkpointId: crypto.randomUUID(),
  sourceBackupId: crypto.randomUUID(),
  backupSha256: "a".repeat(64),
  gitCommitSha: "b".repeat(40),
  publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
};
const payload = () => ({
  version: 1 as const,
  compatibilityDate: "2026-09-18",
  compatibilityFlags: [],
  modules: [
    {
      path: "index.js",
      bytes: Buffer.from("export default {}").toString("base64"),
    },
  ],
  assets: [
    { path: "index.html", bytes: Buffer.from("hello").toString("base64") },
  ],
});
it.each([
  "../[slug].js",
  "routes/../[slug].js",
  "/[slug].js",
  "routes//[slug].js",
  "routes/./[slug].js",
  "routes\\[slug].js",
  "[slug];bad.js",
  "[slug]\n.js",
  "%2e%2e/[slug].js",
])("rejects unsafe bracket artifact path %j", (path) => {
  const value = payload();
  value.modules.push({
    path,
    bytes: Buffer.from("export default {}").toString("base64"),
  });
  expect(() => buildPayload(value, DEFAULT_QUOTA_POLICY.deployments)).toThrow();
});
it.each(["path", "duplicate", "missing", "bytes", "base64"])(
  "rejects %s artifact before persistence",
  (kind) => {
    const value = payload();
    const first = value.assets[0];
    if (!first) throw new Error("Missing fixture asset");
    if (kind === "path") value.assets[0] = { path: "../secret", bytes: "" };
    if (kind === "duplicate") value.assets.push({ ...first });
    if (kind === "missing") value.modules = [];
    if (kind === "base64") first.bytes = "@@";
    expect(() =>
      buildPayload(
        value,
        kind === "bytes"
          ? { ...DEFAULT_QUOTA_POLICY.deployments, maxBuildArtifactBytes: 1 }
          : DEFAULT_QUOTA_POLICY.deployments,
      ),
    ).toThrow();
  },
);
it("binds artifact fingerprint to checkpoint, backup, build bytes and migration provenance", () => {
  const bundle = migrationBundle([
    { name: "0001_notes.sql", sql: "CREATE TABLE notes(id);" },
  ]);
  const content = {
    version: 1 as const,
    ...provenance,
    payloadSha256: digest(JSON.stringify(payload())),
    sizeBytes: 100,
    migrationManifest: bundle.manifest,
    migrationManifestSha256: bundle.sha256,
  };
  const artifact = {
    ...content,
    objectKey: artifactKey(provenance.deploymentId),
    fingerprint: artifactFingerprint(content),
  };
  expect(verifyArtifact(artifact, provenance)).toEqual(artifact);
  const changedUrl = {
    ...content,
    publicUrl: "https://different.apps.example.com",
  };
  expect(artifactFingerprint(changedUrl)).not.toBe(artifact.fingerprint);
  expect(() =>
    verifyArtifact(artifact, {
      ...provenance,
      publicUrl: changedUrl.publicUrl,
    }),
  ).toThrow();
  expect(() =>
    verifyArtifact({ ...artifact, publicUrl: undefined }, provenance),
  ).toThrow();
  for (const changed of [
    { checkpointId: crypto.randomUUID() },
    { publicUrl: "https://different.apps.example.com" },
    { backupSha256: "c".repeat(64) },
    { payloadSha256: "d".repeat(64) },
    { migrationManifestSha256: "e".repeat(64) },
    { objectKey: "wrong" },
  ])
    expect(() =>
      verifyArtifact({ ...artifact, ...changed }, provenance),
    ).toThrow();
});
