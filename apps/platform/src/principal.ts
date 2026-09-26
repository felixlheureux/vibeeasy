import type { UserInternalId } from "@vibeeasy/contracts";

/** Neutral platform principal representing an authenticated caller identity. */
export interface Principal {
  readonly userId: string | UserInternalId;
}
