import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import { agentScopes } from "@vibeeasy/protocol";
import { jwt } from "better-auth/plugins";

// This currently rejects unknown CIMD clients. Replace it only with a transport
// that resolves once, rejects special-use IPs, pins the selected address, and
// preserves TLS verification of the original hostname. Global fetch is unsafe.
export const rejectUnconfiguredCimdFetch = async (): Promise<Response> => {
  throw new Error("CIMD metadata transport is not configured");
};

export function authOptions(baseURL: string, resourceURL?: string) {
  const resource = resourceURL ?? new URL("/mcp", baseURL).toString();
  return {
    baseURL,
    emailAndPassword: { enabled: true },
    plugins: [
      jwt(),
      mcp({
        loginPage: "/sign-in",
        consentPage: "/consent",
        resource,
        scopes: [...agentScopes, "offline_access"],
      }),
      cimd({
        fetchClientMetadataResource: rejectUnconfiguredCimdFetch,
        metadataProfile: "mcp-2026-07-28" as const,
      }),
    ],
  };
}
