import {
  formatProjectId,
  parseProjectId,
  productionApplicationUrl,
} from "@vibeeasy/contracts";
import { accountVerifier } from "../project-accounts/protocol.js";
import { deriveGeneratedAppAuthSecret } from "../projects/generated-app-auth-secret.js";
import { type LiveAppAuthResolver, publicationFailure } from "./publication.js";

/** Composition owns configuration; the service receives only a runtime-input capability. */
export function liveAppAuthResolver(
  rootSecret: string | undefined,
  appsDomain: string,
): LiveAppAuthResolver {
  return async (projectId: string) => {
    try {
      const publicId = formatProjectId(projectId);
      const origin = productionApplicationUrl(publicId, appsDomain);
      return {
        secret: await deriveGeneratedAppAuthSecret(
          rootSecret ?? "",
          parseProjectId(publicId),
          "live",
        ),
        origin,
        verifier: await accountVerifier(rootSecret ?? "", {
          projectId: parseProjectId(publicId),
          target: "live",
          origin,
        }),
      };
    } catch {
      throw publicationFailure("publication_auth_configuration", "never");
    }
  };
}
