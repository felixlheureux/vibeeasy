import {
  ControlPanelIdentitySchema,
  type ControlPanelSignInInput,
  ControlPanelSignInSchema,
  type ControlPanelSignUpInput,
  ControlPanelSignUpSchema,
  SessionSignOutSchema,
} from "@vibeeasy/contracts";
import {
  ApiFailure,
  getJson,
  HttpFailure,
  MutationOutcomeUnknown,
  postNoContent,
} from "@/lib/api/client";

export class SessionRequired extends Error {
  constructor(cause?: unknown) {
    super("Sign in is required", { cause });
  }
}

export async function readIdentity(signal?: AbortSignal) {
  try {
    const identity = await getJson(
      "/api/identity",
      ControlPanelIdentitySchema,
      signal,
    );
    if (!identity.authenticated) throw new SessionRequired();
    return identity;
  } catch (error) {
    if (
      (error instanceof HttpFailure && error.status === 401) ||
      (error instanceof ApiFailure && error.problem.code === "auth.required")
    )
      throw new SessionRequired(error);
    throw error;
  }
}

export async function signIn(input: ControlPanelSignInInput) {
  await sessionMutation(() =>
    postNoContent("/api/sign-in", input, ControlPanelSignInSchema),
  );
}

export async function signUp(input: ControlPanelSignUpInput) {
  await sessionMutation(() =>
    postNoContent("/api/sign-up", input, ControlPanelSignUpSchema),
  );
}

export async function signOut() {
  await sessionMutation(() =>
    postNoContent("/api/sign-out", {}, SessionSignOutSchema),
  );
}

async function sessionMutation(submit: () => Promise<void>) {
  try {
    await submit();
  } catch (error) {
    if (error instanceof ApiFailure && error.problem.status >= 500)
      throw new MutationOutcomeUnknown(error);
    throw error;
  }
}
