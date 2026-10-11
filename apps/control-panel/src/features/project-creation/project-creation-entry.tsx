import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { NewProjectAgentSetup } from "@/features/getting-started/new-project-agent-setup";
import { SetupChoiceLink } from "./creation-presentation";
import { NewProjectPage } from "./new-project-page";
import { LegacyProjectHandoff } from "./project-handoff";

export type CreationMethod = "ai" | "manual";

/** Only the manual branch mounts the catalog and creation Form. */
export function ProjectCreationEntry({
  projectId,
  method,
}: {
  projectId?: string | undefined;
  method?: CreationMethod | undefined;
}) {
  useEffect(() => {
    if (projectId) return;
    const heading = document.querySelector<HTMLElement>(
      method ? "main h1" : "#page-title",
    );
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }, [method, projectId]);
  if (projectId) return <LegacyProjectHandoff projectId={projectId} />;
  if (method === "manual") return <NewProjectPage />;
  if (method === "ai")
    return (
      <section className="mx-auto w-full min-w-0 max-w-4xl space-y-6 px-4 lg:px-6">
        <SetupChoiceLink />
        <NewProjectAgentSetup asPage />
      </section>
    );
  return (
    <section className="mx-auto w-full min-w-0 max-w-4xl space-y-6 px-4 lg:px-6">
      <SectionHeader
        heading={
          <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
            How would you like to get started?
          </h1>
        }
      >
        <p className="text-muted-foreground">
          Both options use your AI assistant to build your application.
        </p>
      </SectionHeader>
      <div className="grid items-stretch gap-4 sm:grid-cols-2">
        <MethodChoice method="ai" label="Let my AI set it up">
          <p className="text-sm font-medium text-muted-foreground">
            Recommended
          </p>
          <p className="text-sm text-muted-foreground">
            Describe what you want to build. Your assistant chooses an included
            starting point and available features, then creates your Project.
          </p>
        </MethodChoice>
        <MethodChoice method="manual" label="Choose the setup myself">
          <p className="text-sm text-muted-foreground">
            Select the starting point and available features yourself. Your AI
            assistant will still build the application with you.
          </p>
        </MethodChoice>
      </div>
      <p className="text-sm text-muted-foreground">
        Need help connecting your assistant?{" "}
        <Link to="/guide" className="underline">
          Read the Guide
        </Link>
        .
      </p>
    </section>
  );
}

function MethodChoice({
  method,
  label,
  children,
}: {
  method: CreationMethod;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      to="/projects/new"
      search={{ method }}
      aria-label={label}
      className={`${panelVariants({ treatment: "surface" })} flex min-h-11 flex-col hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
    >
      <div className="space-y-3">
        <span className="text-lg font-semibold">{label}</span>
        {children}
      </div>
      <span aria-hidden="true" className="mt-auto pt-2 text-sm font-medium">
        Continue →
      </span>
    </Link>
  );
}
