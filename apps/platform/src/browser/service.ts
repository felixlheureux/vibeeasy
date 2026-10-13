import type { QuotaPolicy } from "@vibeeasy/config";
import {
  type BrowserAction,
  BrowserActionSchema,
  BrowserInspectInputSchema,
  BrowserInspectResultSchema,
  BrowserInteractResultSchema,
  type BrowserScreenshotInput,
  BrowserScreenshotInputSchema,
  buildPreviewHost,
  type PreviewHostPrefix,
} from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { HeadlessIdeService } from "../ide/service.js";
import type { Principal } from "../principal.js";
import type { ProjectsService } from "../projects/service.js";
import type { BrowserSessionCoordinator } from "./coordinator-client.js";
import type { BrowserObservation } from "./observer.js";
import type { BrowserQuota } from "./quota.js";
import type { BrowserRuntime } from "./runtime.js";

/** One logical browser session per authorized Project. */
export class BrowserService {
  constructor(
    private readonly projects: Pick<
      ProjectsService,
      "getAuthorizedActiveProject"
    >,
    private readonly ide: HeadlessIdeService,
    private readonly runtime: BrowserRuntime,
    private readonly coordinator: BrowserSessionCoordinator,
    private readonly previewBaseHost: string,
    private readonly observationPolicy: QuotaPolicy["observation"],
    private readonly quota: BrowserQuota,
    private readonly browserPolicy: QuotaPolicy["browser"],
    private readonly previewHostPrefix: PreviewHostPrefix = "project-",
  ) {}

  private async projectIdentity(principal: Principal, publicId: string) {
    const project = await this.projects.getAuthorizedActiveProject(
      principal,
      publicId,
    );
    return { id: project.id, publicId: project.publicId };
  }

  private async reauthorize(
    principal: Principal,
    publicId: string,
    expectedId: string,
  ) {
    const current = await this.projects.getAuthorizedActiveProject(
      principal,
      publicId,
    );
    if (current.id !== expectedId) throw new VibeEasyError("project.not_found");
  }

  private async claim(
    userId: string,
    projectId: string,
    generation: string,
  ): Promise<void> {
    if (
      await this.quota.claim(
        userId,
        projectId,
        generation,
        this.browserPolicy.maxActiveSessionsPerUser,
      )
    )
      return;
    // Only a full ledger triggers provider liveness checks. A generation guard
    // prevents a stale observation from releasing a replacement session.
    for (const entry of await this.quota.entries(userId)) {
      if (entry.sessionId && !(await this.runtime.alive(entry.sessionId))) {
        await this.quota.release(userId, entry.projectId, entry.generation);
      }
    }
    if (
      await this.quota.claim(
        userId,
        projectId,
        generation,
        this.browserPolicy.maxActiveSessionsPerUser,
      )
    )
      return;
    throw new VibeEasyError("browser.quota_exceeded");
  }

