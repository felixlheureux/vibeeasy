import { createFileRoute } from "@tanstack/react-router";
import { SearchProjectsInputSchema } from "@vibeeasy/contracts";
import { z } from "zod";
import { ShellPage } from "@/components/shell/page";
import { SessionView } from "@/features/auth/components/session-view";
import { ProjectsPage } from "@/features/projects/components/projects-page";

const searchSchema = z.object({
  login: z.enum(["failed"]).optional(),
  q: z
    .string()
    .refine(
      (value) =>
        !value.trim() ||
        SearchProjectsInputSchema.shape.query.safeParse(value).success,
    )
    .optional(),
  archived: z.boolean().optional(),
});

export const Route = createFileRoute("/")({
  validateSearch: (search) => searchSchema.parse(search),
  component: function Home() {
    const { login, q = "", archived = true } = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <ShellPage>
        <SessionView loginFailed={login === "failed"}>
          <ProjectsPage
            query={q}
            archived={archived}
            onSearch={(value) =>
              void navigate({ search: { q: value, archived } })
            }
            onArchived={() =>
              void navigate({ search: { q, archived: !archived } })
            }
          />
        </SessionView>
      </ShellPage>
    );
  },
});
