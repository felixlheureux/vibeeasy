import { useQueryClient } from "@tanstack/react-query";
import { LogOutIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { MutationOutcomeUnknown } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import { SessionRequired, signOut } from "../api";
import { inspectSessionChange } from "../session-change";

export function SignOutButton({ menu = false }: { menu?: boolean }) {
  const client = useQueryClient();
  const inFlight = useRef(false);
  const [state, setState] = useState<"idle" | "pending" | "unknown" | "failed">(
    "idle",
  );
  async function submit() {
    if (inFlight.current) return;
    inFlight.current = true;
    const inspectOnly = state === "unknown";
    let needsInspection = inspectOnly;
    setState("pending");
    try {
      if (!inspectOnly) {
        try {
          await signOut();
        } catch (error) {
          if (!(error instanceof MutationOutcomeUnknown)) throw error;
          needsInspection = true;
          await inspectSessionChange(client);
          setState("failed");
          return;
        }
        // Acknowledged revocation suspends private rendering immediately.
        needsInspection = true;
        await client.resetQueries({ queryKey: queryKeys.identity() });
      }
      await inspectSessionChange(client);
      setState("failed");
    } catch (error) {
      if (!(error instanceof SessionRequired))
        setState(
          needsInspection || error instanceof MutationOutcomeUnknown
            ? "unknown"
            : "failed",
        );
    } finally {
      inFlight.current = false;
    }
  }
  const content = (
    <>
      <LogOutIcon aria-hidden="true" />
      <span>
        {state === "pending"
          ? "Signing out…"
          : state === "unknown"
            ? "Check session"
            : "Sign out"}
      </span>
    </>
  );
  return (
    <>
      {menu ? (
        <DropdownMenuItem
          disabled={state === "pending"}
          closeOnClick={false}
          onClick={() => void submit()}
        >
          {content}
        </DropdownMenuItem>
      ) : (
        <Button
          type="button"
          variant="ghost"
          disabled={state === "pending"}
          onClick={() => void submit()}
        >
          {content}
        </Button>
      )}
      {(state === "unknown" || state === "failed") && (
        <p role="alert">
          {state === "unknown"
            ? "Sign-out could not be confirmed. Check your session."
            : "Sign-out unavailable. Try again."}
        </p>
      )}
    </>
  );
}
