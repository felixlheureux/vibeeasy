export function discoverDiagnosticFiles(root: string, scope: "changed" | "workspace", maxFiles: number, deadlineMs: number): Promise<{
  files: { path: string; actual: string }[];
  truncated: boolean;
}>;
export function normalizeTsDiagnostics(path: string, bodies: unknown[], maxCount: number, maxMessage: number, maxTextBytes?: number): {
  diagnostics: {
    path: string;
    range: { start: { line: number; character: number }; end: { line: number; character: number } };
    severity: "error" | "warning" | "suggestion";
    code: number;
    message: string;
  }[];
  truncated: boolean;
};
export function readDiagnosticSource(actual: string, maxBytes: number): Promise<string | null>;
