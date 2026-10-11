import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CopyBlock } from "./copy-block";
import { AssistantChoices, AssistantInstructions } from "./getting-started";

/** Local explanation state only; no connection detection or development mutation. */
export function AssistantHandoff({
  heading,
  description,
  promptText,
  headingLevel = 2,
}: {
  heading: string;
  description: string;
  promptText: string;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const [selected, setSelected] = useState<string | null>(null);
  const [showSetup, setShowSetup] = useState(true);
  const prompt = useRef<HTMLHeadingElement>(null);
  return (
    <section
      className="max-w-3xl space-y-5 [overflow-wrap:anywhere]"
      aria-label="Assistant handoff"
    >
      <div className="space-y-2">
        <Heading
          id={headingLevel === 1 ? "page-title" : undefined}
          tabIndex={headingLevel === 1 ? -1 : undefined}
          className={
            headingLevel === 1
              ? "text-2xl font-semibold tracking-tight"
              : "text-lg font-semibold"
          }
        >
          {heading}
        </Heading>
        <p className="text-sm text-muted-foreground">{description}</p>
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
          key={promptText}
          value={promptText}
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
