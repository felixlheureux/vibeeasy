import type { RuntimeConfig } from "@vibeeasy/config";
import { MAX_FILE_BYTES } from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { WorkspaceSource } from "../ide/runtime.js";
import { templateSource } from "../projects/templates/registry.js";
import type { IOperationDeadline } from "./deadlines.js";
import {
  GIT_COMMAND_HEADROOM_MS,
  SOURCE_INITIALIZATION_MARKER,
} from "./local-git.js";
import { type SandboxIo, TEMPLATE_STAGING_DIR } from "./native-io.js";
import {
  PROJECT_DIR,
  requireCommandCompletion,
  runCommand,
} from "./processes.js";

const STAGING = TEMPLATE_STAGING_DIR;
// Fixed source identity, not runtime tuning. Never inherit container/user Git dates.
const INITIAL_DATE = "2000-01-01T00:00:00Z";

/** Called only under ProjectSandbox admission; only reserved staging is disposable. */
export async function bootstrapTemplate(
  sandbox: SandboxIo,
  spec: WorkspaceSource,
  timing: RuntimeConfig["workspace"],
  deadline?: IOperationDeadline,
): Promise<void> {
  if (!spec.template || spec.branch !== "vibeeasy/dev")
    throw new VibeEasyError("project.provisioning", {});
  const { versionId, sourceRef, bootstrapAllowed } = spec.template;
  const { files, binaryFiles, initialSha } = templateSource(
    versionId,
    sourceRef,
  );
  const end = () =>
    deadline?.deadlineMs ?? Date.now() + timing.gitOperationTimeoutMs;
  const command = async (argv: [string, ...string[]], cwd = STAGING) => {
    deadline?.ensureHeadroom(GIT_COMMAND_HEADROOM_MS + 1);
    const result = await runCommand(sandbox, argv, {
      cwd,
      deadline,
      timeoutMs: Math.min(
        timing.gitOperationTimeoutMs,
        deadline
          ? deadline.remainingMs() - GIT_COMMAND_HEADROOM_MS
          : timing.gitOperationTimeoutMs,
      ),
      maxOutputBytes: 4096,
      env: { GIT_AUTHOR_DATE: INITIAL_DATE, GIT_COMMITTER_DATE: INITIAL_DATE },
    });
    requireCommandCompletion(result);
    if (result.exit_code !== 0 || result.truncated)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("template_bootstrap_validation_failed"),
      });
    return result.stdout.trim();
  };
  await sandbox.mkdir("/workspace", end());
  if ((await sandbox.exists(PROJECT_DIR, end())).exists) {
    // A lost promotion acknowledgement may leave a completed checkout. Preserve
    // dirty customer edits; require its initialization provenance and local identity.
    const bytes = await sandbox.readFile(
      `${PROJECT_DIR}/.git/${SOURCE_INITIALIZATION_MARKER}`,
      MAX_FILE_BYTES,
      end(),
    );
    let marker: { versionId?: unknown; sourceRef?: unknown } | undefined;
    try {
      marker = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : undefined;
    } catch {
      /* Fail closed on invalid provenance. */
    }
    if (
      marker?.versionId !== versionId ||
      marker?.sourceRef !== sourceRef ||
      (await command(["git", "rev-parse", "--show-toplevel"], PROJECT_DIR)) !==
        PROJECT_DIR ||
      (await command(
        ["git", "rev-parse", "--absolute-git-dir"],
        PROJECT_DIR,
      )) !== `${PROJECT_DIR}/.git` ||
      (await command(["git", "branch", "--show-current"], PROJECT_DIR)) !==
        spec.branch
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("template_existing_workspace_unverified"),
      });
    await command(
      ["git", "rev-parse", "--verify", "HEAD^{commit}"],
      PROJECT_DIR,
    );
    return;
  }
  // Task 219 owns checkpoint recovery. Never substitute template for durable source.
  if (!bootstrapAllowed)
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("checkpoint_source_recovery_required"),
    });
  // Native Files owns the root-owned parent. A guest command cannot unlink an
  // interrupted staging directory there, even after it owns the tree itself.
  await sandbox.clearTemplateStaging(end());
  await sandbox.mkdir(STAGING, end());
  for (const [path, content] of Object.entries(files)) {
    const parent = path.slice(0, path.lastIndexOf("/"));
    if (path.includes("/")) await sandbox.mkdir(`${STAGING}/${parent}`, end());
    await sandbox.writeFile(
      `${STAGING}/${path}`,
      new TextEncoder().encode(content),
      end(),
    );
  }
  // Binary assets are exact base64 bytes from the retained trusted manifest.
  // They share the same staging, Git identity and promotion admission as text source.
  for (const [path, base64] of Object.entries(binaryFiles)) {
    const parent = path.slice(0, path.lastIndexOf("/"));
    if (path.includes("/")) await sandbox.mkdir(`${STAGING}/${parent}`, end());
    await sandbox.writeFile(
      `${STAGING}/${path}`,
      Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0)),
      end(),
    );
  }
  await command([
    "git",
    "init",
    "--template=",
    "--object-format=sha1",
    "--initial-branch",
    spec.branch,
  ]);
  await command(["git", "-c", "core.autocrlf=false", "add", "--all"]);
  await command([
    "git",
    "-c",
    "user.name=VibeEasy",
    "-c",
    "user.email=platform@vibeeasy.dev",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    `Template ${sourceRef}`,
  ]);
  if (
    (await command([
      "git",
      "status",
      "--porcelain",
      "--untracked-files=all",
    ])) !== "" ||
    (await command(["git", "remote"])) !== "" ||
    (await command(["git", "rev-parse", "--show-toplevel"])) !== STAGING ||
    (await command(["git", "branch", "--show-current"])) !== spec.branch ||
    (await command(["git", "rev-parse", "--verify", "HEAD^{commit}"])) !==
      initialSha
  )
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("template_source_verification_failed"),
    });
  await sandbox.writeFile(
    `${STAGING}/.git/${SOURCE_INITIALIZATION_MARKER}`,
    new TextEncoder().encode(JSON.stringify({ versionId, sourceRef })),
    end(),
  );
  // The parent is root-owned. Promotion is an exact trusted native operation;
  // a lost response is inspected through the existing target marker on retry.
  let promotion: { exitCode: number };
  try {
    promotion = await sandbox.promoteTemplateStaging(end());
  } catch (cause) {
    throw new VibeEasyError("execution.outcome_unknown", { cause });
  }
  if (promotion.exitCode !== 0)
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error(`template_promotion_exit_${promotion.exitCode}`),
    });
  if ((await sandbox.exists(STAGING, end())).exists)
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("template_bootstrap_target_appeared"),
    });
}
