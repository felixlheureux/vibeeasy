import type { ReactNode } from "react";

/** Safe fallback copy and actions are chosen by the owning boundary. No providers. */
export function RecoveryContent({
  heading,
  description,
  actions,
  level = 1,
}: {
  heading: string;
  description: string;
  actions?: ReactNode;
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <section className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
      <div className="space-y-2">
        <Heading className="text-xl font-semibold tracking-tight sm:text-2xl">
          {heading}
        </Heading>
        <p
          className="text-sm leading-relaxed text-muted-foreground"
          role="alert"
        >
          {description}
        </p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-3">{actions}</div>
      )}
    </section>
  );
}
