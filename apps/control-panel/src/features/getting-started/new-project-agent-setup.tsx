import { AssistantHandoff } from "./assistant-handoff";
import { buildNewProjectPrompt } from "./project-prompt";

/** Copy-only pre-Project handoff. Mount inside the session/route lifetime. */
export function NewProjectAgentSetup({ asPage = false }: { asPage?: boolean }) {
  return (
    <AssistantHandoff
      heading={asPage ? "Let my AI set it up" : "Let your AI set it up"}
      headingLevel={asPage ? 1 : 2}
      description="Connect VibeEasy to your assistant, then paste the prompt and describe your idea. Your AI chooses an included setup and creates your Project after you ask it to build. Check Projects here for the result."
      promptText={buildNewProjectPrompt()}
    />
  );
}
