import { cva } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";
import { Badge } from "./badge";

const statusTones = {
  success:
    "bg-status-success text-status-success-foreground border-status-success-border",
  warning:
    "bg-status-warning text-status-warning-foreground border-status-warning-border",
  danger:
    "bg-status-danger text-status-danger-foreground border-status-danger-border",
  information:
    "bg-status-information text-status-information-foreground border-status-information-border",
  neutral:
    "bg-status-neutral text-status-neutral-foreground border-status-neutral-border",
} as const;

export type StatusTone = keyof typeof statusTones;

const statusBadgeVariants = cva(
  "h-auto min-h-5 min-w-0 max-w-full shrink whitespace-normal break-words overflow-visible text-center",
  { variants: { tone: statusTones } },
);

// Static status text is not a live region; consumers own change announcements.
export function StatusBadge({
  tone,
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  tone: StatusTone;
  label: string;
}) {
  return (
    <Badge
      {...props}
      data-slot="status-badge"
      data-tone={tone}
      variant="outline"
      className={cn(statusBadgeVariants({ tone }), className)}
    >
      {label}
    </Badge>
  );
}
