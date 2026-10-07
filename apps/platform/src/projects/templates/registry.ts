import { VibeEasyError } from "../../errors.js";
import appV1 from "./app-v1.json" with { type: "json" };
import starterV1 from "./starter-v1.json" with { type: "json" };
import starterV2 from "./starter-v2.json" with { type: "json" };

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
  "app/1/sha256:fdbfd91b23f1fc8d019131310a4bf1b9414bcd6890f47d79bdf450170c8a4f76";
export const APP_INITIAL_SHA = "b6ef19ec68342b8a1e6901ce30f3ed5eaeebca46";
Object.freeze(appV1);

// Exact retained artifacts only; authoring directories are never runtime inputs.
const versions = [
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
    initialSha: version.initialSha,
  };
}
