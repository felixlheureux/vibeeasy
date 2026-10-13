/** Bind a rendered consent to its exact human session, without exposing identity IDs. */
async function accountKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function accountMessage(handle: string, userId: string, sessionId: string) {
  return new TextEncoder().encode(
    JSON.stringify([
      "vibeeasy:oauth-consent-account:v1",
      handle,
      userId,
      sessionId,
    ]),
  );
}

export async function consentAccountBinding(
  secret: string,
  handle: string,
  userId: string,
  sessionId: string,
): Promise<string> {
  const signature = await crypto.subtle.sign(
    "HMAC",
    await accountKey(secret),
    accountMessage(handle, userId, sessionId),
  );
  return Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function verifyConsentAccount(
  secret: string,
  binding: string,
  handle: string,
  userId: string,
  sessionId: string,
): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(binding)) return false;
  return crypto.subtle.verify(
    "HMAC",
    await accountKey(secret),
    Uint8Array.from(binding.match(/../g) ?? [], (byte) =>
      Number.parseInt(byte, 16),
    ),
    accountMessage(handle, userId, sessionId),
  );
}
