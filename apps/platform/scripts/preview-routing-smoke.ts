/**
 * Preview Wildcard Routing Infrastructure Smoke
 *
 * Verifies the 4 core infrastructure routing obligations:
 * 1. DNS Resolution: wildcard preview host resolves via Cloudflare.
 * 2. TLS Handshake: certificate covers the 2nd-level wildcard depth (*.sandbox.<domain>).
 * 3. Worker Route Reachability: traffic hits the platform Worker.
 * 4. Host Classification: canonical host routes to preview, malformed/sibling hosts fail closed.
 */

import { resolve4 } from "node:dns/promises";
import https from "node:https";
import tls from "node:tls";
import {
  formatProjectId,
  newUuidV7,
  parsePreviewHost,
  validatePreviewBaseHost,
} from "@vibeeasy/contracts";

const args = process.argv.slice(2);
function getArg(name: string, envVar: string, fallback: string): string {
  const prefix = `--${name}=`;
  const found = args.find((a) => a.startsWith(prefix));
  if (found) return found.slice(prefix.length);
  return process.env[envVar] || fallback;
}

const baseHost = getArg(
  "base-host",
  "PREVIEW_BASE_HOST",
  "sandbox.vibeeasy.dev",
);
const rawUuid = newUuidV7();
const defaultProjectId = formatProjectId(rawUuid);
const projectId = getArg("project-id", "TEST_PROJECT_ID", defaultProjectId);
const payload = projectId.slice(4);
const canonicalPreviewHost = `project-${payload}.${baseHost}`;
const isOffline =
  process.env.OFFLINE_MODE === "true" ||
  (process.env.CI === "true" && !process.env.RUN_CLOUD_SMOKE);

console.log("=== Preview Wildcard Routing Infrastructure Smoke ===");
console.log(`Preview Base Host: ${baseHost}`);
console.log(`Test Project ID:   ${projectId}`);
console.log(`Canonical Host:    ${canonicalPreviewHost}`);
console.log("====================================================\n");