  async open(
    principal: Principal,
    projectPublicId: string,
  ): Promise<{ status: "open" }> {
    const project = await this.projectIdentity(principal, projectPublicId);
    // Ensure the generated application is actually ready before spending a browser session.
    const { readiness: ensured, previewUrl: bootstrapUrl } =
      await this.ide.ensureForBrowser(principal, projectPublicId);
    if (ensured.preview?.status === "unavailable")
      throw new VibeEasyError("preview.unavailable", {
        cause: new Error(ensured.preview.reason),
      });
    let preview: URL;
    try {
      preview = new URL(bootstrapUrl);
    } catch {
      throw new VibeEasyError("preview.unavailable", {
        cause: new Error("preview_url_invalid"),
      });
    }
    const expectedHost = buildPreviewHost(
      project.publicId,
      this.previewBaseHost,
      this.previewHostPrefix,
    );
    if (
      preview.protocol !== "https:" ||
      preview.hostname !== expectedHost ||
      !preview.pathname.startsWith("/s/")
    ) {
      throw new VibeEasyError("preview.unavailable", {
        cause: new Error("preview_url_contract_invalid"),
      });
    }
    const origin = preview.origin;
    const requireObserver = async (
      lease: import("./coordinator-client.js").BrowserSessionLease,
      generation: string,
      initialNavigation = false,
    ) => {
      if (!(await lease.startObserver(generation, initialNavigation)))
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_observer_start_failed"),
        });
    };
    return this.coordinator.withBrowserLease(project.id, async (lease) => {
      await this.reauthorize(principal, project.publicId, project.id);
      const old = await lease.get();
      if (old) {
        if (old.origin !== origin)
          throw new VibeEasyError("browser.navigation_blocked");
        const state = await this.runtime.validatePreview(
          old.sessionId,
          origin,
          project.publicId,
        );
        if (state !== "session_gone") {
          if (state !== "ready") {
            // One owned repair. A lost reply leaves the recorded generation and
            // quota intact so the next open observes before attempting repair.
            await lease.put({ ...old, readiness: "opening" });
            if (!(await lease.stopObserver(old.generation)))
              throw new VibeEasyError("browser.unavailable", {
                cause: new Error("browser_observer_stop_failed"),
              });
            try {
              await this.runtime.openPreview(
                old.sessionId,
                bootstrapUrl,
                origin,
                state === "page_crashed",
                () => requireObserver(lease, old.generation, true),
              );
              if (
                (await this.runtime.validatePreview(
                  old.sessionId,
                  origin,
                  project.publicId,
                )) !== "ready"
              )
                throw new VibeEasyError("browser.unavailable", {
                  cause: new Error("browser_repair_unverified"),
                });
            } catch (error) {
              await lease.stopObserver(old.generation).catch(() => {});
              throw error;
            }
          }
          await requireObserver(lease, old.generation);
          if (old.readiness !== "ready" || state !== "ready")
            await lease.put({ ...old, readiness: "ready" });
          return { status: "open" };
        }
      }
      if (old) {
        await this.runtime.close(old.sessionId);
        await lease.clear(old.generation);
        await this.quota.release(
          String(principal.userId),
          project.id,
          old.generation,
        );
      }
      const generation = crypto.randomUUID();
      await this.claim(String(principal.userId), project.id, generation);
      let sessionId: string | undefined;
      let acquireStarted = false;
      try {
        if (
          !(await this.quota.beginAcquire(
            String(principal.userId),
            project.id,
            generation,
          ))
        )
          throw new VibeEasyError("browser.unavailable", {
            cause: new Error("browser_quota_claim_expired"),
          });
        acquireStarted = true;
        sessionId = await this.runtime.acquire(preview.hostname);
        if (
          !(await this.quota.publish(
            String(principal.userId),
            project.id,
            generation,
            sessionId,
          ))
        )
          throw new VibeEasyError("browser.unavailable", {
            cause: new Error("browser_quota_publication_failed"),
          });
        const record = {
          sessionId,
          origin,
          generation,
          readiness: "opening" as const,
        };
        await lease.put(record);
        await this.runtime.openPreview(
          sessionId,
          bootstrapUrl,
          origin,
          false,
          () => requireObserver(lease, generation, true),
        );
        if (
          (await this.runtime.validatePreview(
            sessionId,
            origin,
            project.publicId,
          )) !== "ready"
        )
          throw new VibeEasyError("browser.unavailable", {
            cause: new Error("browser_open_unverified"),
          });
        await requireObserver(lease, generation);
        await lease.put({ ...record, readiness: "ready" });
        return { status: "open" };
      } catch (error) {
        // A transport/provider error after acquire started does not prove that
        // no session was created. Only an explicit rate-limit rejection does.
        let closed =
          !sessionId &&
          (!acquireStarted ||
            (error instanceof VibeEasyError &&
              error.code === "provider.rate_limited"));
        if (sessionId) {
          try {
            await this.runtime.close(sessionId);
            closed = true;
          } catch {
            /* Keep the ledger entry for liveness reconciliation. */
          }
        }
        if (closed) await lease.clear(generation).catch(() => {});
        else if (sessionId)
          await lease.stopObserver(generation).catch(() => {});
        if (closed)
          await this.quota
            .release(String(principal.userId), project.id, generation)
            .catch(() => {});
        throw error;
      }
    });
  }

  async inspect(
    principal: Principal,
    projectPublicId: string,
    cursor?: string,
    maxEvents?: number,
  ): Promise<BrowserObservation> {
    const parsed = BrowserInspectInputSchema.safeParse({
      project_id: projectPublicId,
      cursor,
      max_events: maxEvents,
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const project = await this.projectIdentity(principal, projectPublicId);
    return this.coordinator.withBrowserLease(project.id, async (lease) => {
      await this.reauthorize(principal, project.publicId, project.id);
      const existing = await lease.get();
      if (!existing) throw new VibeEasyError("browser.session_not_found");
      if (existing.readiness === "opening")
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_open_unverified"),
        });
      const observation = await lease.inspect(
        existing.generation,
        cursor,
        parsed.data.max_events,
      );
      if (!observation)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_observation_missing"),
        });
      return BrowserInspectResultSchema.parse(observation);
    });
  }

  async close(
    principal: Principal,
    projectPublicId: string,
  ): Promise<{ status: "closed" }> {
    const project = await this.projectIdentity(principal, projectPublicId);
    return this.coordinator.withBrowserLease(project.id, async (lease) => {
      await this.reauthorize(principal, project.publicId, project.id);
      const existing = await lease.get();
      if (existing) {
        await this.runtime.close(existing.sessionId);
        await lease.clear(existing.generation);
        await this.quota.release(
          String(principal.userId),
          project.id,
          existing.generation,
        );
      }
      return { status: "closed" };
    });
  }

  async interact(
    principal: Principal,
    projectPublicId: string,
    action: BrowserAction,
  ) {
    if (!BrowserActionSchema.safeParse(action).success)
      throw new VibeEasyError("request.validation_failed");
    const project = await this.projectIdentity(principal, projectPublicId);
    return this.coordinator.withBrowserLease(project.id, async (lease) => {
      await this.reauthorize(principal, project.publicId, project.id);
      const existing = await lease.get();
      if (!existing) throw new VibeEasyError("browser.session_not_found");
      if (existing.readiness === "opening")
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_open_unverified"),
        });
      const expectedOrigin = `https://${buildPreviewHost(project.publicId, this.previewBaseHost, this.previewHostPrefix)}`;
      if (existing.origin !== expectedOrigin)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_session_origin_mismatch"),
        });
      return BrowserInteractResultSchema.parse(
        await this.runtime.interact(existing.sessionId, expectedOrigin, action),
      );
    });
  }

  async screenshot(principal: Principal, input: BrowserScreenshotInput) {
    const parsed = BrowserScreenshotInputSchema.safeParse(input);
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const { project_id, width, height } = parsed.data;
    const project = await this.projectIdentity(principal, project_id);
    return this.coordinator.withBrowserLease(project.id, async (lease) => {
      await this.reauthorize(principal, project.publicId, project.id);
      const existing = await lease.get();
      const origin = `https://${buildPreviewHost(project.publicId, this.previewBaseHost, this.previewHostPrefix)}`;
      if (!existing) throw new VibeEasyError("browser.session_not_found");
      if (existing.readiness === "opening")
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_open_unverified"),
        });
      if (existing.origin !== origin)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_session_origin_mismatch"),
        });
      const bytes = await this.runtime.screenshot(existing.sessionId, origin, {
        width,
        height,
      });
      // Capture uses a bounded viewport, but compressed output is still checked.
      if (bytes.byteLength > this.observationPolicy.maxBrowserScreenshotBytes)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_screenshot_too_large"),
        });
      return { bytes, mime_type: "image/jpeg" as const, width, height };
    });
  }
}
