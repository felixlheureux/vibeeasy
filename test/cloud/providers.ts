import { createSign, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { githubPrivateKey } from "../../scripts/cloud-test-env.mjs";

const execFileAsync = promisify(execFile);

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

function githubAppJwt() {
  const now = Math.floor(Date.now() / 1_000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      iat: now - 60,
      exp: now + 540,
      iss: process.env.VIBEEASY_CLOUD_TEST_GITHUB_APP_ID,
    }),
  );
  const unsigned = `${header}.${payload}`;
  const key = githubPrivateKey();
  if (!key) throw new Error("GitHub App private key is unavailable");
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key);
  return `${unsigned}.${base64url(signature)}`;
}

async function githubRequest(
  path: string,
  token: string,
  init: RequestInit = {},
) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "vibeeasy-cloud-acceptance",
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `GitHub provider request failed (${response.status}): ${body.slice(0, 500)}`,
    );
  }
  return response;
}

export async function githubRepositoryToken(repositoryName: string) {
  const response = await githubRequest(
    `/app/installations/${process.env.VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID}/access_tokens`,
    githubAppJwt(),
    {
      method: "POST",
      body: JSON.stringify({ repositories: [repositoryName] }),
    },
  );
  const result = (await response.json()) as { token?: string };
  if (!result.token) throw new Error("GitHub installation token response had no token");
  return result.token;
}

export async function githubBranchSha(fullName: string, token: string) {
  const repository = await githubRequest(`/repos/${fullName}`, token);
  const details = (await repository.json()) as { private?: boolean; full_name?: string };
  if (!details.private || details.full_name !== fullName) {
    throw new Error("Managed GitHub repository identity or visibility did not match");
  }
  const ref = await githubRequest(
    `/repos/${fullName}/git/ref/heads/vibeeasy%2Fdev`,
    token,
  );
  const body = (await ref.json()) as { object?: { sha?: string } };
  const sha = body.object?.sha;
  if (!sha || !/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error("Managed GitHub development branch returned no canonical SHA");
  }
  return sha;
}

export async function deleteGitHubFixture(fullName: string, token: string) {
  await githubRequest(`/repos/${fullName}`, token, { method: "DELETE" });
}

interface ContainerInstance {
  id: string | null;
  name: string | null;
  state: string;
}

async function containerInstances(): Promise<ContainerInstance[]> {
  const configHome = join(tmpdir(), "vibeeasy-cloud-wrangler");
  await mkdir(configHome, { recursive: true });
  const { stdout } = await execFileAsync(
    process.execPath,
    [
      join(process.cwd(), "node_modules/wrangler/bin/wrangler.js"),
      "containers",
      "instances",
      process.env.VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID ?? "",
      "--json",
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        CLOUDFLARE_ACCOUNT_ID:
          process.env.VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID,
        CLOUDFLARE_API_TOKEN:
          process.env.VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN,
        XDG_CONFIG_HOME: configHome,
      },
      maxBuffer: 1024 * 1024,
    },
  );
  const parsed = JSON.parse(stdout) as unknown;
  if (!Array.isArray(parsed)) throw new Error("Wrangler returned invalid instance JSON");
  return parsed as ContainerInstance[];
}

export async function assertContainerIsRunning(sandboxName: string) {
  const instance = (await containerInstances()).find(
    (candidate) => candidate.name === sandboxName,
  );
  if (!instance || instance.state !== "running") {
    throw new Error("Cloudflare did not report the app Sandbox container as running");
  }
}

export async function waitForContainerStop(sandboxName: string) {
  const timeoutMs = Number(process.env.VIBEEASY_CLOUD_TEST_STOP_TIMEOUT_MS ?? 360_000);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const instance = (await containerInstances()).find(
      (candidate) => candidate.name === sandboxName,
    );
    if (!instance || ["inactive", "stopped"].includes(instance.state)) return;
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  throw new Error(
    `Cloudflare Sandbox container did not stop within ${Math.round(timeoutMs / 1_000)} seconds`,
  );
}

export function fixtureName() {
  return `cloud-${randomUUID().slice(0, 8)}`;
}
