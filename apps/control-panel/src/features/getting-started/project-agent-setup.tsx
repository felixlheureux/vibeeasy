import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CopyBlock } from "./copy-block";
import { AssistantChoices, AssistantInstructions } from "./getting-started";
import { buildProjectPrompt } from "./project-prompt";

/** Local explanation state only; no connection detection or development mutation. */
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
  const [selected, setSelected] = useState<string | null>(null);
  const [showSetup, setShowSetup] = useState(true);
  const prompt = useRef<HTMLHeadingElement>(null);
  return (
    <section
      className="max-w-3xl space-y-5 [overflow-wrap:anywhere]"
      aria-label="Assistant handoff"
    >
      <div className="space-y-2">
        <h2 className="text-lg font-semibold">
          {returning
            ? "Continue in your agent"
            : "Start building with your agent"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Select this Project in your assistant with the prompt below.
        </p>
      </div>
      {showSetup ? (
        <>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold">
                1. Choose your assistant
              </h3>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowSetup(false);
                  prompt.current?.focus();
                }}
              >
                Already connected
              </Button>
            </div>
            <AssistantChoices selected={selected} onSelect={setSelected} />
          </div>
          <div className="space-y-3 border-t pt-4">
            <h3 className="text-base font-semibold">2. Connect VibeEasy</h3>
            <AssistantInstructions selected={selected} />
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">
            Setup explanations hidden. Send the prompt in your authorized
            assistant.
          </span>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setShowSetup(true)}
          >
            Show connection steps
          </Button>
        </div>
      )}
      <div className="space-y-3 border-t pt-4">
        <h3
          ref={prompt}
          tabIndex={-1}
          className="text-base font-semibold outline-none focus-visible:outline-2 focus-visible:outline-ring"
        >
          3. Send your Project prompt
        </h3>
        <CopyBlock
          key={buildProjectPrompt({ projectId, name, idea })}
          value={buildProjectPrompt({ projectId, name, idea })}
          title="Project prompt"
          label="Copy prompt"
        />
        <p className="text-sm text-muted-foreground">
          Opening your assistant does not send this prompt or verify a
          connection. Paste it yourself when ready.
        </p>
      </div>
      <a
        href="/guide#help"
        className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        Guide and troubleshooting
      </a>
    </section>
  );
}
