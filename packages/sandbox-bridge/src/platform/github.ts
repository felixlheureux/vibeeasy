interface TokenCacheEntry {
  token: string;
  expiresAt: number;
}

const tokenCache = new Map<string, TokenCacheEntry>();

function parsePKCS8(pem: string): Uint8Array {
  const b64 = pem
    .replace(/-----[A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generates a short-lived GitHub App installation token scoped strictly to contents:write
 * on the specific application repository, outside the sandbox container.
 */
export async function getScopedInstallationToken(
  env: {
    GITHUB_APP_ID?: string | number | undefined;
    GITHUB_APP_PRIVATE_KEY?: string | undefined;
    GITHUB_INSTALLATION_ID?: string | number | undefined;
    GITHUB_TOKEN?: string | undefined;
    [key: string]: unknown;
  },
  repoFullName: string
): Promise<string> {
  const cached = tokenCache.get(repoFullName);
  if (cached && Date.now() + 5 * 60 * 1000 < cached.expiresAt) {
    return cached.token;
  }

  // Fallback to static GITHUB_TOKEN if GitHub App credentials are not configured (local dev)
  if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY || !env.GITHUB_INSTALLATION_ID) {
    if (env.GITHUB_TOKEN) {
      return env.GITHUB_TOKEN;
    }
    throw new Error("Missing GitHub App credentials (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, GITHUB_INSTALLATION_ID) or GITHUB_TOKEN");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iat: nowSec - 60,
    exp: nowSec + 600,
    iss: String(env.GITHUB_APP_ID),
  };

  const b64Url = (obj: any) =>
    btoa(JSON.stringify(obj))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

  const signingInput = `${b64Url(header)}.${b64Url(payload)}`;

  const binaryDer = parsePKCS8(String(env.GITHUB_APP_PRIVATE_KEY));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    binaryDer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const enc = new TextEncoder();
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(signingInput));
  const sigB64Url = btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const jwt = `${signingInput}.${sigB64Url}`;

  const repoShortName = repoFullName.includes("/")
    ? repoFullName.split("/").pop()!
    : repoFullName;

  const maxAttempts = 4;
  let delayMs = 1500;
  let res: Response | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    res = await fetch(
      `https://api.github.com/app/installations/${env.GITHUB_INSTALLATION_ID}/access_tokens`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "User-Agent": "VibeEasy-Sandbox-Bridge",
        },
        body: JSON.stringify({
          repositories: [repoShortName],
          permissions: {
            contents: "write",
          },
        }),
      }
    );

    if (res.status === 429 || res.status === 503) {
      const retryAfterHeader = res.headers.get("retry-after");
      let parsedWaitSec: number | null = null;
      if (retryAfterHeader) {
        const parsed = parseInt(retryAfterHeader, 10);
        if (!isNaN(parsed) && parsed > 0) {
          parsedWaitSec = parsed;
        }
      }

      if (parsedWaitSec && parsedWaitSec > 15) {
        console.warn(
          `[github-token] GitHub returned ${res.status} on installation token with Retry-After ${parsedWaitSec}s (> 15s). Failing fast.`
        );
        throw new Error(`GitHub rate limit exceeded on installation token. Retry-After: ${parsedWaitSec}s`);
      }

      let waitMs = parsedWaitSec ? parsedWaitSec * 1000 : delayMs;
      console.warn(
        `[github-token] GitHub returned ${res.status} on installation token, backing off for ${waitMs}ms (attempt ${attempt}/${maxAttempts})...`
      );
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        delayMs = Math.min(delayMs * 2, 8000);
        continue;
      }
    }

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to create scoped installation token (${res.status}): ${text}`);
    }

    break;
  }

  if (!res || !res.ok) {
    throw new Error("Failed to create scoped installation token after retries");
  }

  const data = (await res.json()) as { token: string; expires_at: string };
  const expiresAt = new Date(data.expires_at).getTime();

  tokenCache.set(repoFullName, {
    token: data.token,
    expiresAt,
  });

  return data.token;
}
