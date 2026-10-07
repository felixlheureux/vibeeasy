import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";

export function AccountSettings() {
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-8 lg:px-6">
      <nav aria-label="Account settings" className="flex gap-1">
        {(
          [
            ["/account", "Account"],
            ["/account/security", "Security"],
            ["/account/appearance", "Appearance"],
          ] as const
        ).map(([to, label]) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true }}
            className={`${buttonVariants({
              variant: pathname === to ? "secondary" : "ghost",
              size: "sm",
            })} aria-[current=page]:underline underline-offset-4`}
            aria-current={pathname === to ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
