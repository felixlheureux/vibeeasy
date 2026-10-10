import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { contentVariants } from "@/components/shell/content";
import { buttonVariants } from "@/components/ui/button";

export function AccountSettings() {
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <div className={`${contentVariants({ width: "form" })} pb-8`}>
      <nav
        aria-label="Account settings"
        className="flex flex-wrap gap-1 border-b pb-3"
      >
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
