import { buildPreviewHost } from "@vibeeasy/contracts";
import { ContractFailure } from "@/lib/api/client";
import { previewCoordinates } from "@/lib/env";

/** Static pending UI only: never put a Project or signed capability in this document. */
export function showPreviewLoading(tab: Window): void {
  const page = tab.document;
  page.title = "Opening preview · VibeEasy";
  page.documentElement.lang = "en";
  document
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
    .forEach((sheet) => {
      if (new URL(sheet.href).origin === window.location.origin)
        page.head.append(sheet.cloneNode());
    });
  page.body.className = "bg-background font-sans text-foreground";
  const main = page.createElement("main");
  main.className = "mx-auto max-w-lg space-y-4 p-6";
  const heading = page.createElement("h1");
  heading.className = "text-2xl font-semibold";
  heading.textContent = "Opening your preview…";
  const status = page.createElement("p");
  status.setAttribute("role", "status");
  status.textContent =
    "Checking development availability and opening fresh preview access.";
  const help = page.createElement("p");
  help.className = "text-sm text-muted-foreground";
  help.textContent =
    "Your preview will open here automatically. Keep the VibeEasy dashboard open while it opens.";
  main.append(heading, status, help);
  page.body.replaceChildren(main);
}

/** Validate only the navigation envelope; never decode or rewrite the signed token. */
export function previewNavigationUrl(raw: string, projectId: string): string {
  try {
    const prefix = previewCoordinates.prefix;
    if (prefix !== "prj-" && prefix !== "project-") throw new ContractFailure();
    const url = new URL(raw);
    const host = buildPreviewHost(
      projectId,
      previewCoordinates.baseHost,
      prefix,
    );
    if (
      url.protocol !== "https:" ||
      url.hostname !== host ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/s\/[A-Za-z0-9_.-]+$/.test(url.pathname) ||
      raw !== url.href
    )
      throw new ContractFailure();
    return raw;
  } catch {
    throw new ContractFailure();
  }
}
