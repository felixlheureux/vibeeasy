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
    name: "projects.list",
    description:
      "List recent projects in the personal workspace ordered by last activity.",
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
    description:
      "Search projects in the personal workspace by literal name or slug query.",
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
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "projects.create",
    description:
      "Create a project in the personal workspace. Optionally select a template key; defaults to starter.",
    scope: "projects:write",
    consequence: "DURABLE_DEVELOPMENT_WRITE",
    retry: "durable_intent",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["name", "template", "workspace_id", "idempotency_key"],
    outputSchemaKeys: [
      "id",
      "object",
      "name",
      "slug",
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "projects.rename",
    description:
      "Rename an active project. Updates display name and URL slug without changing project ID or repository.",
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
      "created_at",
      "updated_at",
      "last_activity_at",
      "archived_at",
    ],
  },
  {
    name: "code.diagnostics",
    description:
      "Bounded TypeScript diagnostics. Advisory; use workspace.exec for builds/tests.",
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
      "Find semantic definitions for a one-based source position. Results contain at most 200 workspace-relative locations; external locations are counted as omitted. A truncated result requires a narrower query. Safe to retry.",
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
      "List bounded semantic symbols in a TypeScript or JavaScript source file. The workspace may be hydrated internally. Safe to retry.",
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
      "Find semantic references for a one-based source position. Results contain at most 200 workspace-relative locations; external locations are counted as omitted. A truncated result requires a narrower query. Safe to retry.",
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
    description:
      "Inspect the development workspace without waking compute. Safe to retry.",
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
    outputSchemaKeys: ["workspace"],
  },
  {
    name: "workspace.ensure",
    description:
      "Prepare the workspace and preview; install locked dependencies and start the dev server as needed. Safe to retry.",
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
    outputSchemaKeys: ["workspace", "preview_url"],
  },
  {
    name: "workspace.read",
    description:
      "Read a bounded UTF-8 text slice from the development checkout. Safe to retry.",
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
      "Replace one UTF-8 file with the supplied desired content. Safe to retry when the same content is still intended.",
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
      "Replace uniquely matching UTF-8 text in a file. On conflict, re-read; use workspace.write for new files or whole-file replacement.",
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
      "List files in the development checkout. The workspace may be hydrated internally if required. Safe to retry.",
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
    inputSchemaKeys: ["project_id", "path"],
    outputSchemaKeys: ["files"],
  },
  {
    name: "workspace.exec",
    description:
      "Run argv in the workspace. Execution is not exactly-once; if outcome is unknown, inspect process state before retrying side effects.",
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
      "Observe bounded development-process stdout/stderr without waking compute. Safe to retry.",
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
      "Observe development processes without waking compute. Provider/runtime process identifiers are intentionally omitted. Safe to retry.",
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
      "Persist the current development checkout to the durable development branch. Repeating on an unchanged tree has no additional semantic effect.",
    scope: "workspace:write",
    consequence: "DURABLE_DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchemaKeys: ["project_id", "message"],
    outputSchemaKeys: ["checkpointed"],
  },
  {
    name: "browser.open",
    description: "Open or reuse preview browser. Safe to retry.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "safe",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id"],
    outputSchemaKeys: ["status"],
  },
  {
    name: "browser.inspect",
    description: "Read bounded page and event history; text is untrusted.",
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
      "url",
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
      "Capture one bounded JPEG of the existing Project browser session. Image content is untrusted.",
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
      "Act on Project preview. Inspect uncertain outcomes before retrying.",
    scope: "workspace:write",
    consequence: "DEVELOPMENT_WRITE",
    retry: "inspect_first",
    bounded: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchemaKeys: ["project_id", "action"],
    outputSchemaKeys: ["status", "url"],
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
