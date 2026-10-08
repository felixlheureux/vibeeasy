// Read-only immutable-candidate reconciliation. Deployment owns retirement after
// Task 350 inventories and settles all old candidates; never used by upload or dispatch.
import { createPrivateKey, createPublicKey } from "node:crypto";
import { validateAppAuthRootSecret } from "@vibeeasy/config";
import {
  formatProjectId,
  type ProjectInternalId,
  parseProjectId,
} from "@vibeeasy/contracts";

interface LegacyLiveAddress {
  projectId: ProjectInternalId;
  target: "live";
  origin: string;
}

// Independent HKDF domain: App session secrets never grant signing authority.
async function legacyPublicKey(root: string, address: LegacyLiveAddress) {
  if (parseProjectId(formatProjectId(address.projectId)) !== address.projectId)
    throw new Error("Invalid Project identity");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(validateAppAuthRootSecret(root)),
    "HKDF",
    false,
    ["deriveBits"],
  );
  const seed = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new TextEncoder().encode("vibeeasy-internal-accounts-signing-v1"),
      info: new TextEncoder().encode(`${address.target}\0${address.projectId}`),
    },
    key,
    256,
  );
  // RFC 8410 Ed25519 PrivateKeyInfo wraps the 32-byte seed. node:crypto derives
  // only the public verifier. No signing capability or request envelope is created.
  const der = Buffer.concat([
    Buffer.from("302e020100300506032b657004220420", "hex"),
    Buffer.from(seed),
  ]);
  const publicKey = createPublicKey(
    createPrivateKey({ key: der, format: "der", type: "pkcs8" }),
  ).export({ format: "jwk" }).x;
  if (!publicKey) throw new Error("Missing public verifier");
  return publicKey;
}
export async function legacyLiveAccountVerifier(
  root: string,
  address: LegacyLiveAddress,
): Promise<string> {
  const publicKey = await legacyPublicKey(root, address);
  return JSON.stringify({
    version: 1,
    project_id: formatProjectId(address.projectId),
    target: address.target,
    origin: address.origin,
    public_key: publicKey,
  });
}
