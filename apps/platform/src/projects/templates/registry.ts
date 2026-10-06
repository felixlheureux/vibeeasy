import { VibeEasyError } from "../../errors.js";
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
export function templateSource(versionId: string, sourceRef: string | null) {
  if (
    versionId === STARTER_V2_VERSION_ID &&
    sourceRef === STARTER_V2_SOURCE_REF
  )
    return {
      files: starterV2 as Readonly<Record<string, string>>,
      initialSha: STARTER_V2_INITIAL_SHA,
    };
  if (versionId !== STARTER_VERSION_ID || sourceRef !== STARTER_SOURCE_REF)
    throw new VibeEasyError("project.provisioning", {});
  return {
    files: starterV1 as Readonly<Record<string, string>>,
    initialSha: STARTER_INITIAL_SHA,
  };
}
