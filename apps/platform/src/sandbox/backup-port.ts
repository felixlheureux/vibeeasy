import type { ISandbox } from "@cloudflare/sandbox";

export const TEMPLATE_BOOTSTRAP_DIR = "/workspace/.vibeeasy-template-bootstrap";

export type WorkspaceBackupRestoreResult =
  | { status: "restored" }
  | { status: "miss"; reason: "invalid" | "missing" | "expired" | "corrupt" };

export interface TemplateBackupRestorer {
  restoreTemplate(
    sandbox: Pick<ISandbox, "restoreBackup">,
    storedHandle: unknown,
  ): Promise<WorkspaceBackupRestoreResult>;
}
