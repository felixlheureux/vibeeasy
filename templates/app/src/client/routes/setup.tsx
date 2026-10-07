import { createFileRoute, Link } from "@tanstack/react-router";
export const Route = createFileRoute("/setup")({
  component: () => (
    <section className="space-y-4">
      <h1 className="text-3xl font-semibold">Account setup</h1>
      <p>
        First-account setup is not available yet. Contact the application owner.
      </p>
      <Link to="/login">Back to sign in</Link>
    </section>
  ),
});
