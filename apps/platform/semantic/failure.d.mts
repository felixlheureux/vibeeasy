export const SAFE_SEMANTIC_FAILURES: ReadonlySet<string>;
export type SemanticPhase = "startup" | "health.version" | "lsp.response" | "lsp.frame" | "lsp.process" | "request.decode" | "request.outline" | "request.definition" | "request.references" | "request.diagnostics";
export interface SemanticFailureDiagnostic {
  version: 1;
  category: string;
  phase: SemanticPhase;
  incomplete: true;
  omitted: "untrusted_error_text_data_and_source";
  nodes: Array<{
    type: string;
    reason: string;
    phase: SemanticPhase;
    parent?: number;
    relation?: "cause" | "aggregate";
    index?: number;
    method?: string;
    rpc_code?: number;
    native_code?: string;
    frames: Array<{ file: string; line: number; column: number }>;
  }>;
}
export function languageServerFailure(original: unknown, method: string): Error;
export function semanticFailureCategory(error: unknown): string;
export function semanticFailureDiagnostic(error: unknown, phase: SemanticPhase): SemanticFailureDiagnostic;
export function decodeSemanticFailure(value: unknown): Error | undefined;
