import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ReadError } from "@/features/projects/components/read-error";
import { projectQuery } from "@/features/projects/queries";
import { useAccountScope } from "@/lib/query/scope";
import { useProjectHandoff } from "./handoff-scope";

/** Only a real in-memory creation receipt may acknowledge creation. */
export function ProjectHandoff({ projectId }: { projectId: string }) {
  const handoff = useProjectHandoff().read(projectId);
  return handoff ? (
    <p role="status">Project created. Continue with your assistant.</p>
  ) : null;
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
