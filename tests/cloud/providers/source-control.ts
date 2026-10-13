import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import type { CloudflareFixture } from "./cloudflare.js";
import type { ProductionReleaseFixture } from "./production-release.js";

/** Uses the existing provider request/ownership/loopback operator fixture. */
export class SourceControlFixture {
  private directory?: string;
  private workerName?: string;
  private workerTag: string | undefined;
  private attempted = false;
  constructor(
    private readonly release: ProductionReleaseFixture,
    private readonly platformServiceName: string,
  ) {}

  async create(
    projectId: string,
    runId: string,
    cloudflare: CloudflareFixture,
  ) {
    // Refuse selectors absent from the existing exact-Project ownership ledger.
    await this.release.route(projectId);
    this.directory = await mkdtemp(
      join(tmpdir(), "vibeeasy-source-acceptance-"),
    );
    this.workerName = `${runId}-source-control`;
    const record = () =>
      writeFile(
        join(this.directory as string, "ownership.json"),
        JSON.stringify({
          projectId,
          runId,
          workerName: this.workerName,
          workerTag: this.workerTag,
          attempted: this.attempted,
        }),
        { mode: 0o600 },
      );
    await record();
    if (
      await this.release.request(`/workers/scripts/${this.workerName}/settings`)
    )
      throw Error("FIXTURE: source control identity already exists");
    const envelope = (await this.release.request(
      `/workers/scripts/${this.platformServiceName}/settings`,
    )) as {
      settings?: { bindings?: { name: string; namespace_id?: string }[] };
      bindings?: { name: string; namespace_id?: string }[];
    };
    const settings = envelope.settings ?? envelope;
    const bindings = ["PROJECT_COORDINATOR", "PROJECT_SANDBOX"].map((name) => {
      const namespace_id = settings.bindings?.find(
        (b) => b.name === name,
      )?.namespace_id;
      if (!namespace_id)
        throw Error("PREFLIGHT: source control binding unavailable");
      return { type: "durable_object_namespace", name, namespace_id };
    });
    const bundle = await build({
      entryPoints: ["apps/platform/tests/runtime/source-control-worker.ts"],
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      external: ["cloudflare:*", "node:*"],
      target: "es2022",
    });
    const code = bundle.outputFiles[0]?.text;
    if (!code) throw Error("FIXTURE: source control bundle missing");
    const form = new FormData();
    form.set(
      "metadata",
      new Blob(
        [
          JSON.stringify({
            main_module: "index.js",
            compatibility_date: "2026-09-21",
            compatibility_flags: ["nodejs_compat"],
            tags: [`e2e-run:${runId}`],
            bindings: [
              ...bindings,
              { type: "plain_text", name: "OWNED_PROJECT", text: projectId },
              { type: "plain_text", name: "RUN_ID", text: runId },
            ],
          }),
        ],
        { type: "application/json" },
      ),
    );
    form.set(
      "index.js",
      new Blob([code], { type: "application/javascript+module" }),
      "index.js",
    );
    this.attempted = true;
    await record();
    const uploaded = (await this.release.request(
      `/workers/scripts/${this.workerName}`,
      "PUT",
      form,
    )) as { tag?: string };
    this.workerTag = uploaded.tag;
    await record();
    if (!this.workerTag)
      throw Error("FIXTURE: source control upload outcome unknown");
    await this.release.request(
      `/workers/scripts/${this.workerName}/subdomain`,
      "POST",
      JSON.stringify({ enabled: false, previews_enabled: false }),
    );
    cloudflare.sourceControlWorker(this.workerName);
  }
  async close() {
    if (this.attempted && !this.workerTag)
      throw Error(
        `CLEANUP: source control upload unknown; receipt retained at ${this.directory}`,
      );
    if (this.workerName && this.attempted) {
      const envelope = (await this.release.request(
        `/workers/scripts/${this.workerName}/settings`,
      )) as { settings?: { tags?: string[] }; tags?: string[] } | null;
      const settings = envelope?.settings ?? envelope;
      if (settings) {
        const runId = this.workerName.replace(/-source-control$/, "");
        if (!settings.tags?.includes(`e2e-run:${runId}`))
          throw Error("CLEANUP: source control ownership mismatch");
        await this.release.request(
          `/workers/scripts/${this.workerName}`,
          "DELETE",
        );
        if (
          await this.release.request(
            `/workers/scripts/${this.workerName}/settings`,
          )
        )
          throw Error("CLEANUP: source control still exists");
      }
    }
    if (this.directory)
      await rm(this.directory, { recursive: true, force: true });
  }
}
