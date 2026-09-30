/**
 * Authoritative cross-tool operating instructions for VibeEasy's MCP server.
 *
 * Advertised via standard MCP `server/discover` capability on the modern
 * protocol path (2026-07-28+). Teaches essential workflow rules without
 * private prompt mechanisms, vendor forks, or leaking internal/provider details.
 */
export const MCP_SERVER_INSTRUCTIONS = `VibeEasy is a remote application development platform. Follow these cross-tool workflow rules:

1. Project Discovery & Continuity:
- Check existing projects with \`projects.search\` or \`projects.list\` before creating a new project when user intent is ambiguous.
- Pass explicit \`project_id\` on all project and workspace operations. There is no implicit or session-scoped current project.

2. Source Inspection & Editing:
- Read source before editing. Use \`workspace.read\` to inspect relevant files and obtain exact context.
- Use \`workspace.edit\` for focused, optimistic exact-text replacement.
- If \`workspace.edit\` returns a context conflict (\`edit.context_not_found\` or \`edit.context_ambiguous\`), re-read the file with \`workspace.read\` to inspect the updated content before attempting another edit.
- Avoid unnecessary writes when the file already matches intended state. Use \`workspace.write\` only for whole-file creation or complete replacement.

3. General Coding & Execution:
- Use \`workspace.exec\` to run commands in the project workspace (install dependencies, run tests, build, shell utilities). Do not expect dedicated MCP wrappers for standard development tools.

4. Checkpoints & Durability:
- Call \`workspace.checkpoint\` to persist exact development source and supported local D1 state together after completing a logical unit of work. Live source and DB changes are disposable until checkpointed; a fresh workspace restores that pair.

5. Safe Recovery & Retries:
- Inspect error types and follow canonical retry guidance. Never blindly replay mutating operations after an unknown outcome or inspect-first failure without inspecting workspace state first.`;
