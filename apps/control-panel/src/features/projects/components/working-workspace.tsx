import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCwIcon } from "lucide-react";
import { useRef, useState } from "react";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { ProjectAgentSetup } from "@/features/getting-started/project-agent-setup";
import { useAccountScope } from "@/lib/query/scope";
import { workspaceQuery } from "../queries";
import { useSelectedProject } from "./project-selection";
import { ReadError } from "./read-error";

const workspaceStates = {
  ready: { label: "Workspace active", tone: "success" },
  cold: { label: "Asleep", tone: "neutral" },
  stopped: { label: "Stopped", tone: "neutral" },
  unknown: { label: "Unknown", tone: "neutral" },
} as const;

export function WorkingWorkspace({ projectId }: { projectId: string }) {
  const project = useSelectedProject();
  const scope = useAccountScope();
  const result = useQuery(workspaceQuery(scope.accountScope, projectId));
  const observedStarted = useRef(false);
  observedStarted.current ||= project.development_state === "started";
  const fresh =
    !observedStarted.current && project.development_state === "not_started";
  const [helpOpen, setHelpOpen] = useState<boolean | null>(null);
  const showHelp = helpOpen ?? fresh;
  const data = result.isError ? undefined : result.data;
  return (
    <section className="min-w-0 space-y-5" aria-label="Working">
      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={showHelp}
          onClick={() => setHelpOpen(!showHelp)}
        >
          {showHelp
            ? "Hide agent setup"
            : observedStarted.current
              ? "Continue in your agent"
              : "Set up your agent"}
        </Button>
      </div>
      {showHelp && (
        <section
          onFocusCapture={() => setHelpOpen(true)}
          className={panelVariants()}
        >
          {observedStarted.current && (
            <p role="status" className="mb-4 text-sm text-muted-foreground">
              Development has started. You can finish using these instructions.
            </p>
          )}
          <ProjectAgentSetup
            projectId={project.id}
            name={project.name}
            idea={project.description ?? undefined}
            returning={!fresh}
          />
        </section>
      )}
      <section aria-label="Development workspace" className={panelVariants()}>
        <SectionHeader
          heading={
            <h2 className="text-lg font-semibold">Development workspace</h2>
          }
          actions={
            <Button
              type="button"
              variant="ghost"
              disabled={result.isFetching}
              onClick={() => void result.refetch()}
            >
              <RefreshCwIcon aria-hidden="true" />
              {result.isFetching ? "Refreshing…" : "Refresh workspace status"}
            </Button>
          }
        />
        <div role="status" className="space-y-3">
          <StatusBadge
            {...(data
              ? workspaceStates[data.workspace.status]
              : {
                  label: result.isPending ? "Checking" : "Unknown",
                  tone: "neutral" as const,
                })}
          />
          <p className="text-sm text-muted-foreground">
            {result.isPending
              ? "Checking the workspace…"
              : !data
                ? "Workspace state could not be confirmed."
                : data.workspace.status === "ready"
                  ? "Your agent can work in the active workspace. This does not confirm that the application is running or tested."
                  : data.workspace.status === "cold"
                    ? "Your workspace is asleep. Continue with your agent when you are ready to work."
                    : data.workspace.status === "stopped"
                      ? "Your workspace is stopped. Ask your agent to inspect it before continuing."
                      : "Workspace observation is unavailable. Source and process state have not been confirmed."}
          </p>
          {result.isFetching && !result.isPending && (
            <p className="text-sm text-muted-foreground">
              Refreshing workspace status…
            </p>
          )}
        </div>
        {result.isError && (
          <ReadError
            resource="Workspace"
            error={result.error}
            retry={() => void result.refetch()}
          />
        )}
        <p className="text-sm text-muted-foreground">
          A checkpoint saves durable source. A manual checkpoint queues a
          release; only a confirmed release is Live.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/projects/$projectId"
            params={{ projectId }}
            search={{ app: "live" }}
            className={buttonVariants({ variant: "outline" })}
          >
            Review Live
          </Link>
          <Link
            to="/projects/$projectId/code"
            params={{ projectId }}
            className={buttonVariants({ variant: "outline" })}
          >
            Source code
          </Link>
        </div>
      </section>
    </section>
  );
}
