import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../index.js";
import { classifyRequestHost } from "../routing.js";

describe("preview wildcard routing infrastructure contract (Task 69)", () => {
  const domain = "vibeeasy.dev";
  const subdomain = "sandbox";
  const baseHost = `${subdomain}.${domain}`;
  const rawUuid = newUuidV7();
  const projectId = formatProjectId(rawUuid);
  const payload = projectId.slice(4);
  const canonicalPreviewHost = `project-${payload}.${baseHost}`;

  const env = {
    PREVIEW_BASE_HOST: baseHost,
    SANDBOX_HOSTNAME: baseHost,
    VIBEEASY_ENVIRONMENT: "development",
    SANDBOX_ACCESS_SECRET: "test-secret-at-least-thirty-two-bytes",
  } as never;

  describe("Cloudflare route pattern matching semantics", () => {
    /**
     * Simulates Cloudflare route pattern matching according to official specification:
     * - `*` matches 0 or more of any character.
     * - `*.sandbox.domain/*` matches only subhosts of sandbox.domain.
     * - More-specific routes win.
     */
    function matchesCloudflareRoute(pattern: string, urlStr: string): boolean {
      let p = pattern;
      let schemePrefix = "(?:https?:\\/\\/)?";
      if (p.startsWith("https://")) {
        schemePrefix = "https:\\/\\/";
        p = p.slice("https://".length);
      } else if (p.startsWith("http://")) {
        schemePrefix = "http:\\/\\/";
        p = p.slice("http://".length);
      }
      const regexPattern = `^${schemePrefix}${p
        .split("*")
        .map((s) => s.replace(/[-[\]{}()+?.,\\^$|#\s]/g, "\\$&"))
        .join(".*")}$`;
      return new RegExp(regexPattern).test(urlStr);
    }

    const wildcardPattern = `*.${baseHost}/*`;
    const basePattern = `${baseHost}/*`;

    it("matches canonical project preview URLs on the wildcard route", () => {
      const urls = [
        `https://${canonicalPreviewHost}/`,
        `https://${canonicalPreviewHost}/s/token/`,
        `https://${canonicalPreviewHost}/@vite/client`,
        `https://${canonicalPreviewHost}/assets/main.js?v=1`,
      ];
      for (const url of urls) {
        expect(matchesCloudflareRoute(wildcardPattern, url)).toBe(true);
      }
    });

    it("does not match base preview host on wildcard-only route pattern", () => {
      expect(
        matchesCloudflareRoute(wildcardPattern, `https://${baseHost}/`),
      ).toBe(false);
      expect(
        matchesCloudflareRoute(wildcardPattern, `https://${baseHost}/s/token/`),
      ).toBe(false);
      // But matches on dedicated base route pattern
      expect(matchesCloudflareRoute(basePattern, `https://${baseHost}/`)).toBe(
        true,
      );
    });

    it("never matches sibling domains on the preview route", () => {
      const siblingUrls = [
        `https://api.${domain}/health`,
        `https://api.${domain}/v1/projects`,
        `https://auth.${domain}/api/auth/session`,
        `https://apps.${domain}/app-123/`,
        `https://${domain}/`,
        `https://other-${domain}/`,
      ];
      for (const url of siblingUrls) {
        expect(matchesCloudflareRoute(wildcardPattern, url)).toBe(false);
        expect(matchesCloudflareRoute(basePattern, url)).toBe(false);
      }
    });
  });

  describe("TLS wildcard certificate depth rules (RFC 6125)", () => {
    /**
     * Simulates RFC 6125 / standard TLS SAN matching:
     * A wildcard `*.domain.com` matches exactly ONE level: `foo.domain.com`,
     * but DOES NOT match `foo.bar.domain.com`.
     */
    function matchesCertificateSan(
      sanPattern: string,
      hostname: string,
    ): boolean {
      if (sanPattern === hostname) return true;
      if (sanPattern.startsWith("*.")) {
        const suffix = sanPattern.slice(1); // e.g. ".sandbox.vibeeasy.dev" or ".vibeeasy.dev"
        if (hostname.endsWith(suffix)) {
          const prefix = hostname.slice(0, hostname.length - suffix.length);
          // Prefix must not contain dots (single level only)
          return prefix.length > 0 && !prefix.includes(".");
        }
      }
      return false;
    }

    it("proves 1st-level Universal SSL (*.vibeeasy.dev) DOES NOT cover preview host", () => {
      const universalSslSan = `*.${domain}`;
      // Covers 1st-level: sandbox.vibeeasy.dev, api.vibeeasy.dev
      expect(matchesCertificateSan(universalSslSan, baseHost)).toBe(true);
      expect(matchesCertificateSan(universalSslSan, `api.${domain}`)).toBe(
        true,
      );
      // FAILS on 2nd-level preview host: project-123.sandbox.vibeeasy.dev
      expect(matchesCertificateSan(universalSslSan, canonicalPreviewHost)).toBe(
        false,
      );
    });

    it("proves 2nd-level wildcard certificate (*.sandbox.vibeeasy.dev) covers all project preview origins", () => {
      const previewWildcardSan = `*.${baseHost}`;
      // Covers any project preview host
      expect(
        matchesCertificateSan(previewWildcardSan, canonicalPreviewHost),
      ).toBe(true);
      const otherProject = `project-${newUuidV7().replace(/-/g, "").slice(0, 26)}.${baseHost}`;
      expect(matchesCertificateSan(previewWildcardSan, otherProject)).toBe(
        true,
      );
      // Does not cover 3rd-level or unrelated hosts
      expect(
        matchesCertificateSan(
          previewWildcardSan,
          `sub.${canonicalPreviewHost}`,
        ),
      ).toBe(false);
      expect(matchesCertificateSan(previewWildcardSan, `api.${domain}`)).toBe(
        false,
      );
    });
  });

  describe("Platform Worker fail-closed host handling for routed requests", () => {
    it("handles canonical preview request and identifies project", async () => {
      const classification = classifyRequestHost(
        new URL(`https://${canonicalPreviewHost}/`),
        env,
      );
      expect(classification.kind).toBe("preview_project");
      if (classification.kind === "preview_project") {
        expect(classification.project.projectId).toBe(projectId);
      }
    });

    it("rejects non-canonical project hosts even if wildcard routes traffic to the Worker", async () => {
      // Even if wildcard DNS routes traffic to Worker, platform classifier fails closed
      const badHosts = [
        `project-${payload}extra.${baseHost}`,
        `project-short.${baseHost}`,
        `project-${payload}.${domain}`, // missing sandbox subdomain
        `sub.${canonicalPreviewHost}`, // extra subdomain label
        `project-notacrockforduuid7.${baseHost}`,
      ];

      for (const host of badHosts) {
        const classification = classifyRequestHost(
          new URL(`https://${host}/`),
          env,
        );
        expect(classification.kind).toBe("unknown");

        const response = await app.request(
          `https://${host}/`,
          { method: "GET" },
          env,
        );
        expect(response.status).toBe(404);
      }
    });
  });
});
