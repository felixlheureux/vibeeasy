import { useRef } from "react";
import { ProjectAgentSetup } from "@/features/getting-started/project-agent-setup";
import { PreviewOpen } from "./preview-open";
import { useSelectedProject } from "./project-selection";

export function WorkingApp({ projectId }: { projectId: string }) {
  const project = useSelectedProject();
  // History cannot regress within this account/Project lifetime.
  const observedStarted = useRef(false);
  observedStarted.current ||= project.development_state === "started";
  const fresh =
    !observedStarted.current && project.development_state === "not_started";
  return (
    <section className="min-w-0 space-y-5" aria-label="Working">
      <PreviewOpen
        projectId={projectId}
        agentHelp={{
          fresh,
          started: observedStarted.current,
          content: (
            <ProjectAgentSetup
              projectId={project.id}
              name={project.name}
              idea={project.description ?? undefined}
              returning={!fresh}
            />
          ),
        }}
      />
    </section>
  );
}
