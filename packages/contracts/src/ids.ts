const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";

declare const brandSymbol: unique symbol;
export type Brand<T, B> = T & { readonly [brandSymbol]: B };

// Public branded IDs
export type ProjectId = Brand<string, "ProjectId">;
export type WorkspaceId = Brand<string, "WorkspaceId">;
export type DeploymentId = Brand<string, "DeploymentId">;
export type UserId = Brand<string, "UserId">;
export type RequestId = Brand<string, "RequestId">;
export type ExecutionId = Brand<string, "ExecutionId">;

// Internal branded UUIDs
export type ProjectInternalId = Brand<string, "ProjectInternalId">;
export type WorkspaceInternalId = Brand<string, "WorkspaceInternalId">;
export type DeploymentInternalId = Brand<string, "DeploymentInternalId">;
export type UserInternalId = Brand<string, "UserInternalId">;

export const prefix = {
  user: "usr_",
  workspace: "wsp_",
  project: "prj_",
  deployment: "dep_",
  request: "req_",
  execution: "exe_",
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

export function parseProjectId(value: string): ProjectInternalId {
  return parseId("project", value) as ProjectInternalId;
}

export function parseWorkspaceId(value: string): WorkspaceInternalId {
  return parseId("workspace", value) as WorkspaceInternalId;
}

export function parseDeploymentId(value: string): DeploymentInternalId {
  return parseId("deployment", value) as DeploymentInternalId;
}

export function parseExecutionId(
  value: string,
  expectedProjectId?: string,
): string {
  const match = /^exe_([0-9a-z]{26})_([0-9a-z]{26})$/.exec(value);
  if (!match) throw new Error("Invalid execution ID prefix");
  const projectId = decodeId(match[1] ?? "");
  const uuid = decodeId(match[2] ?? "");
  if (expectedProjectId && projectId !== expectedProjectId)
    throw new Error("Execution belongs to another Project");
  if (formatExecutionId(uuid, projectId) !== value)
    throw new Error("Execution ID must use canonical encoding");
  return uuid;
}

export function formatExecutionId(
  uuid: string,
  projectId: string,
): ExecutionId {
  return `exe_${encodeId(projectId)}_${encodeId(uuid)}` as ExecutionId;
}

export function parseUserId(value: string): UserInternalId {
  return parseId("user", value) as UserInternalId;
}

export function formatProjectId(uuid: string): ProjectId {
  return `prj_${encodeId(uuid)}` as ProjectId;
}

export function formatWorkspaceId(uuid: string): WorkspaceId {
  return `wsp_${encodeId(uuid)}` as WorkspaceId;
}

export function formatDeploymentId(uuid: string): DeploymentId {
  return `dep_${encodeId(uuid)}` as DeploymentId;
}

export function formatUserId(uuid: string): UserId {
  return `usr_${encodeId(uuid)}` as UserId;
}

export function asProjectId(value: string): ProjectId {
  parseId("project", value);
  return value as ProjectId;
}

export function asWorkspaceId(value: string): WorkspaceId {
  parseId("workspace", value);
  return value as WorkspaceId;
}

export function asDeploymentId(value: string): DeploymentId {
  parseId("deployment", value);
  return value as DeploymentId;
}
