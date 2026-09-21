import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import { jwt } from "better-auth/plugins";

export const agentScopes = [
  "apps:read",
  "apps:write",
  "workspace:read",
  "workspace:write",
  "workspace:exec",
  "deployments:write",
] as const;

// This currently rejects unknown CIMD clients. Replace it only with a transport
// that resolves once, rejects special-use IPs, pins the selected address, and
// preserves TLS verification of the original hostname. Global fetch is unsafe.
export const rejectUnconfiguredCimdFetch = async (): Promise<Response> => {
  throw new Error("CIMD metadata transport is not configured");
};

export function authOptions(baseURL: string) {
  const resource = new URL("/mcp", baseURL).toString();
  return {
    baseURL,
    emailAndPassword: { enabled: true },
    plugins: [
      jwt(),
      mcp({
        loginPage: "/sign-in",
        consentPage: "/consent",
        resource,
        scopes: [...agentScopes],
      }),
      cimd({
        fetchClientMetadataResource: rejectUnconfiguredCimdFetch,
        metadataProfile: "mcp-2026-07-28" as const,
      }),
    ],
  };
}
