import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";

export function DashboardShell(props: {
  home: ReactNode;
  navigation: ReactNode;
  accountActions: ReactNode;
  header: ReactNode;
  pathname: string;
  children: ReactNode;
  navigationEffects: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh min-w-0 flex-col bg-card [--dashboard-rail-width:5rem] md:pl-(--dashboard-rail-width)">
      {props.navigationEffects}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-2"
      >
        Skip to content
      </a>
      <SiteHeader
        home={props.home}
        navigation={props.navigation}
        accountActions={props.accountActions}
        pathname={props.pathname}
      />
      <div className="border-b">
        <div className="mx-auto w-full max-w-7xl px-4 py-2 lg:px-6">
          {props.header}
        </div>
      </div>
      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
        <div className="@container/main flex min-w-0 flex-1 flex-col gap-2">
          <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-4 py-4 md:gap-6 md:py-6">
            {props.children}
          </div>
        </div>
      </main>
    </div>
  );
}
