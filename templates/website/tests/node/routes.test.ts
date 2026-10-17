import assert from "node:assert/strict";
import { test } from "node:test";
import { GET as health } from "../../src/pages/health.ts";
import { GET as robots } from "../../src/pages/robots.txt.ts";

test("health responds with the public readiness contract", async () => {
  const response = await health({} as Parameters<typeof health>[0]);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("robots uses the supplied site coordinate and keeps local builds private", async () => {
  for (const [site, expected] of [
    [undefined, "User-agent: *\nDisallow: /\n"],
    [
      new URL("https://site.example.invalid/"),
      "User-agent: *\nAllow: /\nSitemap: https://site.example.invalid/sitemap-index.xml\n",
    ],
  ] as const) {
    const response = await robots({ site } as Parameters<typeof robots>[0]);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), expected);
  }
});
