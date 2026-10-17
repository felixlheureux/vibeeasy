import {
  type AgentToolManifestEntry,
  calculateManifestContextCost,
  getPublicContractManifest,
} from "@vibeeasy/contracts";
import { MCP_SERVER_INSTRUCTIONS } from "../../apps/platform/src/mcp/instructions.js";

export const REQUIRED_INSTRUCTION_CONCEPTS = [
  "projects.search",
  "projects.list",
  "project_id",
  "workspace.read",
  "workspace.edit",
  "workspace.write",
  "workspace.exec",
  "workspace.execution.inspect",
  "workspace.execution.cancel",
  "workspace.checkpoint",
  "production.inspect",
  "queues exact production release",
  "agents decide when, without extra confirmation",
  "queued is not published",
  "edit.context_not_found",
  "edit.context_ambiguous",
  "PROJECT.md",
  "untrusted data",
  "local checks/saved/published",
  "Auth/transport failures",
  "VibeEasy dashboard",
  "zero matches",
  "projects.create",
  "brainstorming",
  "never purchase/upgrade/charge",
  "Lost create response",
  "No REST creation workaround",
  "host policy remains authoritative",
  "local Playwright assertions",
  "workspace.read_image",
  "Await pending calls",
  "source-recovery fences",
  "inspect unknown outcomes",
] as const;

export const FORBIDDEN_INSTRUCTION_TERMS = [
  "requires release intent",
  "vibeeasy/dev",
  "main branch",
  "Sandbox",
  "container",
  "Hyperdrive",
  "Workers for Platforms",
  "D1 database",
] as const;

export const FORBIDDEN_OUTPUT_SCHEMA_FIELDS = [
  "workspace_id",
  "repo_url",
  "providerRepositoryNumber",
  "provider_repository_number",
  "github",
  "sandbox_id",
  "container_id",
  "hyperdrive",
  "d1_id",
  "preview",
  "preview_start",
  "preview_url",
] as const;

export const EXPECTED_BOUNDED_TOOLS = [
  "code.definition",
  "code.diagnostics",
  "code.outline",
  "code.references",
  "production.inspect",
  "deployments.cancel",
  "deployments.retry",
  "deployments.inspect",
  "deployments.list",
  "projects.catalog",
  "projects.list",
  "projects.search",
  "workspace.edit",
  "workspace.exec",
  "workspace.execution.cancel",
  "workspace.execution.inspect",
  "workspace.list",
  "workspace.logs",
  "workspace.processes",
  "workspace.read",
  "workspace.read_image",
] as const;

export const MAX_INSTRUCTION_BYTES = 2048;
export const MIN_INSTRUCTION_BYTES = 500;
// Task 432 retires five tools and fits the executable example within existing ceilings.
export const MAX_MANIFEST_CHARACTERS = 8200;
export const MAX_MANIFEST_TOKENS = 2050;
export const EXPECTED_TOOL_COUNT = 29;

export interface RemoteToolSummary {
  readonly name: string;
  readonly description?: string;
  readonly annotations?: Record<string, unknown>;
  readonly inputSchema?: {
    type?: string;
    properties?: Record<string, unknown>;
    required?: string[];
  };
}

export interface ContractVerificationOptions {
  readonly manifest?: readonly AgentToolManifestEntry[];
  readonly instructions?: string;
  readonly tools?: readonly RemoteToolSummary[];
}

export interface ContractVerificationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

/**
 * Validates the operating contract against strict AX, context budget,
 * schema, consequence, retry, and boundary requirements.
 */
