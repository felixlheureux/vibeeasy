import type { RuntimeConfig } from "@vibeeasy/config";
import type { PreviewReadiness } from "@vibeeasy/contracts";
import type { PreviewReadinessObserver } from "../ide/preview-readiness.js";

// Owned by the preview boundary, stripped/overwritten after untrusted upstream.
export const PREVIEW_OBSERVATION_HEADER = "x-vibeeasy-preview-observation";
export const PREVIEW_RESULT_HEADER = "x-vibeeasy-preview-result";

export function isPreviewObservation(request: Request): boolean {
  return (
    request.method === "HEAD" &&
    request.headers.get(PREVIEW_OBSERVATION_HEADER) === "1"
  );
}

export function createPreviewReadinessObserver(
  timing: RuntimeConfig["operations"],
  request: typeof fetch = fetch,
): PreviewReadinessObserver {
  return {
    async observe(previewUrl): Promise<PreviewReadiness> {
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        timing.defaultOperationTimeoutMs,
      );
      try {
        const signed = new URL(previewUrl);
        if (
          signed.protocol !== "https:" ||
          !/^\/s\/[^/]+\/?$/.test(signed.pathname)
        )
          return { status: "unknown", reason: "observation_failed" };
        // Use the same signed capability as browser bootstrap, already presented
        // as its host-only cookie. One request reaches the application, without
        // fetching a redirect or exposing the token in a request URL.
        const token = signed.pathname.split("/")[2];
        const response = await request(new URL("/", signed.origin), {
          method: "HEAD",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            Cookie: `__Host-ve_preview=${token}`,
            [PREVIEW_OBSERVATION_HEADER]: "1",
            "Cache-Control": "no-cache",
          },
        });
        // Never read customer/provider bodies, including erroneous HEAD bodies.
        void response.body?.cancel().catch(() => {});
        switch (response.headers.get(PREVIEW_RESULT_HEADER)) {
          case "available":
            return response.status >= 200 && response.status < 400
              ? { status: "available", reason: "none" }
              : { status: "unknown", reason: "observation_failed" };
          case "development_process_not_running":
            return {
              status: "unavailable",
              reason: "development_process_not_running",
            };
          case "application_unavailable":
            return { status: "unavailable", reason: "application_unavailable" };
          case "observation_failed":
            return { status: "unknown", reason: "observation_failed" };
          default:
            return {
              status: "unavailable",
              reason: "preview_route_unavailable",
            };
        }
      } catch {
        return { status: "unknown", reason: "observation_failed" };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
