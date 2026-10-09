export interface ScriptObservation {
  src: string;
  inline: boolean;
  beacon: boolean;
  type: string;
  integrity: string;
  crossOrigin: string;
}

// Cloudflare documents automatic edge injection of this module/SRI beacon.
// This identifies the observed provider script, never application hydration.
export function isEdgeAnalyticsScript(script: ScriptObservation): boolean {
  if (script.inline || !script.beacon || script.type !== "module") return false;
  try {
    const url = new URL(script.src);
    return (
      url.origin === "https://static.cloudflareinsights.com" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/beacon\.min\.js(?:\/v[a-f0-9]{32,64})?$/.test(url.pathname) &&
      /^sha512-[A-Za-z0-9+/]+=*$/.test(script.integrity) &&
      script.crossOrigin === "anonymous"
    );
  } catch {
    return false;
  }
}