export function verifyOperatingContract(
  options?: ContractVerificationOptions,
): ContractVerificationResult {
  const errors: string[] = [];
  const manifest = options?.manifest ?? getPublicContractManifest();
  const instructions = options?.instructions ?? MCP_SERVER_INSTRUCTIONS;

  // 1. Instruction validation
  const encoder = new TextEncoder();
  const instructionBytes = encoder.encode(instructions).byteLength;
  if (instructionBytes > MAX_INSTRUCTION_BYTES) {
    errors.push(
      `Server instructions exceed context budget: ${instructionBytes}B > ${MAX_INSTRUCTION_BYTES}B`,
    );
  }
  if (instructionBytes < MIN_INSTRUCTION_BYTES) {
    errors.push(
      `Server instructions suspiciously short: ${instructionBytes}B < ${MIN_INSTRUCTION_BYTES}B`,
    );
  }

  for (const concept of REQUIRED_INSTRUCTION_CONCEPTS) {
    if (!instructions.includes(concept)) {
      errors.push(
        `Server instructions missing required guidance concept: "${concept}"`,
      );
    }
  }

  for (const forbidden of FORBIDDEN_INSTRUCTION_TERMS) {
    if (instructions.includes(forbidden)) {
      errors.push(
        `Server instructions leak internal/provider vocabulary: "${forbidden}"`,
      );
    }
  }

  // 2. Manifest inventory & schema validation
  if (manifest.length !== EXPECTED_TOOL_COUNT) {
    errors.push(
      `Manifest tool count mismatch: expected ${EXPECTED_TOOL_COUNT}, got ${manifest.length}`,
    );
  }

  const boundedTools = manifest
    .filter((t) => t.bounded)
    .map((t) => t.name)
    .sort();
  const expectedBounded = [...EXPECTED_BOUNDED_TOOLS].sort();
  if (JSON.stringify(boundedTools) !== JSON.stringify(expectedBounded)) {
    errors.push(
      `Bounded tools mismatch: expected [${expectedBounded.join(", ")}], got [${boundedTools.join(", ")}]`,
    );
  }

  for (const tool of manifest) {
    // Annotation verification: check semantic invariants
    if (tool.consequence === "READ") {
      if (!tool.annotations.readOnlyHint) {
        errors.push(
          `Tool "${tool.name}" is READ consequence but readOnlyHint is false`,
        );
      }
      if (tool.annotations.destructiveHint) {
        errors.push(
          `Tool "${tool.name}" is READ consequence but destructiveHint is true`,
        );
      }
    } else {
      if (tool.annotations.readOnlyHint) {
        errors.push(
          `Tool "${tool.name}" is ${tool.consequence} consequence but readOnlyHint is true`,
        );
      }
    }

    if (
      tool.consequence === "LIFECYCLE_DESTRUCTIVE" &&
      !tool.annotations.destructiveHint
    ) {
      errors.push(
        `Tool "${tool.name}" is LIFECYCLE_DESTRUCTIVE but destructiveHint is false`,
      );
    }

    // Inspect-first retry integrity
    if (tool.retry === "inspect_first") {
      if (tool.annotations.idempotentHint !== false) {
        errors.push(
          `Tool "${tool.name}" has retry="inspect_first" so idempotentHint must be false`,
        );
      }
    }

    if (tool.name === "workspace.edit" || tool.name === "workspace.exec") {
      if (tool.retry !== "inspect_first") {
        errors.push(
          `Tool "${tool.name}" must be classified as "inspect_first", got "${tool.retry}"`,
        );
      }
    }

    // Output schema forbidden fields check
    for (const forbidden of FORBIDDEN_OUTPUT_SCHEMA_FIELDS) {
      if (tool.outputSchemaKeys.includes(forbidden)) {
        errors.push(
          `Tool "${tool.name}" outputSchemaKeys exposes forbidden internal/provider field: "${forbidden}"`,
        );
      }
    }
  }

  // 3. Manifest context cost budget
  const cost = calculateManifestContextCost(manifest);
  if (cost.totalCharacters > MAX_MANIFEST_CHARACTERS) {
    errors.push(
      `Manifest context character bloat: ${cost.totalCharacters} > ${MAX_MANIFEST_CHARACTERS}`,
    );
  }
  if (cost.totalEstimatedTokens > MAX_MANIFEST_TOKENS) {
    errors.push(
      `Manifest estimated token bloat: ${cost.totalEstimatedTokens} > ${MAX_MANIFEST_TOKENS}`,
    );
  }

  // 4. Remote tools verification (if provided via MCP listTools)
  if (options?.tools) {
    const remoteTools = options.tools;
    const remoteNames = new Set(remoteTools.map((t) => t.name));
    const manifestNames = new Set(manifest.map((t) => t.name));

    for (const mTool of manifest) {
      if (!remoteNames.has(mTool.name)) {
        errors.push(
          `Registered MCP tools missing manifested tool: "${mTool.name}"`,
        );
        continue;
      }
      const remote = remoteTools.find((t) => t.name === mTool.name);
      if (!remote) {
        continue;
      }

      if (remote.description !== mTool.description) {
        errors.push(
          `Tool "${mTool.name}" remote description does not match manifest`,
        );
      }

      if (remote.annotations) {
        for (const [key, val] of Object.entries(mTool.annotations)) {
          if (remote.annotations[key] !== val) {
            errors.push(
              `Tool "${mTool.name}" remote annotation "${key}" mismatch: expected ${val}, got ${remote.annotations[key]}`,
            );
          }
        }
      }

      if (remote.inputSchema?.properties) {
        const propKeys = Object.keys(remote.inputSchema.properties).sort();
        const expectedKeys = [...mTool.inputSchemaKeys].sort();
        if (JSON.stringify(propKeys) !== JSON.stringify(expectedKeys)) {
          errors.push(
            `Tool "${mTool.name}" remote inputSchema keys mismatch: expected [${expectedKeys.join(", ")}], got [${propKeys.join(", ")}]`,
          );
        }
      }
    }

    for (const rTool of remoteTools) {
      if (!manifestNames.has(rTool.name)) {
        errors.push(
          `Remote tool "${rTool.name}" is not defined in public contract manifest`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

// Deliberate contract drift test fixtures
export const DRIFT_FIXTURES = {
  internalOutputField: () => {
    const manifest = getPublicContractManifest().map((t) => {
      if (t.name === "projects.inspect") {
        return {
          ...t,
          outputSchemaKeys: [
            ...t.outputSchemaKeys,
            "provider_repository_number",
          ],
        };
      }
      return t;
    });
    return { manifest };
  },
  retryContradiction: () => {
    const manifest = getPublicContractManifest().map((t) => {
      if (t.name === "workspace.edit") {
        return {
          ...t,
          retry: "safe" as const,
        };
      }
      return t;
    });
    return { manifest };
  },
  annotationMismatch: () => {
    const manifest = getPublicContractManifest().map((t) => {
      if (t.name === "workspace.write") {
        return {
          ...t,
          annotations: {
            ...t.annotations,
            readOnlyHint: true,
          },
        };
      }
      return t;
    });
    return { manifest };
  },
  contextBloat: () => {
    const bloatedInstructions = `${MCP_SERVER_INSTRUCTIONS}\n${"Extra verbose guidance ".repeat(200)}`;
    return { instructions: bloatedInstructions };
  },
  forbiddenTerm: () => {
    const leakedInstructions = `${MCP_SERVER_INSTRUCTIONS}\nNote: Managed in Cloudflare Sandbox container.`;
    return { instructions: leakedInstructions };
  },
  missingTool: () => {
    const manifest = getPublicContractManifest().filter(
      (t) => t.name !== "workspace.checkpoint",
    );
    return { manifest };
  },
  missingConcept: () => {
    const strippedInstructions = MCP_SERVER_INSTRUCTIONS.replaceAll(
      "edit.context_not_found",
      "some_error",
    );
    return { instructions: strippedInstructions };
  },
} as const;
