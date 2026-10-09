import type {
  ProjectCreationTemplate,
  ProjectCreationTemplateKey,
} from "@vibeeasy/contracts";

type Presentation = Pick<
  ProjectCreationTemplate,
  "name" | "description" | "best_for" | "technical_details" | "coming_later"
>;

// Copy describes the published starter. PostgreSQL owns eligibility and capabilities.
export const PROJECT_CREATION_PRESENTATION: Readonly<
  Record<ProjectCreationTemplateKey, Presentation>
> = {
  app: {
    name: "App",
    description: "Full application with a database and user accounts.",
    best_for:
      "Business tools, shared data, forms and larger interactive products.",
    technical_details:
      "React, Vite and Hono, with Drizzle database access and Better Auth. Users register and sign in through the application; baseline signup is open.",
    coming_later: [],
  },
  basic: {
    name: "Basic",
    description: "Lightweight interactive application.",
    best_for: "Calculators, utilities, demos and small interactive tools.",
    technical_details:
      "React, Vite and Hono. Database persistence is optional; user accounts are not included.",
    coming_later: [],
  },
  website: {
    name: "Website",
    description: "Public website with search-friendly pages.",
    best_for: "Portfolios, marketing, content sites and SEO-focused pages.",
    technical_details:
      "Astro with static pages and on-demand Hono endpoints. Database persistence is optional; user accounts are not included.",
    coming_later: [],
  },
  game: {
    name: "Game",
    description: "2D browser game with keyboard and touch controls.",
    best_for: "Arcade, platformer, top-down and puzzle games.",
    technical_details:
      "Phaser, Vite and Hono. Database persistence is optional; user accounts are not included.",
    coming_later: ["Multiplayer"],
  },
};
