import { Link, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { contentVariants, SectionHeader } from "@/components/shell/content";
import { buttonVariants } from "@/components/ui/button";
import { CopyBlock } from "./copy-block";
import { AssistantConnection, SetupDetails } from "./getting-started";
import { type GuideCategory, guideHelp, promptRecipes } from "./guides";

function Recipes({ category }: { category: GuideCategory }) {
  return (
    <div>
      {promptRecipes
        .filter((recipe) => recipe.category === category)
        .map((recipe) => (
          <SetupDetails
            key={recipe.id}
            title={recipe.title}
            description={recipe.description}
          >
            <CopyBlock
              value={recipe.prompt}
              title={recipe.title}
              label={`Copy prompt: ${recipe.title}`}
            />
          </SetupDetails>
        ))}
    </div>
  );
}

export function Guide() {
  const hash = useLocation({ select: (location) => location.hash });
  useEffect(() => {
    // Session verification can mount Guide after Router's initial hash scroll.
    // Scroll only the existing section selected by Router, without moving focus.
    if (["start", "build", "live", "help"].includes(hash)) {
      document.getElementById(hash)?.scrollIntoView();
    }
  }, [hash]);
  return (
    <div
      className={`${contentVariants({ width: "reading" })} pb-8 text-sm leading-relaxed [overflow-wrap:anywhere]`}
    >
      <p className="text-sm text-muted-foreground">
        Find connection steps, prompts for your next change and help with
        Working or Live.
      </p>
      <nav aria-label="Guide sections" className="flex flex-wrap gap-2">
        {(["Start", "Build", "Live", "Help"] as const).map((section) => (
          <Link
            key={section}
            to="/guide"
            hash={section.toLowerCase()}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {section}
          </Link>
        ))}
      </nav>
      <section aria-labelledby="guide-how" className="space-y-3">
        <SectionHeader
          heading={
            <h2 id="guide-how" className="text-base font-semibold">
              How VibeEasy works
            </h2>
          }
        />
        <ol className="grid list-inside list-decimal gap-2 text-sm text-muted-foreground sm:grid-cols-2">
          <li>
            Choose AI setup or choose the setup yourself, then send the prompt
            to your connected assistant.
          </li>
          <li>Let your assistant build and test in the Project workspace.</li>
          <li>Your assistant can save and release stable work.</li>
          <li>Confirm the update is Live before sharing it.</li>
        </ol>
      </section>
      <section
        id="start"
        aria-labelledby="guide-start"
        className="scroll-mt-20 space-y-4 border-t pt-6"
      >
        <SectionHeader
          heading={
            <h2 id="guide-start" className="text-base font-semibold">
              Create and connect
            </h2>
          }
        />
        <p className="text-muted-foreground">
          Choose Let my AI set it up to have your assistant choose the included
          setup and create a Project. Or Choose the setup myself, then send the
          prompt inside your created Project. Both use AI to build your app.
        </p>
        <Link to="/projects/new" className={buttonVariants()}>
          New Project
        </Link>
        <SetupDetails title="Connect your AI assistant">
          <p>
            Choose your assistant for setup steps. Connecting does not create a
            Project. Copying a prompt does not create one either; send it in
            your authorized assistant, then check Projects for the result.
          </p>
          <AssistantConnection />
        </SetupDetails>
        <p className="text-muted-foreground">
          Guide prompts use placeholders only for existing Projects. Replace
          them before sending, or copy the prompt inside your Project to select
          that exact Project without creating another.
        </p>
        <Recipes category="start" />
      </section>
      <section
        id="build"
        aria-labelledby="guide-build"
        className="scroll-mt-20 space-y-4 border-t pt-6"
      >
        <SectionHeader
          heading={
            <h2 id="guide-build" className="text-base font-semibold">
              Continue and review
            </h2>
          }
        />
        <p className="text-sm text-muted-foreground">
          Replace the placeholders, then copy a prompt into your assistant. You
          ask for changes there and review your apps here.
        </p>
        <Recipes category="build" />
      </section>
      <section
        id="live"
        aria-labelledby="guide-live"
        className="scroll-mt-20 space-y-4 border-t pt-6"
      >
        <SectionHeader
          heading={
            <h2 id="guide-live" className="text-base font-semibold">
              Release and share
            </h2>
          }
        />
        <h3 className="text-base font-medium">Working vs Live</h3>
        <p className="text-sm text-muted-foreground">
          Working summarizes your private development workspace. Live is the
          public version you can share, and shows the last successful release.
        </p>
        <p className="text-sm text-muted-foreground">
          Your assistant can save and release stable work as it builds. You can
          also ask it to save your progress. Saving queues an update; it does
          not mean the update is Live yet. If checks or browser testing could
          not finish, your assistant should explain what remains unverified.
          Automatic saves before Working rests are for recovery and do not
          publish updates. A failed release keeps the previous Live version
          available.
        </p>
        <Recipes category="live" />
      </section>
      <section
        id="help"
        aria-labelledby="guide-help"
        className="scroll-mt-20 space-y-4 border-t pt-6"
      >
        <SectionHeader
          heading={
            <h2 id="guide-help" className="text-base font-semibold">
              Troubleshoot
            </h2>
          }
        />
        {guideHelp.map((help) => (
          <SetupDetails key={help.id} title={help.title}>
            <p>{help.answer}</p>
          </SetupDetails>
        ))}
      </section>
      <Link
        to="/"
        search={{}}
        className={buttonVariants({ variant: "outline" })}
      >
        View Projects
      </Link>
    </div>
  );
}
