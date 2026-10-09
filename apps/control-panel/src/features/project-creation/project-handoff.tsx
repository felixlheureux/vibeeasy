import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { CopyBlock } from "@/features/getting-started/copy-block";
import { buildProjectPrompt } from "@/features/getting-started/project-prompt";
import { ReadError } from "@/features/projects/components/read-error";
import { projectQuery } from "@/features/projects/queries";
import { useAccountScope } from "@/lib/query/scope";
import { useProjectHandoff } from "./handoff-scope";

/** Product identity comes from the existing authorized Query, private text from memory. */
export function ProjectHandoff({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const project = useQuery(projectQuery(scope.accountScope, projectId));
  const handoff = useProjectHandoff().read(projectId);
  if (!project.isSuccess) return null;
  return (
    <section className="space-y-4" aria-label="Assistant handoff">
      {handoff && (
        <p role="status">Project created. Continue with your assistant.</p>
      )}
      <h2 className="text-lg font-semibold">Build with your assistant</h2>
      <p className="text-sm text-muted-foreground">
        Paste this prompt into your connected assistant to start building. Your
        assistant will inspect the existing Project and starter first.
      </p>
      <CopyBlock
        value={buildProjectPrompt({
          name: project.data.name,
          idea: handoff?.idea,
        })}
        title="Assistant handoff prompt"
        label="Copy prompt"
      />
      <Link to="/guide" className={buttonVariants({ variant: "outline" })}>
        Guide
      </Link>
    </section>
  );
}

/** A legacy bookmark is only a selector: authorize before redirecting, never claim creation. */
export function LegacyProjectHandoff({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const navigate = useNavigate();
  const project = useQuery(projectQuery(scope.accountScope, projectId));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!project.isSuccess || !scope.isCurrent()) return;
    let live = true;
    void navigate({
      to: "/projects/$projectId",
      params: { projectId },
      search: {},
      replace: true,
    })
      .then(() => {
        if (live && scope.isCurrent()) setFailed(true);
      })
      .catch(() => {
        if (live && scope.isCurrent()) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [project.isSuccess, projectId, navigate, scope]);
  if (project.isError)
    return (
      <ReadError
        error={project.error}
        resource="Projects"
        retry={() => void project.refetch()}
      />
    );
  return (
    <section className="space-y-4 px-4">
      <p role="status">
        {failed
          ? "Project could not be opened. Use the link to continue."
          : "Loading Project…"}
      </p>
      {project.isSuccess && (
        <Link
          to="/projects/$projectId"
          params={{ projectId }}
          search={{}}
          className="underline"
        >
          Open existing Project
        </Link>
      )}
    </section>
  );
}
