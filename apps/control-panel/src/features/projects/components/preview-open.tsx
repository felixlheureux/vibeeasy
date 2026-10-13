import { useQuery } from "@tanstack/react-query";
import { RefreshCwIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ApiFailure,
  ContractFailure,
  HttpFailure,
  MutationOutcomeUnknown,
} from "@/lib/api/client";
import { useAccountScope } from "@/lib/query/scope";
import { requestPreviewStart } from "../api";
import { previewNavigationUrl } from "../preview";
import { workspaceQuery } from "../queries";
import { previewStartState, workingAppState } from "../readiness";
import {
  type WorkingAppConnection,
  workingAppMessage,
} from "../working-app-message";
import { ReadError } from "./read-error";

function settledAccessFailure(error: unknown) {
  const status =
    error instanceof ApiFailure
      ? error.problem.status
      : error instanceof HttpFailure
        ? error.status
        : undefined;
  return (
    error instanceof ContractFailure ||
    (status !== undefined && [401, 403, 404].includes(status))
  );
}

type AgentHelp = { fresh: boolean; started: boolean; content: ReactNode };

export function PreviewOpen(props: {
  projectId: string;
  agentHelp?: AgentHelp | undefined;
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
  agentHelp,
}: {
  projectId: string;
  agentHelp?: AgentHelp | undefined;
}) {
  const scope = useAccountScope();
  const [helpOpen, setHelpOpen] = useState<boolean | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [connection, setConnection] = useState<WorkingAppConnection | null>(
    null,
  );
  const iframe = useRef<HTMLIFrameElement | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [failedNavigation, setFailedNavigation] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const inspectingLoad = useRef(false);
  const [startingPreview, setStartingPreview] = useState(false);
  const result = useQuery(
    workspaceQuery(scope.accountScope, projectId, loaded, Boolean(source)),
  );
  const observed = result.isError
    ? "unavailable"
    : previewStartState(result.data);
  const state =
    loaded && observed !== "resting" && !settledAccessFailure(result.error)
      ? "ready"
      : observed === "resting"
        ? "resting"
        : startingPreview
          ? "starting"
          : error || failedNavigation
            ? "unavailable"
            : source
              ? "ready"
              : observed;
  const refetch = result.refetch;

  useEffect(() => {
    setConnection(null);
    if (!source) return;
    const origin = new URL(source).origin;
    function receive(event: MessageEvent<unknown>) {
      if (
        !scope.isCurrent() ||
        !iframe.current?.contentWindow ||
        event.origin !== origin ||
        event.source !== iframe.current.contentWindow
      )
        return;
      const message = workingAppMessage(event.data);
      if (message) setConnection(message);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [source, scope]);

  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );

  useEffect(() => {
    const definitiveStop =
      observed === "resting" ||
      (result.isSuccess &&
        result.data.preview_start?.status === "unavailable") ||
      settledAccessFailure(result.error);
    if (!definitiveStop) return;
    pending.current?.abort();
    pending.current = null;
    setStartingPreview(false);
    setSource(null);
    setLoaded(false);
  }, [observed, result.isSuccess, result.data, result.error]);

  async function startPreview() {
    if (
      observed !== "available" ||
      source ||
      pending.current ||
      settledAccessFailure(error) ||
      !scope.isCurrent()
    )
      return;
    const controller = new AbortController();
    pending.current = controller;
    setStartingPreview(true);
    setError(null);
    setFailedNavigation(false);
    try {
      const response = await requestPreviewStart(projectId, controller.signal);
      if (pending.current !== controller || !scope.isCurrent()) return;
      setSource(previewNavigationUrl(response.preview_url, projectId));
    } catch (failure: unknown) {
      if (
        pending.current !== controller ||
        !scope.isCurrent() ||
        controller.signal.aborted
      )
        return;
      setError(failure);
      // A lost response may leave the shared process running. Inspect only.
      void refetch();
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setStartingPreview(false);
      }
    }
  }

  async function refresh() {
    const inspection = await refetch();
    if (!scope.isCurrent() || !inspection.isSuccess) return;
    if (!settledAccessFailure(error)) {
      setError(null);
      setFailedNavigation(false);
    }
  }

  const labels = {
    resting: result.data?.workspace.status === "stopped" ? "Stopped" : "Asleep",
    starting: "Starting preview",
    checking: "Checking",
    available: "Available",
    ready: loaded ? "Ready" : "Connecting",
    unavailable: "Unavailable",
  } as const;
  const waiting =
    state === "starting" ||
    state === "checking" ||
    (state === "ready" && !loaded);
  const connectedView = state === "ready" && loaded;
  const connectionLabels = {
    connected: "Ready",
    updating: "Updating…",
    reconnecting: "Reconnecting…",
    error: "Needs attention",
  } as const;
  const showHelp =
    agentHelp &&
    (helpOpen ??
      (agentHelp.fresh &&
        state !== "ready" &&
        state !== "available" &&
        !startingPreview));
  const setupPrimary =
    showHelp &&
    agentHelp?.fresh &&
    state !== "ready" &&
    state !== "available" &&
    state !== "starting" &&
    state !== "unavailable";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div hidden={Boolean(setupPrimary)}>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={
                connectedView && connection
                  ? connectionLabels[connection]
                  : labels[state]
              }
              tone={
                state === "unavailable" ||
                (connectedView && connection === "error")
                  ? "danger"
                  : state === "available" ||
                      (connectedView &&
                        (!connection || connection === "connected"))
                    ? "success"
                    : "neutral"
              }
            />
            <Button
              type="button"
              variant="ghost"
              aria-label="Refresh working app status"
              disabled={result.isFetching}
              onClick={() => void refresh()}
            >
              <RefreshCwIcon aria-hidden="true" />
              {result.isFetching ? "Refreshing…" : "Refresh working app status"}
            </Button>
          </div>
        </div>
        {agentHelp && (
          <Button
            type="button"
            variant="ghost"
            aria-expanded={Boolean(showHelp)}
            onClick={() => setHelpOpen(!showHelp)}
          >
            {showHelp
              ? "Hide agent setup"
              : agentHelp.started
                ? "Continue in your agent"
                : "Set up your agent"}
          </Button>
        )}
      </div>
      {agentHelp && (
        <div>
          {showHelp && (
            <section
              onFocusCapture={() => setHelpOpen(true)}
              className="rounded-lg border bg-card p-4 sm:p-6"
            >
              {agentHelp.started && (
                <p role="status" className="mb-4 text-sm text-muted-foreground">
                  Development has started. You can finish using these
                  instructions.
                </p>
              )}
              {agentHelp.content}
            </section>
          )}
        </div>
      )}
      <div hidden={Boolean(setupPrimary)} className="space-y-3">
        {result.isFetching && !result.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            Refreshing working app status…
          </p>
        )}
        <section
          className="relative min-h-64 overflow-hidden rounded-lg border bg-card sm:min-h-80"
          aria-label="Working app canvas"
          aria-busy={waiting}
        >
          {source && state === "ready" && (
            <iframe
              ref={iframe}
              title="Working app"
              src={source}
              sandbox="allow-scripts allow-same-origin allow-forms"
              referrerPolicy="no-referrer"
              allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-write 'none'; payment 'none'; fullscreen 'none'"
              className="block h-[clamp(20rem,65svh,48rem)] w-full bg-background"
              onLoad={async (event) => {
                if (loaded) {
                  // Vite may recover by loading a new document in this same
                  // iframe. Old transient hints no longer describe that document.
                  // Preserve a new document's already-reported compile error.
                  setConnection((current) =>
                    current === "error" ? current : null,
                  );
                  return;
                }
                if (inspectingLoad.current) return;
                inspectingLoad.current = true;
                const frame = event.currentTarget;
                try {
                  // Browsers also emit load for failed iframe navigations. Inspect
                  // the authoritative route before accepting this first load.
                  const inspection = await refetch();
                  if (!frame.isConnected || !scope.isCurrent()) return;
                  if (
                    inspection.isSuccess &&
                    workingAppState(inspection.data) === "ready"
                  ) {
                    setLoaded(true);
                  } else {
                    setSource(null);
                    setFailedNavigation(true);
                  }
                } finally {
                  inspectingLoad.current = false;
                }
              }}
              onErrorCapture={() => {
                setSource(null);
                setLoaded(false);
                setFailedNavigation(true);
                void refetch();
              }}
            />
          )}
          {connectedView && connection === "error" && (
            <p
              role="status"
              className="absolute inset-x-0 top-0 border-b bg-background/95 px-4 py-2 text-sm"
            >
              Your latest changes need attention.
            </p>
          )}
          {!(loaded && state === "ready") && (
            <div
              className={`${source ? "absolute inset-0 bg-background/95" : "min-h-64 sm:min-h-80"} flex flex-col items-center justify-center gap-5 p-6 text-center`}
            >
              {waiting && (
                <div aria-hidden="true" className="w-full max-w-lg space-y-3">
                  <Skeleton className="h-8 w-1/3" />
                  <Skeleton className="h-24 w-full" />
                  <div className="flex gap-3">
                    <Skeleton className="h-16 w-1/2" />
                    <Skeleton className="h-16 w-1/2" />
                  </div>
                </div>
              )}
              <div
                role={
                  state === "unavailable" && !result.isError && error === null
                    ? "alert"
                    : "status"
                }
                className="max-w-md space-y-2"
              >
                <p className="font-medium">
                  {state === "resting"
                    ? "Your app is resting"
                    : state === "starting"
                      ? "Starting your preview…"
                      : waiting
                        ? source
                          ? "Connecting to your app…"
                          : "Checking the active workspace…"
                        : state === "available"
                          ? "Your preview is available"
                          : "The working app could not be reached."}
                </p>
                <p className="text-sm text-muted-foreground">
                  {state === "resting"
                    ? "Continue building with your AI assistant to start it again."
                    : state === "starting"
                      ? "Starting your app in the active workspace."
                      : state === "unavailable"
                        ? "Refresh working app status or continue building with your assistant."
                        : state === "available"
                          ? "Start preview to see your latest changes here."
                          : "Checking the active workspace."}
                </p>
              </div>
              {!source && (observed === "available" || startingPreview) && (
                <Button
                  type="button"
                  disabled={
                    startingPreview ||
                    result.isFetching ||
                    settledAccessFailure(error)
                  }
                  onClick={() => void startPreview()}
                >
                  {startingPreview ? "Starting preview…" : "Start preview"}
                </Button>
              )}
              {(result.isError || error !== null) && (
                <ReadError
                  resource="Working app"
                  error={error ?? result.error}
                />
              )}
              {error instanceof MutationOutcomeUnknown && (
                <p className="text-sm">
                  Preview startup could not be confirmed. The app may still be
                  running. Refresh working app status before another attempt.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
