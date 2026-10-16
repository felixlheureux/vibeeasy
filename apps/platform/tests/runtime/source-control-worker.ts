import { WorkerEntrypoint } from "cloudflare:workers";
import type { Env } from "../../src/env.js";
import { projectOperations } from "../../src/ide/project-operation.js";
import { withWorkspaceMutation } from "../../src/ide/workspace-admission-client.js";
import {
  executionEnvironment,
  LOCAL_D1_PERSIST_PATH,
} from "../../src/sandbox/native-io.js";
import { getProjectSandbox } from "../../src/sandbox/runtime.js";

// Disposable private fixture only: the immutable allowlist is populated from
// this test run's creation receipt. No HTTP mutation or production export.
type Bindings = Pick<Env, "PROJECT_SANDBOX"> & {
  OWNED_PROJECT: string;
  RUN_ID: string;
};
export class SourceControl extends WorkerEntrypoint<Bindings> {
  async writeB(mode: "reply_lost" | "request_lost") {
    if (!["reply_lost", "request_lost"].includes(mode))
      throw Error("Invalid fixture fault");
    const id = this.env.OWNED_PROJECT;
    let owner: { token: string; epoch: number } | undefined;
    let actions = 0;
    let releases = 0;
    let appHash: string | null = null;
    const bindings = this.env;
    const namespace = {
      getByName: (name: string) => {
        if (name !== id) throw Error("Unowned fixture Project");
        return new Proxy(bindings.PROJECT_SANDBOX.getByName(id), {
          get(target, property) {
            if (property === "releaseWorkspaceMutation")
              return async (token: string, epoch: number) => {
                owner = { token, epoch };
                releases++;
                if (mode === "request_lost")
                  throw Error("fixture completion request lost");
                const accepted = await target.releaseWorkspaceMutation(
                  token,
                  epoch,
                );
                if (!accepted)
                  throw Error("fixture release unexpectedly refused");
                throw Error("fixture committed completion reply lost");
              };
            return (...args: unknown[]) =>
              Reflect.get(target, property)(...args);
          },
        });
      },
    } as never;
    let outcome: string = "completed";
    try {
      await withWorkspaceMutation(namespace, id, async (control) => {
        actions++;
        const operation = projectOperations.getStore();
        if (!operation) throw Error("Missing fixture admission");
        // Production adapter owns receiver admission and source continuity.
        const sandbox = getProjectSandbox(bindings as never, id);
        await sandbox.holdWork(operation.token, Date.now() + 120_000);
        try {
          await control.advance();
          const source = `export function App() { return <main><h1>B visual customizer ${bindings.RUN_ID}</h1><svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" /></svg></main>; }\n`;
          await sandbox.writeSource(
            "/workspace/project/src/client/App.tsx",
            new TextEncoder().encode(source),
            Date.now() + 10_000,
          );
          await sandbox.writeSource(
            "/workspace/project/source-added.txt",
            new TextEncoder().encode(`B added ${bindings.RUN_ID}`),
            Date.now() + 10_000,
          );
          await sandbox.removeFile(
            "/workspace/project/source-deleted.txt",
            Date.now() + 10_000,
          );
          if (mode === "request_lost") {
            const result = await sandbox.runCommand({
              argv: [
                "pnpm",
                "exec",
                "wrangler",
                "d1",
                "execute",
                "DB",
                "--local",
                `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
                `--command=UPDATE notes SET text='B sentinel ${bindings.RUN_ID}'`,
              ],
              cwd: "/workspace/project",
              env: executionEnvironment(),
              deadlineMs: Date.now() + 60_000,
              maxOutputBytes: 4096,
            });
            if (
              result.kind !== "result" ||
              result.exit_code !== 0 ||
              result.execution_outcome !== "completed"
            )
              throw Error("Uncertain fixture D1 update; inspect first");
          }
          const bytes = await sandbox.readSource(
            "/workspace/project/src/client/App.tsx",
            4096,
            Date.now() + 10_000,
          );
          if (!bytes) throw Error("Missing B bytes");
          appHash = Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
            (b) => b.toString(16).padStart(2, "0"),
          ).join("");
        } finally {
          await sandbox.releaseWork(operation.token);
        }
      });
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      if (code !== "workspace.outcome_unknown")
        throw Error("Unexpected fixture completion outcome");
      outcome = code;
    }
    if (!owner) throw Error("Missing completion owner");
    return { outcome, actions, releases, appHash, owner };
  }
  async inspect() {
    const compute = this.env.PROJECT_SANDBOX.getByName(this.env.OWNED_PROJECT);
    return {
      compute: await compute.inspectCompute(),
      generation: await compute.inspectGeneration(Date.now() + 10_000),
      destruction: await compute.inspectDestruction(),
    };
  }
  async reconcile(owner: { token: string; epoch: number }) {
    return this.env.PROJECT_SANDBOX.getByName(
      this.env.OWNED_PROJECT,
    ).releaseWorkspaceMutation(owner.token, owner.epoch);
  }
  async stale(owner: { token: string; epoch: number }) {
    const id = this.env.OWNED_PROJECT;
    return {
      released: await this.env.PROJECT_SANDBOX.getByName(
        id,
      ).releaseWorkspaceMutation(owner.token, owner.epoch),
      write: await this.env.PROJECT_SANDBOX.getByName(id).perform(
        owner.token,
        "writeSource",
        [
          "/workspace/project/src/client/App.tsx",
          new TextEncoder().encode("stale A"),
          Date.now() + 10_000,
        ],
      ),
    };
  }
}
export default {
  fetch() {
    return new Response(null, { status: 404 });
  },
};
