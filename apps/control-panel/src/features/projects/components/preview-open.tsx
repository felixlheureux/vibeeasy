import { useQueryClient } from "@tanstack/react-query";
import { MonitorIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MutationOutcomeUnknown } from "@/lib/api/client";
import { useAccountScope } from "@/lib/query/scope";
import { requestPreviewUrl } from "../api";
import { previewNavigationUrl } from "../preview";
import { workspaceQuery } from "../queries";
import { ReadError } from "./read-error";

export function PreviewOpen(props: {
  projectId: string;
  ready: boolean;
  children?: ReactNode;
}) {
  const scope = useAccountScope();
  return (
    <WorkingAppViewer
      key={`${scope.accountScope}:${props.projectId}`}
      {...props}
    />
  );
}

function WorkingAppViewer({
  projectId,
  ready,
  children,
}: {
  projectId: string;
  ready: boolean;
  children?: ReactNode;
}) {
  const scope = useAccountScope();
  const client = useQueryClient();
  const pending = useRef<{ controller: AbortController } | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  useEffect(
    () => () => {
      pending.current?.controller.abort();
      pending.current = null;
    },
    [],
  );
  useEffect(() => {
    if (!ready) {
      pending.current?.controller.abort();
      pending.current = null;
      setBusy(false);
      setSource(null);
    }
  }, [ready]);

  async function open() {
    if (!ready || pending.current || !scope.isCurrent()) return;
    setError(null);
    setNotice("");
    const controller = new AbortController();
    const operation = { controller };
    try {
      pending.current = operation;
      setBusy(true);
      const result = await requestPreviewUrl(projectId, controller.signal);
      if (pending.current !== operation || !scope.isCurrent()) {
        return;
      }
      const url = previewNavigationUrl(result.preview_url, projectId);
      setSource(url);

      void client.invalidateQueries(
        workspaceQuery(scope.accountScope, projectId),
      );
    } catch (failure) {
      if (
        pending.current === operation &&
        scope.isCurrent() &&
        !controller.signal.aborted
      ) {
        setSource(null);
        setError(failure);
        void client.invalidateQueries(
          workspaceQuery(scope.accountScope, projectId),
        );
        if (failure instanceof MutationOutcomeUnknown)
          setNotice(
            "Working app access could not be confirmed. Refresh working app status before trying again.",
          );
      }
    } finally {
      if (pending.current === operation) {
        pending.current = null;
        if (scope.isCurrent()) setBusy(false);
      }
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={!ready || busy || source !== null || error !== null}
          onClick={() => void open()}
        >
          <MonitorIcon aria-hidden="true" />
          {busy ? "Opening working app…" : "Open working app"}
        </Button>
        {source && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setSource(null)}
          >
            Close working app
          </Button>
        )}
        {children}
      </div>
      <p className="text-sm text-muted-foreground">
        {ready
          ? "Your working app opens privately here. If it cannot load, refresh working app status."
          : "Your working app is available while your assistant is working. Ask your assistant to start it."}
      </p>
      {ready && source && (
        <iframe
          title="Working app"
          src={source}
          sandbox="allow-scripts allow-same-origin allow-forms"
          referrerPolicy="no-referrer"
          allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-write 'none'; payment 'none'; fullscreen 'none'"
          className="h-[32rem] w-full rounded-md border bg-background"
        />
      )}
      {!source && (
        <section
          className="flex min-h-80 items-center justify-center rounded-md border bg-muted/30 p-6 text-center"
          aria-label="Working app canvas"
        >
          <p className="text-sm text-muted-foreground">
            {busy
              ? "Opening your working app…"
              : "Your private working app appears here when opened."}
          </p>
        </section>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {error !== null && (
        <ReadError
          error={error}
          resource="Working app"
          retryLabel="Refresh working app status before retrying"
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
