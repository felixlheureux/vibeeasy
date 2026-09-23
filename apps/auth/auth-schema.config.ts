import { betterAuth } from "better-auth";
import { authOptions } from "./src/options.js";

// The Better Auth CLI reads this configuration only to generate its Drizzle
// schema. Runtime auth is created with actual Worker bindings in createAuth().
export const auth = betterAuth({
  ...authOptions("http://localhost:8788", "http://localhost:8787/mcp"),
  secret: "schema-generation-only-not-a-runtime-secret",
});
