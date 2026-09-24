export interface ParityCheckOptions {
  rootDir?: string;
  platformPkgJson?: Record<string, unknown>;
  rootPkgJson?: Record<string, unknown>;
  dockerfileContent?: string;
  skipFileExistenceChecks?: boolean;
}

export interface ParityCheckDetails {
  hostSandboxVersion?: string;
  dockerSandboxVersion?: string;
  nodeImageTag?: string;
  dockerPnpmVersion?: string;
  rootPnpmVersion?: string;
}

export interface ParityCheckResult {
  ok: boolean;
  errors: string[];
  details: ParityCheckDetails;
}

export function checkSandboxVersionParity(
  options?: ParityCheckOptions,
): ParityCheckResult;
