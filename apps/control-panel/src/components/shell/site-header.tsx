import { Link } from "@tanstack/react-router";
import { MenuIcon, UserRoundIcon } from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function SiteHeader({
  navigation,
  accountActions,
  pathname,
}: {
  navigation: ReactNode;
  accountActions: ReactNode;
  pathname: string;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  // Popup returnFocus selects the first tabbable descendant of a non-tabbable
  // target. Route changes instead focus the content itself after modal teardown.
  const currentPath = useRef(pathname);
  useLayoutEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);
  const mobileRoute = useRef(pathname);
  const accountRoute = useRef(pathname);
  useEffect(() => {
    if (mobileRoute.current === pathname && accountRoute.current === pathname)
      return;
    setMobileOpen(false);
    setAccountOpen(false);
  }, [pathname]);
  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b bg-background px-4 lg:px-6">
      <Link
        to="/"
        search={{}}
        aria-label="VibeEasy Projects"
        className="shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Brand />
      </Link>
      <nav
        aria-label="Global navigation"
        className="hidden items-center gap-1 md:flex"
      >
        {navigation}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <Sheet
          open={mobileOpen}
          onOpenChangeComplete={(open) => {
            if (!open && mobileRoute.current !== currentPath.current)
              document.getElementById("main")?.focus();
          }}
          onOpenChange={(open) => {
            if (open) mobileRoute.current = pathname;
            setMobileOpen(open);
          }}
        >
          <SheetTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="md:hidden"
                aria-label="Open navigation"
              />
            }
          >
            <MenuIcon aria-hidden="true" />
          </SheetTrigger>
          <SheetContent
            side="top"
            finalFocus={() => mobileRoute.current === currentPath.current}
          >
            <SheetHeader>
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <nav
              aria-label="Global navigation"
              className="flex flex-col gap-1 px-4 pb-4"
            >
              {navigation}
            </nav>
          </SheetContent>
        </Sheet>
        <DropdownMenu
          open={accountOpen}
          onOpenChangeComplete={(open) => {
            if (!open && accountRoute.current !== currentPath.current)
              document.getElementById("main")?.focus();
          }}
          onOpenChange={(open) => {
            if (open) accountRoute.current = pathname;
            setAccountOpen(open);
          }}
        >
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
            <UserRoundIcon aria-hidden="true" />
            Account
          </DropdownMenuTrigger>
          <DropdownMenuContent
            // Preserve pending/unknown sign-out state when utilities close.
            keepMounted
            align="end"
            className="w-48"
            finalFocus={() => accountRoute.current === currentPath.current}
          >
            {accountActions}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
