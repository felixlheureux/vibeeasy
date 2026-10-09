import { VibeEasyError } from "../../errors.js";
import sourceOnlyAcceptance from "./acceptance-source-only-v1.json" with {
  type: "json",
};
import appV1 from "./app-v1.json" with { type: "json" };
import basicV1 from "./basic-v1.json" with { type: "json" };
import gameV1 from "./game-v1.json" with { type: "json" };
import starterV1 from "./starter-v1.json" with { type: "json" };
import starterV2 from "./starter-v2.json" with { type: "json" };
import websiteV1 from "./website-v1.json" with { type: "json" };

// Retain this artifact when templates/starter evolves. New versions need new artifacts.
export const STARTER_VERSION_ID = "01995b6f-0000-7000-8000-000000000001";
export const STARTER_SOURCE_REF =
  "starter/1/sha256:a753c8c903138da3a04fbbe83ccf379dc496856207e987b1de8489491568babd";
export const STARTER_INITIAL_SHA = "ef4037dd1e9017d6ced17055872046e622c95103";
Object.freeze(starterV1);
export const STARTER_V2_VERSION_ID = "01995b6f-0000-7000-8000-000000000002";
export const STARTER_V2_SOURCE_REF =
  "starter/2/sha256:3aed49d8b8ca05d52ef3de9cec7f442a01632beb6844d27646550fa2f6695c73";
export const STARTER_V2_INITIAL_SHA =
  "26db7e5818b5fffd1b36b30b610d524326c25e96";
Object.freeze(starterV2);
export const APP_VERSION_ID = "01995b6f-0000-7000-8000-000000000004";
export const APP_SOURCE_REF =
  "app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0";
export const APP_INITIAL_SHA = "26409f92603be24c6c8ec13f08a90a7d60d3448e";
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
// Acceptance-only descriptor: no migration/default catalog activation. The cloud
// fixture registers and removes its own catalog rows without altering App/starter.
export const SOURCE_ONLY_ACCEPTANCE_VERSION_ID =
  "01995b6f-0000-7000-8000-000000000005";
export const SOURCE_ONLY_ACCEPTANCE_REF =
  "acceptance-source-only/1/sha256:53701b64131ebf5366fa1e095603dad260b9736f6c3a20b53b991806a9004302";
export const SOURCE_ONLY_ACCEPTANCE_SHA =
  "cd033783d92e5296b579dd52cabe99a66156aed5";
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
    versionId: STARTER_VERSION_ID,
    templateKey: "starter",
    sourceRef: STARTER_SOURCE_REF,
    files: starterV1,
    initialSha: STARTER_INITIAL_SHA,
  },
  {
    versionId: STARTER_V2_VERSION_ID,
    templateKey: "starter",
    sourceRef: STARTER_V2_SOURCE_REF,
    files: starterV2,
    initialSha: STARTER_V2_INITIAL_SHA,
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
