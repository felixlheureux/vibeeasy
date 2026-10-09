import { Check, ChevronDown, ExternalLink } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { assistantConnectionUrl } from "@/lib/env";
import { CopyBlock } from "./copy-block";
import { assistantGuides } from "./guides";

export function SetupDetails({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="border-t pt-4 text-sm [&[open]>summary>svg]:rotate-180">
      <summary className="flex cursor-pointer list-none items-center gap-2 min-h-11 rounded-sm py-2 font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform"
        />
        {title}
      </summary>
      <div className="min-w-0 space-y-3 pt-3 leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        {children}
      </div>
    </details>
  );
}

export function AssistantConnection() {
  const [selected, setSelected] = useState<string | null>(null);
  const guideId = useId();
  const guide = assistantGuides.find((item) => item.id === selected);
  const choices = (
    <fieldset
      className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
      aria-label="AI assistant"
    >
      {assistantGuides.map((item) => (
        <Button
          key={item.id}
          type="button"
          variant="outline"
          aria-label={item.name}
          aria-pressed={selected === item.id}
          aria-controls={guideId}
          className="h-auto min-h-16 w-full justify-between gap-3 px-4 py-3 text-left aria-pressed:border-foreground aria-pressed:bg-muted sm:min-h-24 sm:flex-col sm:items-start"
          onClick={() => setSelected(item.id)}
        >
          <span className="font-semibold">{item.name}</span>
          <span
            aria-hidden="true"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {selected === item.id ? (
              <>
                <Check className="size-3" /> Selected
              </>
            ) : (
              "Choose"
            )}
          </span>
        </Button>
      ))}
    </fieldset>
  );
  const setup = (
    <div id={guideId}>
      {guide ? (
        <div
          key={guide.id}
          className="min-w-0 space-y-5 rounded-xl border p-4 sm:p-5"
        >
          <div className="space-y-2">
            <h4 className="font-semibold">Set up {guide.name}</h4>
            <p className="text-sm leading-relaxed">{guide.intro}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {guide.availability}
            </p>
          </div>
          <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed marker:text-muted-foreground">
            {guide.steps.map((step) => (
              <li key={step} className="pl-1">
                {step}
              </li>
            ))}
          </ol>
          <CopyBlock
            value={assistantConnectionUrl}
            title="Connection URL"
            label="Copy connection URL"
          />
          {guide.openUrl && (
            <a
              className={buttonVariants({ variant: "outline" })}
              href={guide.openUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open {guide.name}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          )}
          <p className="text-sm leading-relaxed text-muted-foreground">
            Sign in with the same VibeEasy account you use here. Dashboard
            sign-in alone does not authorize your assistant.
          </p>
          <SetupDetails title="Advanced details and official setup guide">
            <p>
              VibeEasy uses remote MCP with sign-in and read/write tools. No API
              key or local terminal is needed for these hosted connections.
            </p>
            <a
              className="inline-flex items-center gap-1 underline underline-offset-4"
              href={guide.source}
              target="_blank"
              rel="noopener noreferrer"
            >
              Official {guide.name} guide{" "}
              <ExternalLink aria-hidden="true" className="size-3" />
            </a>
            <p>
              Setup guidance reviewed {guide.reviewedAt}. Setup menus can
              change; live client compatibility is still being verified.
            </p>
          </SetupDetails>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed bg-muted/30 p-5 text-sm leading-relaxed text-muted-foreground">
          Choose an assistant above to see its connection steps.
        </p>
      )}
    </div>
  );
  return (
    <div className="space-y-4">
      {choices}
      {setup}
    </div>
  );
}
