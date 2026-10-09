import { MenuIcon, UserRoundIcon } from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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

// Route focus runs before a popup finishes closing. Its later completion must
// respect a user who has already moved into another control on the new page.
function finishRouteFocus(
  popup: HTMLElement | null,
  trigger: HTMLElement | null,
) {
  const focused = document.activeElement;
  if (
    focused === document.body ||
    focused === trigger ||
    (focused && popup?.contains(focused))
  )
    document.getElementById("main")?.focus();
}

export function SiteHeader({
  home,
  navigation,
  accountActions,
  pathname,
}: {
  home: ReactNode;
  navigation: ReactNode;
  accountActions: ReactNode;
  pathname: string;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const homeContainer = useRef<HTMLDivElement | null>(null);
  const accountTrigger = useRef<HTMLButtonElement | null>(null);
  const accountPopup = useRef<HTMLDivElement | null>(null);
  const mobileTrigger = useRef<HTMLButtonElement | null>(null);
  const mobilePopup = useRef<HTMLDivElement | null>(null);
  // Popup returnFocus selects the first tabbable descendant of a non-tabbable
  // target. Route changes instead focus the content itself after modal teardown.
  const currentPath = useRef(pathname);
  useLayoutEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);
  const mobileRoute = useRef(pathname);
  const accountRoute = useRef(pathname);
  const accountEscape = useRef(false);
  useEffect(() => {
    if (mobileRoute.current === pathname && accountRoute.current === pathname)
      return;
    setMobileOpen(false);
    setAccountOpen(false);
  }, [pathname]);
  return (
    <header className="shrink-0 border-b bg-sidebar text-sidebar-foreground md:fixed md:inset-y-0 md:left-0 md:z-40 md:w-(--dashboard-rail-width) md:overflow-y-auto md:border-r md:border-b-0">
      <div className="flex h-14 items-center gap-2 px-4 md:h-auto md:min-h-full md:flex-col md:gap-4 md:px-2 md:py-3">
        <div ref={homeContainer}>{home}</div>
        <nav
          aria-label="Global navigation"
          className="hidden w-full flex-col gap-2 md:flex"
        >
          {navigation}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:mt-auto md:ml-0">
          <Sheet
            open={mobileOpen}
            onOpenChangeComplete={(open) => {
              if (!open && mobileRoute.current !== currentPath.current)
                finishRouteFocus(mobilePopup.current, mobileTrigger.current);
            }}
            onOpenChange={(open) => {
              if (open) mobileRoute.current = pathname;
              setMobileOpen(open);
            }}
          >
            <SheetTrigger
              ref={mobileTrigger}
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-11 md:hidden"
                  aria-label="Open navigation"
                />
              }
            >
              <MenuIcon aria-hidden="true" />
            </SheetTrigger>
            <SheetContent
              ref={mobilePopup}
              side="top"
              className="max-h-dvh overflow-y-auto"
              finalFocus={() => {
                if (mobileRoute.current !== currentPath.current) return false;
                // An already-open Sheet may span a resize. Return to a visible
                // home link when its mobile trigger is now hidden by CSS.
                return mobileTrigger.current?.getClientRects().length
                  ? mobileTrigger.current
                  : homeContainer.current?.querySelector("a");
              }}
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
                finishRouteFocus(accountPopup.current, accountTrigger.current);
              else if (!open && accountEscape.current) {
                // A retained popup can close during its opening animation.
                // Restore Escape focus after teardown, without taking focus
                // from a control the user has already reached elsewhere.
                const focused = document.activeElement;
                if (
                  focused === document.body ||
                  (focused && accountPopup.current?.contains(focused))
                )
                  accountTrigger.current?.focus();
              }
            }}
            onOpenChange={(open, details) => {
              accountEscape.current = !open && details.reason === "escape-key";
              if (open) accountRoute.current = pathname;
              setAccountOpen(open);
            }}
          >
            <DropdownMenuTrigger
              ref={accountTrigger}
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label="Account"
                />
              }
            >
              <UserRoundIcon aria-hidden="true" className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              ref={accountPopup}
              // Preserve pending/unknown sign-out state when utilities close.
              keepMounted
              side="right"
              align="end"
              className="w-48"
              finalFocus={() =>
                accountRoute.current === currentPath.current
                  ? accountTrigger.current
                  : false
              }
            >
              {accountActions}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
