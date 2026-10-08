import {
  buildPreviewHost,
  formatProjectId,
  type PreviewHostPrefix,
} from "@vibeeasy/contracts";
import type { CandidateDispatcher } from "../deployments/cloudflare-health.js";
import { publicationBytes } from "../deployments/publication.js";
import { deriveGeneratedAppAuthSecret } from "../projects/generated-app-auth-secret.js";
import { waitForNative } from "../sandbox/native-exec.js";
import type { ProjectSandboxStub } from "../sandbox/runtime.js";
import {
  ACCOUNT_WIRE_BYTES,
  AppAccountReplySchema,
  accountRequest,
  accountVerifier,
  workingAccountRuntimeIdentity,
} from "./protocol.js";
import type { AccountProject, AccountSelection } from "./service.js";
import type { AccountRuntime } from "./targets.js";

/** Bounded, credential-free response projection. Never copies headers or raw errors. */
async function reply(pending: Promise<Response>, signal: AbortSignal) {
  let abandoned = false;
  const abort = () => {
    abandoned = true;
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    const response = await waitForNative(
      pending.then((value) => {
        if (abandoned) void value.body?.cancel().catch(() => {});
        return value;
      }),
      signal,
    );
    try {
      if (response.status !== 200)
        throw new Error(`accounts_response_http_${response.status}`);
      if (
        response.headers.get("content-type")?.split(";", 1)[0]?.trim() !==
        "application/json"
      )
        throw new Error("accounts_response_content_type");
      const bytes = await publicationBytes(
        response.body,
        ACCOUNT_WIRE_BYTES,
        signal,
      );
      let parsed: unknown;
      try {
        parsed = JSON.parse(
          new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(
            bytes,
          ),
        );
      } catch {
        throw new Error("accounts_response_decode");
      }
      const result = AppAccountReplySchema.safeParse(parsed);
      if (!result.success) throw new Error("accounts_response_schema");
      return result.data;
    } finally {
      void response.body?.cancel().catch(() => {});
    }
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
export class CloudflareAccountRuntime implements AccountRuntime {
  constructor(
    private readonly root: string,
    private readonly sandbox: (
      projectId: string,
    ) => Pick<
      ProjectSandboxStub,
      "inspectRole" | "fetchAccounts" | "fetchAccountStatus"
    >,
    private readonly dispatcher: CandidateDispatcher,
    private readonly preview: { baseHost: string; prefix?: PreviewHostPrefix },
    private readonly timeoutMs: number,
  ) {}
  async working(
    project: AccountProject,
    signal: AbortSignal,
  ): Promise<AccountSelection> {
    const stub = this.sandbox(project.id);
    const deadlineMs = Date.now() + this.timeoutMs;
    const role = await waitForNative(
      stub.inspectRole("dev", deadlineMs),
      AbortSignal.any([signal, AbortSignal.timeout(this.timeoutMs)]),
    );
    if (role?.state !== "running") return { reason: "not_ready" };
    const origin = `https://${buildPreviewHost(formatProjectId(project.id), this.preview.baseHost, this.preview.prefix)}`;
    const verifier = await accountVerifier(this.root, {
      projectId: project.id,
      target: "working",
      origin,
    });
    const secret = await deriveGeneratedAppAuthSecret(
      this.root,
      project.id,
      "working",
    );
    if (
      role.runtimeIdentity !==
      (await workingAccountRuntimeIdentity(secret, origin, verifier))
    )
      return { reason: "target_mismatch" };
    return {
      target: {
        identity: `working/${project.id}/${role.generation}/${role.id}/${role.runtimeIdentity ?? ""}`,
        invoke: async (operation, body, leaseSignal) => {
          const deadline = Date.now() + this.timeoutMs;
          const bounded = AbortSignal.any([
            leaseSignal,
            AbortSignal.timeout(this.timeoutMs),
          ]);
          const request = await accountRequest(
            this.root,
            { projectId: project.id, target: "working", origin },
            operation,
            body,
          );
          bounded.throwIfAborted();
          return reply(
            operation === "status"
              ? stub.fetchAccountStatus(
                  request,
                  role.id,
                  role.generation,
                  deadline,
                )
              : stub.fetchAccounts(request, role.id, role.generation, deadline),
            bounded,
          );
        },
      },
    };
  }
  live(
    project: AccountProject,
    candidate: string,
    origin: string,
  ): AccountSelection {
    return {
      target: {
        identity: `live/${project.id}/${candidate}`,
        invoke: async (operation, body, signal) => {
          const bounded = AbortSignal.any([
            signal,
            AbortSignal.timeout(this.timeoutMs),
          ]);
          const request = await accountRequest(
            this.root,
            { projectId: project.id, target: "live", origin },
            operation,
            body,
          );
          bounded.throwIfAborted();
          return reply(
            this.dispatcher
              .get(candidate)
              .fetch(new Request(request, { signal: bounded })),
            bounded,
          );
        },
      },
    };
  }
}
