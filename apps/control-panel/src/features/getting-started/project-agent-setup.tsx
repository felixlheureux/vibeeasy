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
      description="Paste this prompt into your connected assistant to build in this existing Project. Your agent runs and tests the application locally. Review confirmed releases in Live."
      promptText={buildProjectPrompt({ projectId, name, idea })}
    />
  );
}
