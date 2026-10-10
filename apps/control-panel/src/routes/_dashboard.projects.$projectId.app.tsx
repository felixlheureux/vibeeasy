import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/projects/$projectId/app")({
  // ProjectSelection withholds this outlet until session and Project access are
  // confirmed. The old bookmark never mounts a viewer of its own.
  component: function WorkingBookmark() {
    const { projectId } = Route.useParams();
    return (
      <Navigate
        to="/projects/$projectId"
        params={{ projectId }}
        search={{ app: "working" }}
        hash=""
        replace
      />
    );
  },
});
