import type { ComponentProps } from "react";

/** Replace this placeholder mark when the application gets its own identity. */
export function AppLogo(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" {...props}>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" />
      <path d="M10 22V10h12v5h-7v7h-5Z" className="fill-background" />
    </svg>
  );
}
