import { useQueryClient } from "@tanstack/react-query";
import type { ProjectResource } from "@vibeeasy/contracts";
import { DownloadIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiFailure, HttpFailure } from "@/lib/api/client";
import { reportUnexpectedError } from "@/lib/errors/report";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { downloadProjectSource } from "../api";
import { SourceConversionFailure } from "../source-download/diagnostics";
import { SourceDownloadError } from "../source-download/errors";

export function SourceDownload({ project }: { project: ProjectResource }) {
  const scope = useAccountScope();
  const client = useQueryClient();
  const description = useId();
  const attempt = useRef<AbortController | null>(null);
  const savedUrl = useRef<string | null>(null);
  const revokeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    error: boolean;
    text: string;
  } | null>(null);
  const releaseUrl = () => {
    if (savedUrl.current) URL.revokeObjectURL(savedUrl.current);
    savedUrl.current = null;
  };
  useEffect(
    () => () => {
      attempt.current?.abort();
      attempt.current = null;
      clearTimeout(revokeTimer.current);
      if (savedUrl.current) URL.revokeObjectURL(savedUrl.current);
      savedUrl.current = null;
    },
    [],
  );

  async function download() {
    if (
      attempt.current ||
      project.checkpoint_available !== true ||
      !scope.isCurrent()
    )
      return;
    clearTimeout(revokeTimer.current);
    releaseUrl();
    const controller = new AbortController();
    attempt.current = controller;
    setPending(true);
    setFeedback(null);
    const current = () =>
      attempt.current === controller &&
      !controller.signal.aborted &&
      scope.isCurrent();
    try {
      const { blob, commit } = await downloadProjectSource(
        project.id,
        controller.signal,
      );
      if (!current()) return;
      const url = URL.createObjectURL(blob);
      savedUrl.current = url;
      const anchor = document.createElement("a");
      anchor.href = url;
      // Bounded portable basename; the exact selected revision comes from the archive response.
      const name =
        project.name
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .slice(0, 80)
          .replace(/^-+|-+$/g, "") || "project";
      anchor.download = `${name}-${commit.slice(0, 12)}.zip`;
      document.body.append(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
      }
      // Let the navigation/download task acquire the Blob before releasing it.
      revokeTimer.current = setTimeout(releaseUrl, 0);
      setFeedback({
        error: false,
        text: "Source ZIP prepared. Your browser will save the download.",
      });
    } catch (error) {
      releaseUrl();
      if (!current()) return;
      if (error instanceof SourceConversionFailure)
        reportUnexpectedError(error.reportable, { boundary: "mutation" });
      else if (!(error instanceof SourceDownloadError))
        reportUnexpectedError(error, { boundary: "mutation" });
      const status =
        error instanceof ApiFailure
          ? error.problem.status
          : error instanceof HttpFailure
            ? error.status
            : undefined;
      if (status === 401)
        void client.invalidateQueries({ queryKey: queryKeys.identity() });
      setFeedback({
        error: true,
        text:
          error instanceof SourceDownloadError
            ? error.message
            : status === 401
              ? "Your session expired. Sign in again."
              : status === 403 || status === 404
                ? "This Project is unavailable or you do not have access."
                : status === 409
                  ? "Save a checkpoint before downloading."
                  : status === 413
                    ? "This checkpoint exceeds the source download size or file limit."
                    : "Saved source could not be downloaded. Try again.",
      });
    } finally {
      if (current()) {
        attempt.current = null;
        setPending(false);
      }
    }
  }
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 h-auto whitespace-normal"
          aria-describedby={description}
          aria-busy={pending}
          disabled={pending || project.checkpoint_available !== true}
          onClick={() => void download()}
        >
          <DownloadIcon aria-hidden="true" />
          {pending ? "Preparing source ZIP…" : "Download source code"}
        </Button>
        {pending && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              attempt.current?.abort();
              attempt.current = null;
              setPending(false);
              setFeedback({ error: false, text: "Source download cancelled." });
            }}
          >
            Cancel download
          </Button>
        )}
      </div>
      <p id={description} className="max-w-sm text-sm text-muted-foreground">
        {project.checkpoint_available === false
          ? "Save a checkpoint before downloading."
          : project.checkpoint_available === undefined
            ? "Checkpoint availability is unknown. Refresh Project to check."
            : "Latest saved checkpoint — unsaved changes are not included."}
      </p>
      {pending && (
        <p role="status" className="sr-only">
          Preparing source ZIP…
        </p>
      )}
      {feedback?.error ? (
        <Alert variant="destructive" role="alert" className="max-w-sm">
          <AlertDescription>{feedback.text}</AlertDescription>
        </Alert>
      ) : (
        feedback && (
          <p role="status" className="max-w-sm text-sm">
            {feedback.text}
          </p>
        )
      )}
    </div>
  );
}
