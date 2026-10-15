import {
  ControlPanelAccountSchema,
  type ControlPanelChangePasswordInput,
  ControlPanelChangePasswordSchema,
  ControlPanelRevokeOtherSessionsSchema,
} from "@vibeeasy/contracts";
import {
  ApiFailure,
  getJson,
  MutationOutcomeUnknown,
  postNoContent,
} from "@/lib/api/client";

export function readAccount(signal: AbortSignal) {
  return getJson("/api/account", ControlPanelAccountSchema, signal);
}

async function securityMutation(submit: () => Promise<void>) {
  try {
    await submit();
  } catch (error) {
    if (error instanceof ApiFailure && error.problem.status >= 500)
      throw new MutationOutcomeUnknown(error);
    throw error;
  }
}

export function changePassword(
  input: ControlPanelChangePasswordInput,
  signal: AbortSignal,
) {
  return securityMutation(() =>
    postNoContent(
      "/api/account/change-password",
      input,
      ControlPanelChangePasswordSchema,
      signal,
    ),
  );
}

export function revokeOtherSessions(signal: AbortSignal) {
  return securityMutation(() =>
    postNoContent(
      "/api/account/revoke-other-sessions",
      {},
      ControlPanelRevokeOtherSessionsSchema,
      signal,
    ),
  );
}
