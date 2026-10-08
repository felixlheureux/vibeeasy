import { useIsFetching, useQuery } from "@tanstack/react-query";
import type { ProjectAccountTarget } from "@vibeeasy/contracts";
import { Separator } from "@/components/ui/separator";
import { accountQuery } from "@/features/account/queries";
import { ApiFailure, HttpFailure } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { projectAccountsQuery, projectQuery } from "../queries";
import { AccountCredentials } from "./account-credentials";
import { ReadError } from "./read-error";

const reasons = {
  accounts_disabled: "This app does not support managed accounts.",
  database_absent: "This app needs a database before accounts can be created.",
  not_released: "No Live app has been released yet.",
  not_ready:
    "Working is stopped or not ready. Open the Working app before creating an account.",
  target_mismatch: "The app changed. Refresh account status before continuing.",
  application_unavailable:
    "The app is unavailable. Check it before continuing.",
  outcome_unknown:
    "Account status could not be confirmed. Check status before continuing.",
} as const;

export function ProjectAccountsSettings({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const checkingIdentity = useIsFetching({
    queryKey: queryKeys.identity(),
    exact: true,
  });
  const project = useQuery(projectQuery(scope.accountScope, projectId));
  const account = useQuery(accountQuery(scope.accountScope));
  // The shell may survive a background identity read; credentials must not.
  if (checkingIdentity) return <p role="status">Checking your session…</p>;
  return (
    <section aria-labelledby="accounts-heading" className="max-w-2xl space-y-4">
      <h2 id="accounts-heading" className="text-lg font-semibold">
        Accounts
      </h2>
      <p className="text-sm text-muted-foreground">
        Create or reset the first account for each version of your app. App
        accounts are separate from your VibeEasy account.
      </p>
      {(["working", "live"] as const).map((target) => (
        <AccountTarget
          key={`${scope.accountScope}:${projectId}:${target}`}
          projectId={projectId}
          target={target}
          archived={Boolean(project.data?.archived_at)}
          email={account.data?.email ?? ""}
        />
      ))}
    </section>
  );
}

function AccountTarget({
  projectId,
  target,
  archived,
  email,
}: {
  projectId: string;
  target: ProjectAccountTarget;
  archived: boolean;
  email: string;
}) {
  const scope = useAccountScope();
  const status = useQuery(
    projectAccountsQuery(scope.accountScope, projectId, target),
  );
  const errorStatus =
    status.error instanceof ApiFailure
      ? status.error.problem.status
      : status.error instanceof HttpFailure
        ? status.error.status
        : undefined;
  const lostAccess =
    errorStatus === 401 || errorStatus === 403 || errorStatus === 404;
  const label = target === "working" ? "Working · Private" : "Live · Public";
  return (
    <section
      aria-labelledby={`${target}-accounts-heading`}
      className="space-y-3"
    >
      <Separator />
      <h3 id={`${target}-accounts-heading`} className="font-medium">
        {label}
      </h3>
      {status.isError && (
        <ReadError
          error={status.error}
          resource="App accounts"
          retry={() => void status.refetch()}
        />
      )}
      {!status.data && !status.isError && (
        <p role="status">Checking account status…</p>
      )}
      {archived ? (
        <p>Archived Projects cannot manage accounts.</p>
      ) : (
        status.data &&
        !lostAccess && (
          <>
            <p className="text-sm break-words">
              {status.data.state === "created"
                ? `First account: ${status.data.email ?? "Created"}`
                : status.data.state === "available"
                  ? target === "working"
                    ? "No users yet. Create the first account for this app."
                    : "No Live user created."
                  : status.data.reason === "not_ready" && target === "live"
                    ? "The current Live app is not ready. Check its release before creating an account."
                    : reasons[status.data.reason ?? "outcome_unknown"]}
            </p>
            <AccountCredentials
              projectId={projectId}
              target={target}
              status={status.data}
              disabled={status.isError}
              email={email}
              inspect={async () => {
                const result = await status.refetch({ throwOnError: true });
                return result.data;
              }}
            />
          </>
        )
      )}
    </section>
  );
}
