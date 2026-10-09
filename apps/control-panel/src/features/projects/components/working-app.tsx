import { Link } from "@tanstack/react-router";
import { useRef } from "react";
import { SectionHeader } from "@/components/shell/content";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { ProjectAgentSetup } from "@/features/getting-started/project-agent-setup";
import { useProjectHandoff } from "@/features/project-creation/handoff-scope";
import { PreviewOpen } from "./preview-open";
import { useSelectedProject } from "./project-selection";

export function WorkingApp({
  projectId,
  fullSize = false,
}: {
  projectId: string;
  fullSize?: boolean;
}) {
  const project = useSelectedProject();
  // History cannot regress within this account/Project lifetime.
  const observedStarted = useRef(false);
  observedStarted.current ||= project.development_state === "started";
  const fresh =
    !observedStarted.current && project.development_state === "not_started";
  const handoff = useProjectHandoff().read(projectId);
  return (
    <section className="min-w-0 space-y-5" aria-label="Working">
      {fullSize && (
        <SectionHeader
          heading={
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold">Working</h3>
              <StatusBadge label="Private" tone="neutral" />
            </div>
          }
        />
      )}
      {fullSize && (
        <p className="text-sm text-muted-foreground">
          Changes appear here while your assistant works.
        </p>
      )}
      <PreviewOpen
        projectId={projectId}
        agentHelp={
          fullSize
            ? undefined
            : {
                fresh,
                started: observedStarted.current,
                content: (
                  <ProjectAgentSetup
                    projectId={project.id}
                    name={project.name}
                    idea={handoff?.idea}
                    returning={!fresh}
                  />
                ),
              }
        }
      >
        <Link
          to={fullSize ? "/projects/$projectId" : "/projects/$projectId/app"}
          params={{ projectId }}
          search={fullSize ? { app: "working" } : {}}
          className={buttonVariants({ variant: "ghost" })}
        >
          {fullSize ? "Back to your app" : "Open full size"}
        </Link>
      </PreviewOpen>
    </section>
  );
}
