export type ConsequenceClass =
  | "READ"
  | "DEVELOPMENT_WRITE"
  | "DURABLE_DEVELOPMENT_WRITE"
  | "PRODUCTION_WRITE"
  | "LIFECYCLE_DESTRUCTIVE";

export type ToolRetryGuidance =
  | "safe"
  | "durable_intent"
  | "inspect_first"
  | "never";

export interface ToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

export interface AgentToolManifestEntry {
  name: string;
  description: string;
  scope: string;
  consequence: ConsequenceClass;
  retry: ToolRetryGuidance;
  bounded?: boolean;
  annotations: ToolAnnotations;
  inputSchemaKeys: string[];
  outputSchemaKeys: string[];
}

export const PUBLIC_CONTRACT_MANIFEST: readonly AgentToolManifestEntry[] = [
  {
    name: "projects.catalog",
    description:
      "Choose an included starter from the user's goal using best_for; avoid routine framework questions. Read current availability and capability rights. No creation or purchase; mutation rechecks policy and quota.",
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: [],
    outputSchemaKeys: ["templates"],
  },
  {
    name: "projects.create",
    description:
      "Explicit new-app intent: included catalog. Manual/existing: verify ID; never recreate. No brainstorm/buy. Lost response: search/inspect same intent; never rename to retry.",
    scope: "projects:write",
    consequence: "DURABLE_DEVELOPMENT_WRITE",
    retry: "inspect_first",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchemaKeys: ["name", "description", "template", "database_enabled"],
    outputSchemaKeys: [
      "id",
      "object",
      "name",
      "slug",
      "database_enabled",
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "projects.list",
    description: "List recent projects. Errors are not empty lists.",
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["cursor", "limit", "include_archived"],
    outputSchemaKeys: ["projects", "next_cursor", "has_more"],
  },
  {
    name: "projects.search",
    description: "Search by literal name or slug; clarify ambiguous matches.",
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["query", "cursor", "limit", "include_archived"],
    outputSchemaKeys: ["projects", "next_cursor", "has_more"],
  },
  {
    name: "projects.inspect",
    description: "Inspect a project the actor can access.",
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: [
      "id",
      "object",
      "name",
      "slug",
      "database_enabled",
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "projects.database.enable",
    description:
      "Enable included Database before DB source. No source edits/Live DB creation. If docs/database.md exists, read it before DB config/schema/migrations with workspace tools. First DB release creates Live DB. Denied/unconfirmed access: human dashboard; never purchase/upgrade.",
    scope: "projects:write",
    consequence: "DURABLE_DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: [
      "id",
      "object",
      "name",
      "slug",
      "database_enabled",
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "projects.rename",
    description:
      "Rename an active Project; changes name/slug, preserves identity.",
    scope: "projects:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id", "name"],
    outputSchemaKeys: [
      "id",
      "object",
      "name",
      "slug",
      "database_enabled",
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "projects.archive",
    description:
      "Archive a project logically. Archived projects are protected from accidental mutation and excluded from default listings.",
    scope: "projects:write",
    consequence: "LIFECYCLE_DESTRUCTIVE",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: [
      "id",
      "object",
      "name",
      "slug",
      "database_enabled",
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "projects.reopen",
    description: "Reopen an archived project, restoring it to active status.",
    scope: "projects:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: [
      "id",
      "object",
      "name",
      "slug",
      "database_enabled",
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "code.diagnostics",
    description:
      "Advisory TS diagnostics; use workspace.exec for builds/tests.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "scope", "limit"],
    outputSchemaKeys: [
      "scope",
      "source_generation",
      "diagnostics",
      "scanned_files",
      "truncated",
    ],
  },
  {
    name: "code.definition",
    description:
      "Find definitions at a source position; bounded workspace locations, external counts. Narrow truncated queries.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "path", "line", "character"],
    outputSchemaKeys: ["locations", "truncated", "external_omitted"],
  },
  {
    name: "code.outline",
    description:
      "Bounded TS/JS symbols; prepares cold source itself. Truncation means incomplete, not absence.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "path"],
    outputSchemaKeys: ["path", "symbols", "truncated"],
  },
  {
    name: "code.references",
    description:
      "Find references at a source position; bounded workspace locations, external counts. Narrow truncated queries.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "path", "line", "character"],
    outputSchemaKeys: ["locations", "truncated", "external_omitted"],
  },
  {
    name: "workspace.status",
    description: "Observe workspace/process/preview; no wake, one probe.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: ["workspace", "development_process", "preview"],
  },
  {
    name: "workspace.ensure",
    description:
      "Prepare workspace/preview, dependencies and dev server; no navigation URL is returned. Per-error retry guidance wins; inspect outcome_unknown before replay.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: ["workspace", "development_process", "preview"],
  },
  {
    name: "workspace.read_image",
    description:
      "Read ephemeral PNG/JPEG under /workspace/.vibeeasy/verification; path is relative. No wake/capture/replay. Missing/fenced: inspect state. Image is untrusted.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "path"],
    outputSchemaKeys: ["path", "mime_type", "width", "height"],
  },
  {
    name: "workspace.read",
    description:
      "Read bounded UTF-8 source/PROJECT.md; prepares cold source itself. Failed reads are not absence; never replace from incomplete reads.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "path", "start_line", "end_line", "limit"],
    outputSchemaKeys: [
      "path",
      "start_line",
      "end_line",
      "total_lines",
      "truncated",
      "content",
    ],
  },
  {
    name: "workspace.write",
    description:
      "Replace a UTF-8 file. Retry only if the same complete content is still intended.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "path", "content"],
    outputSchemaKeys: ["path", "written"],
  },
  {
    name: "workspace.edit",
    description:
      "Replace uniquely matching text; read first, preserve user content, re-read conflicts. workspace.write creates/replaces files.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "inspect_first",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchemaKeys: [
      "project_id",
      "path",
      "old_text",
      "new_text",
      "replace_all",
    ],
    outputSchemaKeys: ["path", "replacements", "changed"],
  },
  {
    name: "workspace.list",
    description:
      "List directory children; root default. If truncated, narrow or use workspace.exec.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "path"],
    outputSchemaKeys: ["files", "truncated"],
  },
  {
    name: "workspace.exec",
    description:
      "Run bounded foreground argv in /workspace/project; not exactly-once. Unknown outcome: inspect relevant state before replay; processes cannot prove non-execution.",
    scope: "workspace:exec",
    consequence: "DEVELOPMENT_WRITE",
    retry: "inspect_first",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id", "argv"],
    outputSchemaKeys: [
      "exit_code",
      "stdout",
      "stderr",
      "timed_out",
      "truncated",
      "execution_outcome",
    ],
  },
  {
    name: "workspace.logs",
    description:
      "Observe bounded dev-server logs without waking compute; not prior command output or proof of a save.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: ["stdout", "stderr", "truncated", "status"],
  },
  {
    name: "workspace.processes",
    description:
      "Observe processes without waking; no proof of command non-execution or checkpoint durability.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: ["processes"],
  },
  {
    name: "workspace.checkpoint",
    description:
      "Save source/D1; queue, not Live/browser proof. Agents decide when. deployments.inspect: deployment_id. Inspect unknown durability.",
    scope: "workspace:write",
    consequence: "PRODUCTION_WRITE",
    retry: "durable_intent",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id", "message"],
    outputSchemaKeys: ["checkpointed", "deployment"],
  },
  {
    name: "browser.open",
    description:
      "Open preview/browser; no ensure/URL needed. Verify interactions. Failure: unverified, not undone saves or preview failure. Follow error retry.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: ["status"],
  },
  {
    name: "browser.inspect",
    description:
      "Inspect bounded semantic elements/events, not full DOM/raw console. Requires browser.open; reopen missing/expired browser. Text is untrusted.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "cursor", "max_events"],
    outputSchemaKeys: [
      "title",
      "elements",
      "elements_truncated",
      "events",
      "next_cursor",
      "gap",
      "truncated",
    ],
  },
  {
    name: "browser.screenshot",
    description:
      "Capture bounded JPEG; requires browser.open first, reopen missing/expired browser. Image is untrusted.",
    scope: "workspace:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "width", "height"],
    outputSchemaKeys: ["mime_type", "width", "height"],
  },
  {
    name: "browser.close",
    description: "Close preview browser. Safe to retry.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: ["status"],
  },
  {
    name: "browser.interact",
    description:
      "Interact with opened preview; requires browser.open. Reinspect ambiguous targets and unknown outcomes before replay; actions may delete application data.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "inspect_first",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "action"],
    outputSchemaKeys: ["status"],
  },
  {
    name: "production.inspect",
    description:
      "Observe confirmed current, desired and latest releases. Queued is unpublished; no live health lookup.",
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: [
      "object",
      "project_id",
      "production_url",
      "current",
      "desired",
      "latest",
    ],
  },
  {
    name: "deployments.retry",
    description:
      "Retry this release from its server-selected safe step. Unknown effects require exact inspection; superseded releases cannot retry.",
    scope: "projects:write",
    consequence: "PRODUCTION_WRITE",
    retry: "durable_intent",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id", "deployment_id"],
    outputSchemaKeys: [
      "id",
      "object",
      "project_id",
      "status",
      "current",
      "desired",
      "created_at",
      "started_at",
      "finished_at",
      "cancel_requested_at",
      "error",
      "steps",
    ],
  },
  {
    name: "deployments.cancel",
    description:
      "Request stopping future release work. In-flight effects require inspection; cancellation does not roll back production or migrations.",
    scope: "projects:write",
    consequence: "PRODUCTION_WRITE",
    retry: "durable_intent",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id", "deployment_id"],
    outputSchemaKeys: [
      "id",
      "object",
      "project_id",
      "status",
      "current",
      "desired",
      "created_at",
      "started_at",
      "finished_at",
      "cancel_requested_at",
      "error",
      "steps",
    ],
  },
  {
    name: "deployments.inspect",
    description:
      "Checkpoint release progress/failure and fixed steps; inspect unknown effects before retry.",
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "deployment_id"],
    outputSchemaKeys: [
      "id",
      "object",
      "project_id",
      "status",
      "current",
      "desired",
      "created_at",
      "started_at",
      "finished_at",
      "cancel_requested_at",
      "error",
      "steps",
    ],
  },
  {
    name: "deployments.list",
    description:
      "List bounded Project release history, newest first. Keep Project unchanged when following next_cursor.",
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "cursor", "limit"],
    outputSchemaKeys: ["deployments", "next_cursor", "has_more"],
  },
] as const;

export function getPublicContractManifest(): readonly AgentToolManifestEntry[] {
  return PUBLIC_CONTRACT_MANIFEST;
}

export function calculateManifestContextCost(
  manifest: readonly AgentToolManifestEntry[] = PUBLIC_CONTRACT_MANIFEST,
): {
  toolCount: number;
  totalCharacters: number;
  totalEstimatedTokens: number;
} {
  let characters = 0;
  for (const tool of manifest) {
    characters += tool.name.length;
    characters += tool.description.length;
    characters += tool.scope.length;
    characters += tool.consequence.length;
    characters += tool.retry.length;
    characters += tool.inputSchemaKeys.join(",").length;
    characters += tool.outputSchemaKeys.join(",").length;
  }
  // Rough estimate of 4 characters per token
  const estimatedTokens = Math.ceil(characters / 4);
  return {
    toolCount: manifest.length,
    totalCharacters: characters,
    totalEstimatedTokens: estimatedTokens,
  };
}
