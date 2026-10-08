import { Button as ButtonPrimitive } from "@base-ui/react/button";

// Source-owned Base UI primitive; change these styles to fit the product.
export function Button({ className = "", ...props }: ButtonPrimitive.Props) {
  return (
    <ButtonPrimitive
      className={(state) =>
        `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring disabled:opacity-50 ${typeof className === "function" ? className(state) : className}`
      }
      {...props}
    />
  );
}
