import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { describe, expect, it } from "vitest";
import { consentMarkup, page } from "../src/presentation.js";

const details: ConsentDescription = {
  clientId: "synthetic-client",
  clientName: '<script>"助手" & assistant</script>',
  clientDomain: "publisher.example.invalid",
  clientUri: "https://ignored.example.invalid/private-client-path",
  logoUri: "https://ignored.example.invalid/logo.svg",
  redirectUri:
    "https://destination.example.invalid/private-callback?secret=value",
  redirectHost: "destination.example.invalid",
  redirectIsLoopback: false,
  scope: ["projects:read", "offline_access"],
};
const permissions = [
  "View your Projects (projects:read)",
  "Keep access when you are away (offline_access)",
];

describe("native consent presentation", () => {
  it("labels every supplied fact and permission before the exact native decisions, without client links or assets", async () => {
    const html = await page(
      "Authorize access",
      consentMarkup(details, permissions, 'synthetic-"<&handle'),
    ).text();
    expect(html).toContain(
      "&lt;script&gt;&quot;助手&quot; &amp; assistant&lt;/script&gt;",
    );
    for (const [label, value] of [
      ["Published by", details.clientDomain],
      ["Access will be sent to", details.redirectHost],
    ]) {
      expect(html).toMatch(
        new RegExp(`<dt[^>]*>${label}</dt><dd[^>]*>${value}</dd>`),
      );
    }
    expect(html).toContain('<section aria-labelledby="consent-permissions"');
    for (const permission of permissions) {
      expect(html).toContain(`<li>${permission}</li>`);
      expect(html.indexOf(permission)).toBeLessThan(html.indexOf("<form"));
    }
    expect(html).toMatch(
      /<form(?=[^>]*method="post")(?=[^>]*action="\/consent")[^>]*>/,
    );
    expect(html).toContain(
      'name="handle" value="synthetic-&quot;&lt;&amp;handle"',
    );
    expect(html).toMatch(
      /<button(?=[^>]*name="decision")(?=[^>]*value="approve")(?=[^>]*type="submit")[^>]*>Approve<\/button>/,
    );
    expect(html).toMatch(
      /<button(?=[^>]*name="decision")(?=[^>]*value="deny")(?=[^>]*type="submit")[^>]*>Deny<\/button>/,
    );
    expect(html).not.toMatch(
      /<script|<details|verified badge|private-callback|private-client-path|ignored\.example|name="scope"|oauth_query/,
    );
    expect(html).not.toContain("its name is not verified");
    expect(html).not.toContain("application on your computer");
  });

  it.each([false, true])(
    "retains unverified and independent loopback warnings (loopback=%s)",
    (loopback) => {
      const unverifiedDetails = { ...details };
      delete unverifiedDetails.clientDomain;
      const html = consentMarkup(
        { ...unverifiedDetails, redirectIsLoopback: loopback },
        permissions,
        "synthetic-handle",
      );
      const warning =
        "This client registered itself; its name is not verified.";
      expect(html).toContain(warning);
      expect(html.indexOf(warning)).toBeLessThan(html.indexOf("<form"));
      expect(html.includes("application on your computer")).toBe(loopback);
      expect(html).not.toContain("Published by");
    },
  );

  it("escapes publisher, destination and permission text without making navigation targets", () => {
    const value =
      '<a href="https://attacker.example.invalid">助手 & access</a>';
    const html = consentMarkup(
      { ...details, clientDomain: value, redirectHost: value },
      [value],
      "synthetic-handle",
    );
    expect(
      html.match(
        /&lt;a href=&quot;https:\/\/attacker.example.invalid&quot;&gt;助手 &amp; access&lt;\/a&gt;/g,
      ),
    ).toHaveLength(3);
    expect(html).not.toContain("<a href=");
  });
});
