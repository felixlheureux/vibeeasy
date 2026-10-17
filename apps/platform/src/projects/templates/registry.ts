import { VibeEasyError } from "../../errors.js";
import sourceOnlyAcceptance from "./acceptance-source-only-v1.json" with {
  type: "json",
};
import appV1 from "./app-v1.json" with { type: "json" };
import basicV1 from "./basic-v1.json" with { type: "json" };
import gameV1 from "./game-v1.json" with { type: "json" };
import websiteV1 from "./website-v1.json" with { type: "json" };
import websiteV2 from "./website-v2.json" with { type: "json" };

export const APP_VERSION_ID = "01995b6f-0000-7000-8000-000000000004";
export const APP_SOURCE_REF =
  "app/1/sha256:ccc721fd2252f1efd731198bc99c5c4a0980e7ba6c8b306374c0f39d22b8523d";
export const APP_INITIAL_SHA = "1a0dc632ca4458f557898da6906e1f3ae8eb632d";
Object.freeze(appV1);
export const BASIC_VERSION_ID = "01995b6f-0000-7000-8000-000000000006";
export const BASIC_SOURCE_REF =
  "basic/1/sha256:40523c122a2302f8bf795ec9e40975e087bba79e96c439cda591d0a74f97c867";
export const BASIC_INITIAL_SHA = "cec223ebbd770e02cd5233e13541550623385484";
Object.freeze(basicV1);
const WEBSITE_V1_VERSION_ID = "01995b6f-0000-7000-8000-000000000007";
const WEBSITE_V1_SOURCE_REF =
  "website/1/sha256:4289e1bf771afa0bc3979a5338f5a6a13aef3de4bddefd202f1e3ed87965b0c8";
const WEBSITE_V1_INITIAL_SHA = "fd1aa90695332b1475b3ad53838e27f12092e2e9";
Object.freeze(websiteV1.files);
Object.freeze(websiteV1.binaryFiles);
export const WEBSITE_VERSION_ID = "01995b6f-0000-7000-8000-000000000009";
export const WEBSITE_SOURCE_REF =
  "website/2/sha256:c761d283e30c5a47888bac1836269ef8c8808e94d4c14e503c709bf627a6397d";
export const WEBSITE_INITIAL_SHA = "fcd0df1760148d4f0408841e4dea9c7d9108fbac";
Object.freeze(websiteV2.files);
Object.freeze(websiteV2.binaryFiles);
export const GAME_VERSION_ID = "01995b6f-0000-7000-8000-000000000008";
export const GAME_SOURCE_REF =
  "game/1/sha256:1f5b806a7c74844cc046a259955a5d20f68d4fc5f95476b6e1289c5bba4c9eb5";
export const GAME_INITIAL_SHA = "789304e4321fefbfa82b8d21c73d54544d2ab87f";
Object.freeze(gameV1);
// Native acceptance-only descriptor: no public catalog or default activation.
// Cloud fixtures create published Basic through the dashboard session endpoint.
export const SOURCE_ONLY_ACCEPTANCE_VERSION_ID =
  "01995b6f-0000-7000-8000-000000000005";
export const SOURCE_ONLY_ACCEPTANCE_REF =
  "acceptance-source-only/1/sha256:40523c122a2302f8bf795ec9e40975e087bba79e96c439cda591d0a74f97c867";
export const SOURCE_ONLY_ACCEPTANCE_SHA =
  "d56ff4b5cae489730689bccc61714bdcc559b845";
Object.freeze(sourceOnlyAcceptance);

// Exact retained artifacts only; authoring directories are never runtime inputs.
const versions = [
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
    files: websiteV2.files,
    binaryFiles: websiteV2.binaryFiles,
    initialSha: WEBSITE_INITIAL_SHA,
  },
  {
    versionId: WEBSITE_V1_VERSION_ID,
    templateKey: "website",
    sourceRef: WEBSITE_V1_SOURCE_REF,
    files: websiteV1.files,
    binaryFiles: websiteV1.binaryFiles,
    initialSha: WEBSITE_V1_INITIAL_SHA,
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