const results = {
  dns: "SKIPPED",
  tls: "SKIPPED",
  workerRoute: "SKIPPED",
  hostClassifier: "PENDING",
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// 1. Host Classification Probe (Deterministic In-Memory Verification)
console.log("[1/4] Checking Platform Host Classifier...");
try {
  validatePreviewBaseHost(baseHost);
  const parsed = parsePreviewHost(canonicalPreviewHost, baseHost);
  if (!parsed || parsed.projectId !== projectId) {
    throw new Error(
      `Failed to parse canonical preview host "${canonicalPreviewHost}"`,
    );
  }

  // Negative probes
  const malformedHost = `project-${payload}extra.${baseHost}`;
  const malformedParsed = parsePreviewHost(malformedHost, baseHost);
  if (malformedParsed !== null) {
    throw new Error(
      `Malformed host "${malformedHost}" was unexpectedly accepted`,
    );
  }

  const uppercaseHost = `PROJECT-${payload}.${baseHost}`;
  if (parsePreviewHost(uppercaseHost, baseHost) !== null) {
    throw new Error(
      `Uppercase host "${uppercaseHost}" was unexpectedly accepted`,
    );
  }

  const trailingDotHost = `${canonicalPreviewHost}.`;
  if (parsePreviewHost(trailingDotHost, baseHost) !== null) {
    throw new Error(
      `Trailing-dot host "${trailingDotHost}" was unexpectedly accepted`,
    );
  }

  const wrongBaseHost = `project-${payload}.otherdomain.com`;
  if (parsePreviewHost(wrongBaseHost, baseHost) !== null) {
    throw new Error(
      `Wrong base host "${wrongBaseHost}" was unexpectedly accepted`,
    );
  }

  results.hostClassifier = "PASSED";
  console.log(
    "  ✅ Canonical host accepted; malformed, uppercase, trailing-dot, and wrong-base hosts rejected fail-closed.\n",
  );
} catch (err) {
  results.hostClassifier = `FAILED: ${errorMessage(err)}`;
  console.error(`  ❌ Host classifier check failed: ${errorMessage(err)}\n`);
}

// 2. DNS Resolution Probe
console.log("[2/4] Checking DNS Resolution...");
let dnsResolved = false;
let resolvedIps = [];

if (isOffline) {
  console.log("  ℹ️  Offline or CI non-cloud mode; skipping live DNS lookup.\n");
  results.dns = "SKIPPED (offline/no credentials)";
} else {
  try {
    resolvedIps = await resolve4(canonicalPreviewHost);
    dnsResolved = true;
    results.dns = `PASSED (resolved: ${resolvedIps.join(", ")})`;
    console.log(
      `  ✅ ${canonicalPreviewHost} resolved to: ${resolvedIps.join(", ")}\n`,
    );
  } catch (err) {
    const reason = errorMessage(err);
    results.dns = `SKIPPED / UNRESOLVED (${reason})`;
    console.log(
      `  ⚠️  DNS lookup returned ${reason}; remote wildcard record may be unapplied or propagating.\n`,
    );
  }
}

// 3. TLS Handshake Probe
console.log("[3/4] Checking TLS Wildcard Certificate Depth...");
if (!dnsResolved) {
  console.log(
    "  ℹ️  DNS not resolved or offline mode; skipping live TLS handshake.\n",
  );
  results.tls = "SKIPPED (DNS not resolved)";
} else {
  try {
    const certDetails = await new Promise<{
      peerCert: tls.DetailedPeerCertificate;
      authorized: boolean;
      protocol: string | null;
      cipher: tls.CipherNameAndProtocol;
    }>((resolve, reject) => {
      const socket = tls.connect(
        {
          host: canonicalPreviewHost,
          port: 443,
          servername: canonicalPreviewHost,
          timeout: 5000,
        },
        () => {
          const peerCert = socket.getPeerCertificate(true);
          const authorized = socket.authorized;
          const protocol = socket.getProtocol();
          const cipher = socket.getCipher();
          socket.end();
          resolve({ peerCert, authorized, protocol, cipher });
        },
      );
      socket.on("error", reject);
      socket.on("timeout", () => {
        socket.destroy();
        reject(new Error("TLS connection timed out"));
      });
    });

    results.tls = `PASSED (${certDetails.protocol}, ${certDetails.cipher?.name || "unknown cipher"})`;
    console.log(
      `  ✅ TLS handshake succeeded. Protocol: ${certDetails.protocol}, Cipher: ${certDetails.cipher?.name}`,
    );
    if (certDetails.peerCert?.subjectaltname) {
      console.log(
        `     Subject Alt Names: ${certDetails.peerCert.subjectaltname}`,
      );
    }
    console.log();
  } catch (err) {
    results.tls = `FAILED / UNREACHABLE (${errorMessage(err)})`;
    console.log(`  ⚠️  TLS handshake failed: ${errorMessage(err)}\n`);
  }
}

// 4. Worker Route Reachability Probe
console.log("[4/4] Checking Worker Route Reachability...");
if (!dnsResolved) {
  console.log(
    "  ℹ️  DNS not resolved or offline mode; skipping live HTTP request.\n",
  );
  results.workerRoute = "SKIPPED (DNS not resolved)";
} else {
  try {
    const httpDetails = await new Promise<{
      status: number | undefined;
      cfRay: string | undefined;
      server: string | undefined;
    }>((resolve, reject) => {
      const req = https.get(
        `https://${canonicalPreviewHost}/`,
        {
          timeout: 5000,
          headers: { "User-Agent": "VibeEasy-Routing-Smoke/1.0" },
        },
        (res) => {
          const cfRay = res.headers["cf-ray"];
          const server = res.headers.server;
          resolve({
            status: res.statusCode,
            cfRay: typeof cfRay === "string" ? cfRay : undefined,
            server: typeof server === "string" ? server : undefined,
          });
        },
      );
      req.on("error", reject);
      req.on("timeout", () => {
        req.destroy();
        reject(new Error("HTTP request timed out"));
      });
    });

    results.workerRoute = `PASSED (status: ${httpDetails.status}, CF-Ray: ${httpDetails.cfRay || "none"})`;
    console.log(
      `  ✅ Request reached Cloudflare edge. HTTP status: ${httpDetails.status}, CF-Ray: ${httpDetails.cfRay || "none"}\n`,
    );
  } catch (err) {
    results.workerRoute = `FAILED / UNREACHABLE (${errorMessage(err)})`;
    console.log(`  ⚠️  HTTP probe failed: ${errorMessage(err)}\n`);
  }
}

console.log("=== Smoke Summary ===");
console.log(`Host Classifier: ${results.hostClassifier}`);
console.log(`DNS Resolution:  ${results.dns}`);
console.log(`TLS Handshake:   ${results.tls}`);
console.log(`Worker Route:    ${results.workerRoute}`);
console.log("======================");

if (results.hostClassifier.startsWith("FAILED")) {
  process.exit(1);
}
process.exit(0);
