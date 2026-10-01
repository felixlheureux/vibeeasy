import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useAccountScope } from "@/lib/query/scope";
import { projectQuery } from "../queries";
import { ReadError } from "./read-error";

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
            This Project is selected. Continue working with your connected AI
            assistant.
          </p>
          {result.data.archived_at && <p>This Project is archived.</p>}
        </>
      )}
    </div>
  );
}
