import { AssistantHandoff } from "./assistant-handoff";
import { buildProjectPrompt } from "./project-prompt";

/** Existing authorized Project continuation; never creates a second Project. */
export function ProjectAgentSetup({
  projectId,
  name,
  idea,
  returning = false,
}: {
  projectId: string;
  name: string;
  idea?: string | undefined;
  returning?: boolean;
}) {
  return (
    <AssistantHandoff
      heading={
        returning ? "Continue in your agent" : "Start building with your agent"
      }
      description="Select this Project in your assistant with the prompt below."
      promptText={buildProjectPrompt({ projectId, name, idea })}
    />
  );
}
