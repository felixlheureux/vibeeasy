import { AssistantHandoff } from "./assistant-handoff";
import { buildNewProjectPrompt } from "./project-prompt";

/** Copy-only pre-Project handoff. Mount inside the session/route lifetime. */
export function NewProjectAgentSetup() {
  return (
    <AssistantHandoff
      heading="Let your AI set it up"
      description="Connect VibeEasy to your assistant, then paste the prompt and describe your idea. Your AI can help choose the setup."
      promptText={buildNewProjectPrompt()}
    />
  );
}
