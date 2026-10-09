import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFailure, HttpFailure } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { accountQuery } from "./queries";

export function AccountPage() {
  const { accountScope } = useAccountScope();
  const client = useQueryClient();
  const account = useQuery(accountQuery(accountScope));
  const expired =
    (account.error instanceof HttpFailure && account.error.status === 401) ||
    (account.error instanceof ApiFailure &&
      account.error.problem.code === "auth.required");
  useEffect(() => {
    if (expired)
      void client.invalidateQueries({ queryKey: queryKeys.identity() });
  }, [expired, client]);
  return (
    <section aria-labelledby="account-email-title" className={panelVariants()}>
      <SectionHeader
        heading={
          <h2 id="account-email-title" className="text-base font-semibold">
            Email
          </h2>
        }
      >
        <p className="text-sm text-muted-foreground">
          You use this email to sign in to VibeEasy. It cannot be changed here.
        </p>
      </SectionHeader>
      {expired ? (
        <p role="status" className="text-sm">
          Checking your session…
        </p>
      ) : account.isPending ? (
        <div className="min-w-0" role="status" aria-label="Loading account">
          <Skeleton className="h-5 w-56 max-w-full" />
        </div>
      ) : account.isError ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm">
            Your account could not be loaded. Try again.
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={account.isFetching}
            onClick={() => void account.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : (
        <p className="break-all text-sm">{account.data.email}</p>
      )}
    </section>
  );
}
