import { ChevronDown, ExternalLink } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { assistantConnectionUrl } from "@/lib/env";
import { CopyBlock } from "./copy-block";
import { assistantGuides } from "./guides";

export function SetupDetails({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <details className="border-t text-sm [&[open]>summary>svg]:rotate-180">
      <summary className="flex min-h-11 cursor-pointer list-none items-start gap-3 rounded-sm py-3 outline-none hover:bg-muted/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 transition-transform motion-reduce:transition-none"
        />
        <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
          <span className="block font-medium text-foreground">{title}</span>
          {description && (
            <span className="block font-normal leading-relaxed text-muted-foreground">
              {description}
            </span>
          )}
        </span>
      </summary>
      <div className="min-w-0 space-y-3 pb-4 pt-1 leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        {children}
      </div>
    </details>
  );
}

export function AssistantChoices({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const name = useId();
  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-muted-foreground">
        VibeEasy officially supports ChatGPT and Claude. Other AI assistants are
        not officially supported and may not work correctly.
      </p>
      <fieldset
        className="flex min-w-0 flex-wrap gap-2"
        aria-label="AI assistant"
      >
        {assistantGuides.map((item) => (
          <label
            key={item.id}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-[:checked]:border-foreground has-[:checked]:bg-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name={name}
              value={item.id}
              checked={selected === item.id}
              onChange={() => onSelect(item.id)}
              className="accent-primary"
            />
            {item.name}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

export function AssistantInstructions({
  selected,
}: {
  selected: string | null;
}) {
  const guide = assistantGuides.find((item) => item.id === selected);
  return (
    <div>
      {guide ? (
        <div key={guide.id} className="min-w-0 space-y-3">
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
              {guide.openLabel ?? `Open ${guide.name}`}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          )}
          <p className="text-sm leading-relaxed text-muted-foreground">
            Sign in with the same VibeEasy account you use here. Dashboard
            sign-in alone does not authorize your assistant.
          </p>
          <SetupDetails title="Advanced details and official setup guide">
            <p>
              VibeEasy uses remote MCP with sign-in and read/write tools. Use
              the provider’s sign-in flow; never paste credentials into a chat.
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
}

export function AssistantConnection() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <AssistantChoices selected={selected} onSelect={setSelected} />
      <AssistantInstructions selected={selected} />
    </div>
  );
}
