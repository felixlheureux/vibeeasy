import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "./client";

const SessionContext = createContext<ReturnType<
  typeof authClient.useSession
> | null>(null);
export const SessionProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const session = authClient.useSession();
  return (
    <SessionContext.Provider value={session}>
      {children}
    </SessionContext.Provider>
  );
};
export function useAppSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("SessionProvider is required");
  return session;
}
export function Logout() {
  const session = useAppSession();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!session.data || session.isPending || session.error) return null;
  return (
    <div className="ml-auto flex items-center gap-3">
      {failed && <p role="alert">Could not confirm sign out. Try again.</p>}
      <Button
        variant="secondary"
        disabled={pending}
        onClick={async () => {
          if (pending) return;
          setPending(true);
          setFailed(false);
          // Cancel in-flight reads before removing private cached data.
          await queryClient.cancelQueries();
          queryClient.clear();
          try {
            const result = await authClient.signOut();
            if (result.error) setFailed(true);
          } catch {
            setFailed(true);
          } finally {
            await session.refetch();
            setPending(false);
          }
        }}
      >
        {pending ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
