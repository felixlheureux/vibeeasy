import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronDown, ExternalLink } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { assistantConnectionUrl } from "@/lib/env";
import { CopyBlock } from "./copy-block";
import { assistantGuides, entryPrompt } from "./guides";

function OnboardingStep({
  number,
  title,
  description,
  id,
  children,
}: {
  number: number;
  title: string;
  description?: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <li id={id} className="relative min-w-0 pb-9 pl-11 last:pb-0 sm:pl-14">
      <span
        aria-hidden="true"
        className="absolute top-0 left-0 flex size-8 items-center justify-center rounded-full border bg-background text-sm font-semibold"
      >
        {number}
      </span>
      <div className="min-w-0 space-y-4">
        <div className="space-y-1 pt-1">
          <h3 className="text-base font-semibold tracking-tight">{title}</h3>
          {description && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {children}
      </div>
    </li>
  );
}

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

export function GettingStarted({ welcome = false }: { welcome?: boolean }) {
  return (
    <section
      aria-label="Getting started"
      className="mx-auto w-full max-w-3xl space-y-8 pb-8"
    >
      <header className="space-y-3">
        <p className="text-sm font-medium text-muted-foreground">
          {welcome ? "Your first Project starts here" : "Start a Project"}
        </p>
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {welcome ? "Welcome to VibeEasy" : "Build with your AI assistant"}
        </h2>
        <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
          Build with the AI assistant you already use. Four simple steps, no
          coding setup required.
        </p>
      </header>
      {welcome && (
        <div className="flex flex-wrap gap-2">
          <Link to="/projects/new" className={buttonVariants()}>
            New Project
          </Link>
          <Link to="/guide" className={buttonVariants({ variant: "outline" })}>
            Guide
          </Link>
        </div>
      )}
      <ol
        aria-label="Steps to start a Project"
        className="relative isolate before:absolute before:top-4 before:bottom-6 before:left-4 before:-z-10 before:border-l"
      >
        <AssistantConnection onboarding />
        <OnboardingStep
          number={3}
          title="Create your Project in the dashboard"
          description="Choose a starter and name your Project, then copy its handoff prompt into your connected assistant."
        >
          {!welcome && (
            <Link to="/projects/new" className={buttonVariants()}>
              New Project
            </Link>
          )}
          <CopyBlock
            value={entryPrompt}
            title="Starter prompt"
            label="Copy starter prompt"
          />
          <p className="text-sm leading-relaxed text-muted-foreground">
            Replace &lt;name&gt; with your existing Project name to continue.
          </p>
        </OnboardingStep>
        <OnboardingStep number={4} title="Build and review Working">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Your assistant continues the Project you created. Return to Projects
            to review Working and check Live after a release.
          </p>
          <Link to="/" className={buttonVariants({ variant: "default" })}>
            View Projects <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </OnboardingStep>
      </ol>
      <SetupDetails title="How VibeEasy works">
        <p>
          You describe what you want → your AI builds it with VibeEasy → you
          review the Working app → ask to save and release it → share the Live
          app.
        </p>
        <p>
          Working shows work in progress. Ask your assistant to save and release
          stable work when you are ready. Saving queues an update; check Live to
          confirm it finished. Closing a chat does not save your latest changes.
          Automatic saves before the Working app rests are for recovery and do
          not publish updates.
        </p>
      </SetupDetails>
    </section>
  );
}

export function AssistantConnection({
  onboarding = false,
}: {
  onboarding?: boolean;
}) {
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
  if (onboarding)
    return (
      <>
        <OnboardingStep
          number={1}
          title="Choose your AI assistant"
          description="Pick the assistant you want to build with. You can change this anytime."
        >
          {choices}
        </OnboardingStep>
        <OnboardingStep number={2} title="Connect VibeEasy">
          {setup}
          <p className="text-sm text-muted-foreground">
            Connecting your assistant does not create a Project.
          </p>
        </OnboardingStep>
      </>
    );
  return (
    <div className="space-y-4">
      {choices}
      {setup}
    </div>
  );
}
