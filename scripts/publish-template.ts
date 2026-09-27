#!/usr/bin/env node

const [templateKey, version, sourceSha] = process.argv.slice(2);
const token = process.env.TEMPLATE_PUBLISH_TOKEN;
const platformUrl = process.env.PLATFORM_URL;

if (!templateKey || !version || !sourceSha || !token || !platformUrl) {
  throw new Error("Usage: TEMPLATE_PUBLISH_TOKEN=... PLATFORM_URL=https://... corepack pnpm template:publish <key> <version> <40-character-source-sha>");
}
if (!/^[a-z][a-z0-9-]{0,62}$/.test(templateKey) || !/^[A-Za-z0-9._-]{1,64}$/.test(version) || !/^[0-9a-f]{40}$/.test(sourceSha)) {
  throw new Error("Invalid template publication selector");
}
const base = new URL(platformUrl);
if (base.protocol !== "https:" && base.hostname !== "localhost" && base.hostname !== "127.0.0.1") {
  throw new Error("Template publication requires an HTTPS Platform URL");
}
const url = new URL(`/internal/templates/${templateKey}/versions/${version}/publish`, base);
const response = await fetch(url, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "X-Source-Sha": sourceSha },
  redirect: "error",
});
if (!response.ok) {
  const problem: unknown = response.headers.get("Content-Type")?.includes("application/problem+json")
    ? await response.json().catch(() => null)
    : null;
  const details = problem && typeof problem === "object" ? problem as Record<string, unknown> : {};
  const code = typeof details.code === "string" ? details.code : "unknown";
  const errorId = typeof details.error_id === "string" ? details.error_id : "none";
  throw new Error(`Template publication failed with HTTP ${response.status} (code=${code}, error_id=${errorId})`);
}
const result = await response.json() as { versionId: string; status: string };
console.log(`${result.status}: ${templateKey}@${version} (${result.versionId})`);
