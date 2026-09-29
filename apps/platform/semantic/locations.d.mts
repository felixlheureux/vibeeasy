export interface SemanticPosition { line: number; character: number }
export interface SemanticRange { start: SemanticPosition; end: SemanticPosition }
export interface SemanticLocation { uri?: string; range?: SemanticRange; targetUri?: string; targetSelectionRange?: SemanticRange }
export interface PublicLocation { path: string; range: SemanticRange }
export function normalizeLocations(
  raw: SemanticLocation | SemanticLocation[] | null,
  root: string,
  maxLocations: number,
  canonicalize?: (path: string) => Promise<string>,
): Promise<{ locations: PublicLocation[]; truncated: boolean; external_omitted: number }>;
