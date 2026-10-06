/** Verify dedicated development preview DNS, TLS, and fail-closed Worker routing. */
import { resolve4 } from "node:dns/promises";
import tls from "node:tls";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  buildPreviewHost,
  formatProjectId,
  newUuidV7,
  parsePreviewHost,
} from "@vibeeasy/contracts";

const config = getEnvironmentConfig("development");
const baseHost = config.previewDomain;
const prefix = config.previewHostPrefix as "prj-";
const projectId = formatProjectId(newUuidV7());
const payload = projectId.slice(4);
const host = buildPreviewHost(projectId, baseHost, prefix);
const cloudEnabled = process.argv.includes("--cloud");

if (
  host !== `prj-${payload}.preview.vibeeasy.dev` ||
  parsePreviewHost(host, baseHost, prefix)?.projectId !== projectId
) {
  throw new Error(
    "Canonical dedicated development preview host did not round-trip",
  );
}
for (const rejected of [
  `project-${payload}.preview.vibeeasy.dev`,
  `prj-${payload}.sandbox-dev.vibeeasy.dev`,
  "sandbox-dev.vibeeasy.dev",
  `p-${payload}.vibeeasy.dev`,
  `prj-${payload}.vibeeasy.dev`,
  `prj_${payload}.preview.vibeeasy.dev`,
  `sub.${host}`,
  "random.preview.vibeeasy.dev",
  "random.vibeeasy.dev",
  "apps.vibeeasy.dev",
  "auth-dev.vibeeasy.dev",
  "api-dev.vibeeasy.dev",
  "www.vibeeasy.dev",
  "prj-invalid.vibeeasy.dev",
  `${host}.`,
  `prj-${payload}.other.dev`,
]) {
  if (parsePreviewHost(rejected, baseHost, prefix) !== null) {
    throw new Error(
      `Rejected hostname parsed as a Project preview: ${rejected}`,
    );
  }
}
console.log(`Classifier PASSED: ${host}; negative hosts rejected`);

if (!cloudEnabled) {
  console.log(
    "DNS/TLS/route SKIPPED (run with --cloud for live provider probes)",
  );
  process.exit(0);
}

const addresses = await resolve4(host);
if (addresses.length === 0) throw new Error(`No DNS addresses for ${host}`);
console.log(`DNS PASSED: ${host}`);

await new Promise<void>((resolve, reject) => {
  const socket = tls.connect(
    { host, port: 443, servername: host, timeout: 10000 },
    () => {
      if (!socket.authorized) {
        reject(
          new Error(`TLS certificate rejected: ${socket.authorizationError}`),
        );
      } else {
        if (
          !socket
            .getPeerCertificate()
            .subjectaltname?.includes("DNS:*.preview.vibeeasy.dev")
        ) {
          reject(
            new Error(
              "TLS certificate does not cover the dedicated preview wildcard",
            ),
          );
        } else {
          console.log(
            `TLS PASSED: ${socket.getProtocol()}; dedicated wildcard covered`,
          );
          resolve();
        }
      }
      socket.end();
    },
  );
  socket.on("error", reject);
  socket.on("timeout", () =>
    socket.destroy(new Error("TLS handshake timed out")),
  );
});

const response = await fetch(`https://${host}/`, {
  redirect: "manual",
  signal: AbortSignal.timeout(10000),
});
if (
  response.status !== 404 ||
  response.headers.get("server") !== "cloudflare"
) {
  throw new Error(`Unexpected preview route response: HTTP ${response.status}`);
}
const body = await response.text();
if (!body.includes("preview.not_found") && body !== "Not Found") {
  throw new Error(
    "Preview route did not fail closed for an unissued Project host",
  );
}
console.log("Worker route PASSED: unissued Project host failed closed");

for (const label of [
  "random",
  "prj-short",
  "prj-00000000000000000000000000",
  `p-${payload}`,
  `prj_${payload}`,
]) {
  const response = await fetch(`https://${label}.${baseHost}/`, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== 404)
    throw new Error(
      `Noncanonical preview label reached ingress: HTTP ${response.status}`,
    );
  await response.body?.cancel();
}
console.log(
  "Negative routing PASSED: arbitrary, legacy, underscore and invalid-ID labels fail closed",
);
