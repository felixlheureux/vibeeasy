import { useMatches } from "@tanstack/react-router";
import type { ProjectId } from "@vibeeasy/contracts";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAccountScope } from "@/lib/query/scope";

interface Handoff {
  readonly projectId: ProjectId;
  readonly idea: string;
}
interface HandoffScope {
  publish(record: Handoff): void;
  read(projectId: string): Handoff | null;
  clear(): void;
}
const Context = createContext<HandoffScope | null>(null);

/** One private record for a contiguous Project session; never serialized. */
export function ProjectHandoffProvider({ children }: { children: ReactNode }) {
  const scope = useAccountScope();
  // Committed route matches, rather than the early history location, own lifetime.
  // During pending navigation the source page can still be mounted.
  const destination = useMatches({
    select: (matches) => {
      const project = matches.find(
        (match) => match.routeId === "/_dashboard/projects/$projectId",
      );
      if (project) return project.params.projectId;
      return matches.some(
        (match) => match.routeId === "/_dashboard/projects/new",
      )
        ? "new"
        : null;
    },
  });
  const [record, setRecord] = useState<Handoff | null>(null);
  const previousDestination = useRef(destination);
  const inProject = record !== null && destination === record.projectId;
  useEffect(() => {
    // Publishing at the creation origin is allowed until the first transition.
    // Returning to creation, leaving for Guide, or selecting another Project ends it.
    if (
      record &&
      !inProject &&
      !(destination === "new" && previousDestination.current === destination)
    ) {
      setRecord(null);
    }
    previousDestination.current = destination;
  }, [destination, record, inProject]);
  return (
    <Context.Provider
      value={{
        publish: (next) => {
          if (scope.isCurrent()) setRecord(next);
        },
        read: (id) =>
          scope.isCurrent() && inProject && record?.projectId === id
            ? record
            : null,
        clear: () => setRecord(null),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useProjectHandoff() {
  const value = useContext(Context);
  if (!value) throw new Error("Project handoff scope is unavailable");
  return value;
}
