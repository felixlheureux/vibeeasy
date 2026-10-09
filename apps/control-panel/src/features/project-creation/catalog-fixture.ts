import { ProjectCreationCatalogSchema } from "@vibeeasy/contracts";

export const creationCatalogFixture = ProjectCreationCatalogSchema.parse({
  templates: ["app", "basic", "website", "game"].map((key) => ({
    key,
    name: key[0]?.toUpperCase() + key.slice(1),
    description: `Build with ${key}.`,
    best_for: "Your next idea.",
    technical_details: "Technical starter description.",
    database: {
      available: true,
      required: key === "app",
      default_enabled: key === "app",
    },
    accounts: {
      available: key === "app",
      required: key === "app",
      default_enabled: key === "app",
      public_signup_default: key === "app" ? "open" : null,
    },
    coming_later: key === "game" ? ["Multiplayer"] : [],
  })),
});
