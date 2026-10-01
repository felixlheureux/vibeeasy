import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAccountScope } from "@/lib/query/scope";
import { projectQuery, workspaceQuery } from "../queries";
import { PreviewOpen } from "./preview-open";
import { ReadError } from "./read-error";

function Development({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const result = useQuery(workspaceQuery(scope.accountScope, projectId));
  const status = result.data?.workspace.status;
  const copy =
    status === "ready"
      ? "Development workspace is ready."
      : status === "cold"
        ? "Development workspace is asleep. Open Preview to start it."
        : status === "stopped"
          ? "Development workspace is stopped. Open Preview to start it."
          : "Development status is unavailable. Refresh or ask your assistant to inspect it.";
  return (
    <section className="space-y-3" aria-label="Development">
      <h2 className="text-xl font-semibold">Development</h2>
      {result.isPending ? (
        <p role="status">Loading development status…</p>
      ) : (
        <p>{copy}</p>
      )}
      {result.isError && (
        <ReadError
          resource="Development status"
          error={result.error}
          retry={() => void result.refetch()}
        />
      )}
      <Button
        variant="outline"
        type="button"
        disabled={result.isFetching}
        onClick={() => void result.refetch()}
      >
        Refresh development status
      </Button>
      {result.isFetching && !result.isPending && (
        <p role="status">Refreshing development status…</p>
      )}
      <PreviewOpen projectId={projectId} />
    </section>
  );
}

export function ProjectSelection({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const result = useQuery(projectQuery(scope.accountScope, projectId));
  return (
    <div className="space-y-4">
      <Link to="/" search={{}}>
        All Projects
      </Link>
      {result.isPending ? (
        <p role="status">Loading Project…</p>
      ) : result.isError ? (
        <ReadError error={result.error} retry={() => void result.refetch()} />
      ) : (
        <>
          <h1 className="break-words text-2xl font-semibold">
            {result.data.name}
          </h1>
          <p>
            Continue working with your connected AI assistant. Preview changes
            are development work; ask your assistant to save a checkpoint for
            durable progress.
          </p>
          <Button
            variant="outline"
            type="button"
            disabled={result.isFetching}
            onClick={() => void result.refetch()}
          >
            Refresh Project
          </Button>
          <Development
            key={`${scope.accountScope}:${projectId}`}
            projectId={projectId}
          />
          <section className="space-y-3" aria-label="Production">
            <h2 className="text-xl font-semibold">Production</h2>
            <p>
              Production status is unavailable. A live preview does not confirm
              publication.
            </p>
          </section>
          {result.data.archived_at && <p>This Project is archived.</p>}
        </>
      )}
    </div>
  );
}
