import { DurableObject } from "cloudflare:workers";
import {
  artifactFingerprint,
  artifactKey,
  type BuildProvenance,
  digest,
} from "../../../src/deployments/build-artifact.js";
import { migrationBundle } from "../../../src/deployments/migration-bundle.js";

export { DeploymentWorkflow } from "../../../src/deployments/workflow.js";

interface BoundaryEnv {
  EFFECTS: Fetcher;
  DEPLOYMENT_ARTIFACTS: R2Bucket;
}
/** Only the deployment-owned compute/provider ports are substituted. */
export class BuildRunner extends DurableObject<BoundaryEnv> {
  async build(identity: BuildProvenance) {
    const response = await this.env.EFFECTS.fetch(
      "https://effects.invalid/build",
    );
    const bundle = migrationBundle(await response.json());
    const bytes = new TextEncoder().encode(
      JSON.stringify({
        version: 1,
        compatibilityDate: "2026-10-01",
        compatibilityFlags: [],
        modules: [
          {
            path: "index.js",
            bytes: Buffer.from(
              'export default {fetch(){return new Response("fixture")}}',
            ).toString("base64"),
          },
        ],
        assets: [
          {
            path: "index.html",
            bytes: Buffer.from("<html>fixture</html>").toString("base64"),
          },
        ],
      }),
    );
    await this.env.DEPLOYMENT_ARTIFACTS.put(
      artifactKey(identity.deploymentId),
      bytes,
    );
    const value = {
      version: 1 as const,
      ...identity,
      payloadSha256: digest(bytes),
      sizeBytes: bytes.length,
      migrationManifest: bundle.manifest,
      migrationManifestSha256: bundle.sha256,
    };
    return {
      ...value,
      objectKey: artifactKey(identity.deploymentId),
      fingerprint: artifactFingerprint(value),
    };
  }
}

export class MigrationRunner extends DurableObject<BoundaryEnv> {
  async read() {
    const response = await this.env.EFFECTS.fetch(
      "https://effects.invalid/read",
    );
    return response.json();
  }
  async inspect(providerId: string) {
    const response = await this.env.EFFECTS.fetch(
      `https://effects.invalid/ledger/${providerId}`,
    );
    if (!response.ok) throw new Error("controlled_ledger_unknown");
    return response.json();
  }
  async apply(providerId: string, files: unknown) {
    const bundle = migrationBundle(files);
    // The production receipt protocol itself is tested in the native workerd lane.
    const admission = await this.admission(providerId, bundle.sha256);
    if (admission === "admitted") return "already_admitted";
    const gate = await this.env.EFFECTS.fetch(
      "https://effects.invalid/before-admission",
    );
    if (!gate.ok) throw new Error("controlled_pre_admission_failure");
    await this.ctx.storage.put("apply-started", {
      providerId,
      manifestSha256: bundle.sha256,
    });
    await this.ctx.storage.sync();
    const response = await this.env.EFFECTS.fetch(
      `https://effects.invalid/apply/${providerId}`,
    );
    if (!response.ok) throw new Error("controlled_apply_unknown");
    return "applied";
  }
  async admission(providerId: string, manifestSha256: string) {
    const receipt = await this.ctx.storage.get<{
      providerId: string;
      manifestSha256: string;
    }>("apply-started");
    if (!receipt) return "not_admitted";
    if (
      receipt.providerId !== providerId ||
      receipt.manifestSha256 !== manifestSha256
    )
      throw new Error("controlled_receipt_conflict");
    return "admitted";
  }
}
export default { fetch: () => new Response("Not Found", { status: 404 }) };
