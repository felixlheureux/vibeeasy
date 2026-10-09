import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ProjectResource } from "@vibeeasy/contracts";
import { useEffect, useRef } from "react";
import { contentVariants } from "@/components/shell/content";
import { buttonVariants } from "@/components/ui/button";
import { CopyBlock } from "@/features/getting-started/copy-block";
import { buildProjectPrompt } from "@/features/getting-started/project-prompt";
import { ReadError } from "@/features/projects/components/read-error";
import { projectQuery } from "@/features/projects/queries";
import { useAccountScope } from "@/lib/query/scope";

export function ProjectHandoff({
  project,
  starter,
  idea,
}: {
  project: ProjectResource;
  starter?: string | undefined;
  idea?: string | undefined;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className={contentVariants({ width: "form" })}>
      <h1
        id="page-title"
        ref={heading}
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        Project created
      </h1>
      <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-lg border p-4 text-sm">
        <dt>Project</dt>
        <dd className="break-words">{project.name}</dd>
        {starter && (
          <>
            <dt>Starter</dt>
            <dd>{starter}</dd>
          </>
        )}
        <dt>Database</dt>
        <dd>{project.database_enabled ? "On" : "Off"}</dd>
      </dl>
      <p className="text-sm text-muted-foreground">
        Paste this prompt into your connected assistant to start building. Your
        assistant will inspect the existing Project and starter first.
      </p>
      <CopyBlock
        value={buildProjectPrompt({ name: project.name, idea })}
        title="Assistant handoff prompt"
        label="Copy prompt"
      />
      <div className="flex flex-wrap gap-2">
        <Link
          to="/projects/$projectId"
          params={{ projectId: project.id }}
          className={buttonVariants()}
        >
          Open Project
        </Link>
        <Link to="/guide" className={buttonVariants({ variant: "outline" })}>
          Guide
        </Link>
      </div>
    </section>
  );
}

/** Refresh reads authorized durable identity; it never replays creation or restores idea. */
export function RefreshedProjectHandoff({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const project = useQuery(projectQuery(scope.accountScope, projectId));
  if (project.isPending)
    return (
      <p role="status" className="px-4">
        Loading Project…
      </p>
    );
  if (project.isError)
    return (
      <ReadError
        error={project.error}
        resource="Projects"
        retry={() => void project.refetch()}
      />
    );
  return <ProjectHandoff project={project.data} />;
}
