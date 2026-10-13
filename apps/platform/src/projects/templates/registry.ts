import { VibeEasyError } from "../../errors.js";
import sourceOnlyAcceptance from "./acceptance-source-only-v1.json" with {
  type: "json",
};
import appV1 from "./app-v1.json" with { type: "json" };
import retainedAppV1 from "./app-v1-retained.json" with { type: "json" };
import basicV1 from "./basic-v1.json" with { type: "json" };
import gameV1 from "./game-v1.json" with { type: "json" };
import websiteV1 from "./website-v1.json" with { type: "json" };

export const APP_VERSION_ID = "01995b6f-0000-7000-8000-000000000004";
export const RETAINED_APP_SOURCE_REF =
  "app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0";
export const RETAINED_APP_INITIAL_SHA =
  "26409f92603be24c6c8ec13f08a90a7d60d3448e";
Object.freeze(retainedAppV1);
export const APP_SOURCE_REF =
  "app/1/sha256:3b02ebd05a03590e9a078101bea2aee77e1918e779fa6828aa94318c96d3142e";
export const APP_INITIAL_SHA = "e0fa8137f591867a92d629479e62237ac8f826b0";
Object.freeze(appV1);
export const BASIC_VERSION_ID = "01995b6f-0000-7000-8000-000000000006";
export const BASIC_SOURCE_REF =
  "basic/1/sha256:a939eda0eef180d237640f8be218771638a34f4e8e38c895fea1177ed5ad5e7d";
export const BASIC_INITIAL_SHA = "486fdbc095ad57ecbc32d3a2e590e647ac6f2739";
Object.freeze(basicV1);
export const WEBSITE_VERSION_ID = "01995b6f-0000-7000-8000-000000000007";
export const WEBSITE_SOURCE_REF =
  "website/1/sha256:4289e1bf771afa0bc3979a5338f5a6a13aef3de4bddefd202f1e3ed87965b0c8";
export const WEBSITE_INITIAL_SHA = "fd1aa90695332b1475b3ad53838e27f12092e2e9";
Object.freeze(websiteV1.files);
Object.freeze(websiteV1.binaryFiles);
export const GAME_VERSION_ID = "01995b6f-0000-7000-8000-000000000008";
export const GAME_SOURCE_REF =
  "game/1/sha256:95ecdca17c8a6222a4936c84e7dc442a5396f90f58291bcaf98e83ba7e6e1190";
export const GAME_INITIAL_SHA = "add450628a6fe78a6e080e29568cf1979cb2d9e8";
Object.freeze(gameV1);
// Native acceptance-only descriptor: no public catalog or default activation.
// Cloud fixtures create published Basic through the dashboard session endpoint.
export const SOURCE_ONLY_ACCEPTANCE_VERSION_ID =
  "01995b6f-0000-7000-8000-000000000005";
export const SOURCE_ONLY_ACCEPTANCE_REF =
  "acceptance-source-only/1/sha256:a939eda0eef180d237640f8be218771638a34f4e8e38c895fea1177ed5ad5e7d";
export const SOURCE_ONLY_ACCEPTANCE_SHA =
  "58eb3ecb0119d425d8aecd3fb806010ca4e0f593";
Object.freeze(sourceOnlyAcceptance);

// Exact retained artifacts only; authoring directories are never runtime inputs.
const versions = [
  {
    versionId: APP_VERSION_ID,
    templateKey: "app",
    sourceRef: RETAINED_APP_SOURCE_REF,
    files: retainedAppV1,
    initialSha: RETAINED_APP_INITIAL_SHA,
  },
  {
    versionId: GAME_VERSION_ID,
    templateKey: "game",
    sourceRef: GAME_SOURCE_REF,
    files: gameV1,
    initialSha: GAME_INITIAL_SHA,
  },
  {
    versionId: WEBSITE_VERSION_ID,
    templateKey: "website",
    sourceRef: WEBSITE_SOURCE_REF,
    files: websiteV1.files,
    binaryFiles: websiteV1.binaryFiles,
    initialSha: WEBSITE_INITIAL_SHA,
  },
  {
    versionId: BASIC_VERSION_ID,
    templateKey: "basic",
    sourceRef: BASIC_SOURCE_REF,
    files: basicV1,
    initialSha: BASIC_INITIAL_SHA,
  },
  {
    versionId: SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
    templateKey: "acceptance-source-only",
    sourceRef: SOURCE_ONLY_ACCEPTANCE_REF,
    files: sourceOnlyAcceptance,
    initialSha: SOURCE_ONLY_ACCEPTANCE_SHA,
  },
  {
    versionId: APP_VERSION_ID,
    templateKey: "app",
    sourceRef: APP_SOURCE_REF,
    files: appV1,
    initialSha: APP_INITIAL_SHA,
  },
] as const;

export function templateSource(versionId: string, sourceRef: string | null) {
  const version = versions.find(
    (entry) => entry.versionId === versionId && entry.sourceRef === sourceRef,
  );
  if (!version) throw new VibeEasyError("project.provisioning", {});
  return {
    files: version.files as Readonly<Record<string, string>>,
    binaryFiles: ("binaryFiles" in version
      ? version.binaryFiles
      : {}) as Readonly<Record<string, string>>,
    initialSha: version.initialSha,
  };
}
