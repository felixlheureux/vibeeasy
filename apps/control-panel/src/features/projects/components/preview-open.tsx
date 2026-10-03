import { useQueryClient } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ContractFailure, MutationOutcomeUnknown } from "@/lib/api/client";
import { useAccountScope } from "@/lib/query/scope";
import { preparePreview } from "../api";
import { previewNavigationUrl, showPreviewLoading } from "../preview";
import { workspaceQuery } from "../queries";
import { ReadError } from "./read-error";

export function PreviewOpen({
  projectId,
  children,
}: {
  projectId: string;
  children?: ReactNode;
}) {
  const scope = useAccountScope();
  const client = useQueryClient();
  const pending = useRef<{ controller: AbortController; tab: Window } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  useEffect(
    () => () => {
      pending.current?.controller.abort();
      pending.current?.tab.close();
      pending.current = null;
    },
    [],
  );

  async function open() {
    if (pending.current || !scope.isCurrent()) return;
    setError(null);
    setNotice("");
    let tab: Window | null = null;
    try {
      // Preserve user activation and detect blocking before requesting any capability.
      tab = window.open("about:blank", "_blank");
      if (!tab) {
        setNotice("Allow new tabs for VibeEasy, then try Open Preview again.");
        return;
      }
      tab.opener = null;
      if (tab.opener !== null) throw new Error("Window isolation unavailable");
      showPreviewLoading(tab);
      const controller = new AbortController();
      const operation = { controller, tab };
      pending.current = operation;
      setBusy(true);
      const result = await preparePreview(projectId, controller.signal);
      if (pending.current !== operation || !scope.isCurrent() || tab.closed) {
        tab.close();
        return;
      }
      if (result.workspace.status !== "ready") throw new ContractFailure();
      const url = previewNavigationUrl(result.preview_url, projectId);
      tab.location.replace(url);
      pending.current = null;
      setNotice(
        "Preview opened in a new tab. If access has expired, open a fresh preview here.",
      );
      void client.invalidateQueries(
        workspaceQuery(scope.accountScope, projectId),
      );
    } catch (failure) {
      tab?.close();
      if (scope.isCurrent() && !pending.current?.controller.signal.aborted) {
        setError(failure);
        if (failure instanceof MutationOutcomeUnknown)
          setNotice(
            "Workspace startup may have continued. Refresh development status before trying again.",
          );
      }
    } finally {
      if (pending.current) pending.current = null;
      if (scope.isCurrent()) setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={busy || error instanceof MutationOutcomeUnknown}
          onClick={() => void open()}
        >
          <ExternalLinkIcon aria-hidden="true" />
          {busy ? "Opening preview…" : "Open Preview"}
        </Button>
        {children}
      </div>
      <p className="text-sm text-muted-foreground">
        Opens in a new tab and starts the development workspace if needed.
      </p>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {error !== null && (
        <ReadError
          error={error}
          resource="Preview"
          retryLabel="Refresh development status before retrying"
          retry={() => {
            void client
              .fetchQuery({
                ...workspaceQuery(scope.accountScope, projectId),
                staleTime: 0,
              })
              .then(() => {
                if (scope.isCurrent()) {
                  setError(null);
                  setNotice("");
                }
              })
              .catch(() => {
                /* Preserve the original safe failure until inspection succeeds. */
              });
          }}
        />
      )}
    </div>
  );
}
