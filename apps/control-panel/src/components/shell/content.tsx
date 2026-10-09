import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

// The shell owns the wide canvas; page owners select padding and reading width.
export const contentVariants = cva("min-w-0 space-y-6", {
  variants: {
    width: {
      wide: "w-full px-4 lg:px-6",
      reading: "mx-auto w-full max-w-3xl px-4 lg:px-6",
      form: "mx-auto w-full max-w-2xl px-4 lg:px-6",
    },
  },
  defaultVariants: { width: "wide" },
});

export const panelVariants = cva("min-w-0 rounded-lg border", {
  variants: {
    treatment: {
      surface: "space-y-5 bg-card text-card-foreground p-4 sm:p-6",
      empty: "space-y-3 border-dashed p-6 text-center sm:py-8",
    },
  },
  defaultVariants: { treatment: "surface" },
});

/** Callers own heading level, refs, labels and all feature state. */
export function SectionHeader({
  heading,
  actions,
  children,
  className,
  ...props
}: ComponentProps<"header"> & {
  heading: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={cn("space-y-2", className)} {...props}>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
          {heading}
        </div>
        {actions && (
          <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
        )}
      </div>
      {children}
    </header>
  );
}
