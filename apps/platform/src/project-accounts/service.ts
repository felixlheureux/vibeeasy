import {
  ProjectAccountCreateSchema,
  type ProjectAccountOperation,
  ProjectAccountResetSchema,
  type ProjectAccountStatus,
  type ProjectAccountTarget,
  type ProjectInternalId,
} from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { WorkspaceCoordinator } from "../ide/service.js";
import type { Principal } from "../principal.js";
import type { AccountOperation, AppAccountReply } from "./protocol.js";

export interface AccountProject {
  id: ProjectInternalId;
  accountsEnabled: boolean;
  databaseEnabled: boolean;
}
export interface AccountTarget {
  identity: string;
  invoke(
    operation: AccountOperation,
    body: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<AppAccountReply>;
}
export type AccountSelection =
  | { target: AccountTarget }
  | { reason: NonNullable<ProjectAccountStatus["reason"]> };
export interface AccountTargets {
  authorize(principal: Principal, publicId: string): Promise<AccountProject>;
  select(
    project: AccountProject,
    target: ProjectAccountTarget,
    signal: AbortSignal,
  ): Promise<AccountSelection>;
}

/** App D1 owns accounts; this service retains no credentials, users or retry intent. */
export class ProjectAccountsService {
  constructor(
    private readonly targets: AccountTargets,
    private readonly coordinator: WorkspaceCoordinator,
    private readonly requestSignal: AbortSignal = new AbortController().signal,
    private readonly reportFailure?: (
      phase: "selection" | "invocation",
      error: unknown,
      projectId: string,
    ) => void,
  ) {}

  private unavailable(
    target: ProjectAccountTarget,
    project: AccountProject,
    reason: NonNullable<ProjectAccountStatus["reason"]>,
  ): ProjectAccountStatus {
    return {
      target,
      capability: project.accountsEnabled,
      state: reason === "outcome_unknown" ? "unknown" : "unavailable",
      reason,
    };
  }
  private status(
    target: ProjectAccountTarget,
    reply: AppAccountReply,
  ): ProjectAccountStatus {
    if (reply.state === "reset" || reply.state === "conflict")
      return {
        target,
        capability: true,
        state: "unknown",
        reason: "outcome_unknown",
      };
    return {
      target,
      capability: true,
      state: reply.state,
      ...(reply.state === "created" ? { email: reply.user.email } : {}),
      ...(reply.recovery ? { recovery: reply.recovery } : {}),
    };
  }

  private async run(
    principal: Principal,
    publicId: string,
    target: ProjectAccountTarget,
    operation: AccountOperation,
    body: Record<string, unknown>,
  ): Promise<ProjectAccountOperation> {
    const actor = { userId: principal.userId };
    const before = await this.targets.authorize(actor, publicId);
    if (!before.accountsEnabled || !before.databaseEnabled) {
      return {
        state: "unavailable",
        status: this.unavailable(
          target,
          before,
          before.accountsEnabled ? "database_absent" : "accounts_disabled",
        ),
      };
    }
    // Close pre-admission DB scopes, then independently reauthorize after queueing.
    const run = async (
      signal: AbortSignal,
    ): Promise<ProjectAccountOperation> => {
      const current = await this.targets.authorize(actor, publicId);
      if (current.id !== before.id)
        throw new VibeEasyError("project.not_found");
      if (!current.accountsEnabled || !current.databaseEnabled)
        return {
          state: "unavailable",
          status: this.unavailable(
            target,
            current,
            current.accountsEnabled ? "database_absent" : "accounts_disabled",
          ),
        };
      let selected: AccountSelection;
      try {
        selected = await this.targets.select(current, target, signal);
      } catch (error) {
        this.reportFailure?.("selection", error, publicId);
        return {
          state: "unknown",
          status: this.unavailable(target, current, "outcome_unknown"),
        };
      }
      if (!("target" in selected))
        return {
          state: "unavailable",
          status: this.unavailable(target, current, selected.reason),
        };
      const exact = selected.target;
      const invoke = async (
        action: AccountOperation,
        input: Record<string, unknown>,
      ) => {
        // Never switch a response-loss inspection to a replacement process/candidate.
        const authorized = await this.targets.authorize(actor, publicId);
        if (!authorized.accountsEnabled || !authorized.databaseEnabled)
          throw new Error("Account capability changed");
        const fresh = await this.targets.select(authorized, target, signal);
        if (!("target" in fresh) || fresh.target.identity !== exact.identity)
          throw new Error("Account target changed");
        signal.throwIfAborted();
        return exact.invoke(action, input, signal);
      };
      let reply: AppAccountReply;
      try {
        reply = await invoke(operation, body);
      } catch (error) {
        this.reportFailure?.("invocation", error, publicId);
        // Status contains identity only. Even matching email or a ready reset
        // version cannot attest to this request's exact password. Never resend it.
        let observed = this.unavailable(target, current, "outcome_unknown");
        if (operation !== "status" && !signal.aborted) {
          try {
            observed = this.status(target, await invoke("status", {}));
          } catch {}
        }
        return { state: "unknown", status: observed };
      }
      if (operation === "status")
        return { state: "unknown", status: this.status(target, reply) };
      if (
        operation === "reset" &&
        reply.state === "reset" &&
        reply.version === Number(body.expected_version) + 1
      ) {
        // Reset acknowledgement is exact credential verification at the App.
        return {
          state: "reset",
          status: {
            target,
            capability: true,
            state: "created",
            recovery: { state: "ready", version: reply.version },
          },
        };
      }
      if (
        operation === "create" &&
        reply.state === "created" &&
        reply.user.email === body.email
      )
        return { state: "created", status: this.status(target, reply) };
      const state =
        reply.state === "conflict" || reply.state === "unavailable"
          ? reply.state
          : "unknown";
      return { state, status: this.status(target, reply) };
    };
    // Passive status never acquires a mutation lease or invokes recovery.
    return operation === "status"
      ? run(this.requestSignal)
      : this.coordinator.withProjectLease(before.id, (lease) =>
          run(AbortSignal.any([lease.signal, this.requestSignal])),
        );
  }
  async inspect(
    principal: Principal,
    publicId: string,
    target: ProjectAccountTarget,
  ): Promise<ProjectAccountStatus> {
    return (await this.run(principal, publicId, target, "status", {})).status;
  }
  async create(
    principal: Principal,
    publicId: string,
    target: ProjectAccountTarget,
    input: unknown,
  ) {
    const parsed = ProjectAccountCreateSchema.safeParse(input);
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    return this.run(principal, publicId, target, "create", parsed.data);
  }
  async reset(
    principal: Principal,
    publicId: string,
    target: ProjectAccountTarget,
    input: unknown,
  ) {
    const parsed = ProjectAccountResetSchema.safeParse(input);
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    return this.run(principal, publicId, target, "reset", parsed.data);
  }
}
