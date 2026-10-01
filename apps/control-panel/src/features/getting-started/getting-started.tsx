import { useState } from "react";
import { Button } from "@/components/ui/button";
import { assistantConnectionUrl } from "@/lib/env";
import { assistantGuides, entryPrompt } from "./guides";

function CopyText({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState("");
  return (
    <div className="space-y-2">
      <p className="break-words whitespace-pre-wrap">{value}</p>
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus("Copied. Paste it in your assistant.");
          } catch {
            setStatus(
              "Could not copy. Select the text above and copy it manually.",
            );
          }
        }}
      >
        {label}
      </Button>
      <p role="status">{status}</p>
    </div>
  );
}

export function GettingStarted({ welcome = false }: { welcome?: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const guide = assistantGuides.find((item) => item.id === selected);
  return (
    <section aria-label="Getting started" className="space-y-5">
      <h2 className="text-xl font-semibold">
        {welcome ? "Welcome to VibeEasy" : "Build with your AI assistant"}
      </h2>
      <p>Build your first app with the AI assistant you already use.</p>
      <ol className="list-decimal space-y-5 pl-5">
        <li className="space-y-3">
          <h3 className="font-semibold">Choose your AI assistant</h3>
          <fieldset className="flex flex-wrap gap-2" aria-label="AI assistant">
            {assistantGuides.map((item) => (
              <Button
                key={item.id}
                type="button"
                variant="outline"
                aria-pressed={selected === item.id}
                aria-controls="assistant-guide"
                onClick={() => setSelected(item.id)}
              >
                {item.name}
              </Button>
            ))}
          </fieldset>
        </li>
        <li className="space-y-3" id="assistant-guide">
          <h3 className="font-semibold">Connect VibeEasy</h3>
          {guide ? (
            <div key={guide.id} className="space-y-3">
              <p>{guide.intro}</p>
              <p>{guide.availability}</p>
              <ol className="list-decimal space-y-2 pl-5">
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <h4 className="font-semibold">Connection URL</h4>
              <CopyText
                value={assistantConnectionUrl}
                label="Copy connection URL"
              />
              {guide.openUrl && (
                <a
                  className="underline"
                  href={guide.openUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open {guide.name}
                </a>
              )}
              <p>
                Sign in with the same VibeEasy account you use here. Dashboard
                sign-in alone does not authorize your assistant.
              </p>
              <details>
                <summary>Advanced details and official setup guide</summary>
                <p>
                  VibeEasy uses remote MCP with sign-in and read/write tools. No
                  API key or local terminal is needed for these hosted
                  connections.
                </p>
                <a
                  className="underline"
                  href={guide.source}
                  target="_blank"
                  rel="noreferrer"
                >
                  Official {guide.name} guide
                </a>
                <p>
                  Setup guidance reviewed {guide.reviewedAt}. Setup menus can
                  change; live client compatibility is still being verified.
                </p>
              </details>
            </div>
          ) : (
            <p>Choose an assistant above to see its connection steps.</p>
          )}
        </li>
        <li className="space-y-3">
          <h3 className="font-semibold">Tell it what to build</h3>
          <p>
            Once you have enabled VibeEasy in your assistant, paste this prompt:
          </p>
          <CopyText value={entryPrompt} label="Copy prompt" />
          <p>
            To start a new Project, say what you want. Try: “Build a new
            VibeEasy app to track my reading list.” To continue, name your
            existing Project.
          </p>
        </li>
        <li className="space-y-3">
          <h3 className="font-semibold">Your Project appears here</h3>
          <p>
            Your assistant creates the Project in VibeEasy. Return to Projects
            to see it; the list refreshes when you return or reconnect. You can
            also choose Refresh Projects.
          </p>
        </li>
      </ol>
      <details>
        <summary>How VibeEasy works</summary>
        <p>
          You describe what you want → your AI builds it with VibeEasy →
          VibeEasy runs a live preview → you review it → later, you can publish
          it.
        </p>
        <p>
          A preview shows work in progress. Ask your assistant to save your work
          so you can continue in another chat. Closing a chat or preview does
          not save it. Saving development work does not publish it.
        </p>
      </details>
    </section>
  );
}
