import { AssistantHandoff } from "./assistant-handoff";
import { buildNewProjectPrompt } from "./project-prompt";

/** Copy-only pre-Project handoff. Mount inside the session/route lifetime. */
export function NewProjectAgentSetup({ asPage = false }: { asPage?: boolean }) {
  return (
    <AssistantHandoff
      heading={asPage ? "Let my AI set it up" : "Let your AI set it up"}
      headingLevel={asPage ? 1 : 2}
      description="Connect VibeEasy to your assistant, then paste the prompt and describe your idea. Your AI can help choose the setup."
      promptText={buildNewProjectPrompt()}
    />
  );
}
