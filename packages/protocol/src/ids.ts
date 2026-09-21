const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";

export const prefix = {
  user: "usr_",
  workspace: "wsp_",
  app: "app_",
  deployment: "dep_",
  request: "req_",
} as const;

export type ResourceType = keyof typeof prefix;

export function newUuidV7(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const millis = BigInt(Date.now());
  for (let index = 5; index >= 0; index--) {
    bytes[index] = Number((millis >> BigInt((5 - index) * 8)) & 0xffn);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function encodeId(uuid: string): string {
  const hex = uuid.replaceAll("-", "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) throw new Error("Invalid UUID");
  let value = BigInt(`0x${hex}`);
  const chars = Array<string>(26);
  for (let index = 25; index >= 0; index--) {
    chars[index] = alphabet.charAt(Number(value & 31n));
    value >>= 5n;
  }
  return chars.join("");
}

export function decodeId(value: string): string {
  if (value.length !== 26) throw new Error("Invalid encoded ID length");
  let bits = 0n;
  for (const character of value.toLowerCase()) {
    const normalized =
      character === "o"
        ? "0"
        : character === "i" || character === "l"
          ? "1"
          : character;
    const digit = alphabet.indexOf(normalized);
    if (digit < 0) throw new Error("Invalid encoded ID character");
    bits = (bits << 5n) | BigInt(digit);
  }
  if (bits >= 1n << 128n) throw new Error("Encoded ID overflow");
  const hex = bits.toString(16).padStart(32, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function newId(type: ResourceType): string {
  return `${prefix[type]}${encodeId(newUuidV7())}`;
}

export function parseId(type: ResourceType, value: string): string {
  if (!value.startsWith(prefix[type]))
    throw new Error("Invalid resource ID prefix");
  const uuid = decodeId(value.slice(prefix[type].length));
  if (uuid.charAt(14) !== "7" || !/[89ab]/.test(uuid.charAt(19)))
    throw new Error("Resource ID is not UUIDv7");
  if (`${prefix[type]}${encodeId(uuid)}` !== value)
    throw new Error("Resource ID must use canonical encoding");
  return uuid;
}
