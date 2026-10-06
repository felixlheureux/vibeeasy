import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";

export function DashboardShell(props: {
  navigation: ReactNode;
  accountActions: ReactNode;
  header: ReactNode;
  pathname: string;
  children: ReactNode;
  navigationEffects: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh min-w-0 flex-col bg-card">
      {props.navigationEffects}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-2"
      >
        Skip to content
      </a>
      <SiteHeader
        navigation={props.navigation}
        accountActions={props.accountActions}
        pathname={props.pathname}
      />
      <div className="border-b px-4 py-2 lg:px-6">{props.header}</div>
      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
        <div className="@container/main flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 py-4 md:gap-6 md:py-6">
            {props.children}
          </div>
        </div>
      </main>
    </div>
  );
}
