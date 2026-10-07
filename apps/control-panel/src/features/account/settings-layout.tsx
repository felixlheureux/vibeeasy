import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";

export function AccountSettings() {
  const appearance = useLocation({
    select: (location) => location.pathname === "/account/appearance",
  });
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-8 lg:px-6">
      <nav aria-label="Account settings" className="flex gap-1">
        <Link
          to="/account"
          activeOptions={{ exact: true }}
          className={buttonVariants({
            variant: appearance ? "ghost" : "secondary",
            size: "sm",
          })}
          aria-current={!appearance ? "page" : undefined}
        >
          Account
        </Link>
        <Link
          to="/account/appearance"
          className={buttonVariants({
            variant: appearance ? "secondary" : "ghost",
            size: "sm",
          })}
          aria-current={appearance ? "page" : undefined}
        >
          Appearance
        </Link>
      </nav>
      <Outlet />
    </div>
  );
}
