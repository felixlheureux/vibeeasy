import { createFileRoute, Navigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAppSession } from "@/features/auth/session";
import { Notes } from "@/features/notes/notes";

export const Route = createFileRoute("/")({ component: ProtectedNotes });
export function ProtectedNotes() {
  const session = useAppSession();
  if (session.isPending) return <p role="status">Checking session…</p>;
  if (session.error)
    return (
      <div>
        <p role="alert">Could not check your session.</p>
        <Button onClick={() => void session.refetch()}>Try again</Button>
      </div>
    );
  if (!session.data) return <Navigate to="/login" replace />;
  return <Notes key={session.data.user.id} userId={session.data.user.id} />;
}
