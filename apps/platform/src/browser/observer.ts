import type {
  BrowserContext,
  ConsoleMessage,
  Frame,
  Page,
  Request,
  Response,
  Route,
} from "@cloudflare/playwright";
import type { QuotaPolicy, RuntimeConfig } from "@vibeeasy/config";
import {
  BROWSER_INSPECT_LIMITS,
  type BrowserInspectResult,
} from "@vibeeasy/contracts";
import { connectProjectBrowser } from "./connection.js";
import type { BrowserSessionRecord } from "./coordinator-client.js";

export type BrowserObservation = BrowserInspectResult;
export type BrowserEvent = BrowserObservation["events"][number];

export class BrowserObserverAttachError extends Error {
  constructor(
    readonly phase: string,
    cause: unknown,
  ) {
    super("Browser observer attachment failed", { cause });
  }
}

export class BoundedBrowserEvents {
  readonly epoch = crypto.randomUUID();
  private sequence = 0;
  private events: BrowserEvent[] = [];

  constructor(private readonly capacity: number) {}

  record(kind: BrowserEvent["kind"], detail: string, status?: number) {
    this.events.push({
      sequence: ++this.sequence,
      kind,
      detail: detail.slice(0, BROWSER_INSPECT_LIMITS.maxEventDetailLength),
      ...(status ? { status } : {}),
    });
    if (this.events.length > this.capacity) this.events.shift();
  }

  read(cursor: string | undefined, maxEvents: number) {
    let after = 0;
    let gap = !cursor;
    if (cursor) {
      const match = /^([0-9a-f-]{36}):([0-9]+)$/.exec(cursor);
      if (match?.[1] === this.epoch && Number(match[2]) <= this.sequence)
        after = Number(match[2]);
      else gap = true;
    }
    const oldest = this.events[0]?.sequence ?? this.sequence + 1;
    if (after < oldest - 1) gap = true;
    const available = this.events.filter((event) => event.sequence > after);
    const selected = available.slice(0, maxEvents);
    const last = selected.at(-1)?.sequence ?? (gap ? this.sequence : after);
    return {
      events: selected,
      next_cursor: `${this.epoch}:${last}`,
      gap,
      truncated: available.length > selected.length || after < oldest - 1,
    };
  }
}

/** Page-derived data is reduced before entering the event ring. */
export class BrowserObserver {
  private readonly events: BoundedBrowserEvents;
  private connection?: Awaited<
    ReturnType<typeof import("@cloudflare/playwright").connect>
  >;
  private page?: Page;
  private context?: BrowserContext;
  private routeHandler?: (route: Route) => Promise<void>;
  private pageHandler?: (page: Page) => void;
  private timer?: ReturnType<typeof setTimeout>;
  private connected = false;
  private origin?: string;
  private readonly removeListeners: Array<() => void> = [];

  constructor(
    readonly generation: string,
    private readonly observationPolicy: QuotaPolicy["observation"],
    private readonly runtimeConfig: RuntimeConfig["browser"],
  ) {
    this.events = new BoundedBrowserEvents(
      Math.min(
        observationPolicy.maxBrowserRetainedEvents,
        observationPolicy.maxBrowserConsoleEvents,
        observationPolicy.maxBrowserNetworkEvents,
      ),
    );
  }

  get active(): boolean {
    return this.connected && !!this.connection?.isConnected();
  }

  async attach(
    browser: Parameters<typeof import("@cloudflare/playwright").connect>[0],
    record: BrowserSessionRecord,
    initialNavigation = false,
  ) {
    let phase = "connect";
    let connection:
      | Awaited<ReturnType<typeof import("@cloudflare/playwright").connect>>
      | undefined;
    try {
      connection = await connectProjectBrowser(browser, record.sessionId);
      phase = "find_page";
      const contexts = connection.contexts();
      if (contexts.length !== 1) throw new Error("Browser context invalid");
      const page = contexts[0]?.pages()[0];
      if (!page) throw new Error("Browser page missing");
      const context = page.context();
      if (
        context.pages().length !== 1 ||
        (!(
          initialNavigation &&
          record.readiness === "opening" &&
          page.url() === "about:blank"
        ) &&
          new URL(page.url()).origin !== record.origin)
      )
        throw new Error("Browser page escaped preview origin");
      this.routeHandler = async (route) => {
        let permitted = false;
        try {
          permitted = new URL(route.request().url()).origin === record.origin;
        } catch {
          /* malformed URL */
        }
        if (permitted) await route.continue();
        else await route.abort().catch(() => {});
      };
      this.pageHandler = (newPage) => {
        void newPage.close().catch(() => {});
      };
      this.context = context;
      this.connection = connection;
      this.page = page;
      this.origin = record.origin;
      phase = "install_route";
      await context.route("**/*", this.routeHandler);
      phase = "attach_listeners";
      context.on("page", this.pageHandler);
      this.connected = true;
      connection.on("disconnected", () => {
        this.connected = false;
      });
      const onConsole = (message: ConsoleMessage) => {
        if (message.type() === "error" || message.type() === "warning")
          this.events.record(
            message.type() === "error" ? "console_error" : "console_warn",
            "Console message",
          );
      };
      const onPageError = () =>
        this.events.record("page_error", "Uncaught page error");
      const onRequestFailed = (request: Request) => {
        // Neither request URLs nor provider error text are retained; either can contain credentials.
        const type = request.resourceType();
        const safeType = [
          "document",
          "script",
          "stylesheet",
          "image",
          "font",
          "fetch",
          "xhr",
          "websocket",
        ].includes(type)
          ? type
          : "other";
        this.events.record("request_failed", safeType);
      };
      const onResponse = (response: Response) => {
        const status = response.status();
        if (status >= 400 && status <= 599)
          this.events.record("http_error", "HTTP response", status);
      };
      const onNavigation = (frame: Frame) => {
        if (frame === page.mainFrame())
          this.events.record("navigation", "Main frame navigated");
      };
      // Remove only this attachment's listeners, including on partial setup.
      this.removeListeners.push(
        () => page.off("console", onConsole),
        () => page.off("pageerror", onPageError),
        () => page.off("requestfailed", onRequestFailed),
        () => page.off("response", onResponse),
        () => page.off("framenavigated", onNavigation),
      );
      page.on("console", onConsole);
      page.on("pageerror", onPageError);
      page.on("requestfailed", onRequestFailed);
      page.on("response", onResponse);
      page.on("framenavigated", onNavigation);
      this.timer = setTimeout(() => {
        void this.close();
      }, this.runtimeConfig.observerAttachmentTimeoutMs);
    } catch (error) {
      await this.close();
      if (this.connection !== connection)
        await connection?.close().catch(() => {});
      throw new BrowserObserverAttachError(phase, error);
    }
  }

  async inspect(
    cursor: string | undefined,
    maxEvents: number,
  ): Promise<BrowserObservation> {
    const page = this.page;
    if (!this.active || !page) throw new Error("Browser observer disconnected");
    if (
      page.url() === "about:blank" ||
      new URL(page.url()).origin !== this.origin ||
      this.context?.pages().length !== 1
    )
      throw new Error("Browser page invalid");
    const summary = await page.evaluate<{
      elements: Array<{ role: string; name: string }>;
      elements_truncated: boolean;
    }>(`(() => {
      const elements = [];
      const scanLimit = ${this.observationPolicy.maxBrowserScannedElements};
      const byteLimit = ${this.observationPolicy.maxBrowserDomBytes};
      const elementLimit = ${BROWSER_INSPECT_LIMITS.maxElements};
      const roleLimit = ${BROWSER_INSPECT_LIMITS.maxRoleLength};
      const nameLimit = ${BROWSER_INSPECT_LIMITS.maxNameLength};
      const encoder = new TextEncoder();
      let retainedBytes = 2; // JSON array brackets
      let byteLimitReached = false;
      const tags = { A: "link", BUTTON: "button", INPUT: "textbox", SELECT: "combobox", TEXTAREA: "textbox", H1: "heading", H2: "heading", H3: "heading", P: "paragraph" };
      const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_ELEMENT);
      let scanned = 0;
      while (scanned < scanLimit && elements.length < elementLimit && walker.nextNode()) {
        scanned++;
        const node = walker.currentNode;
        const role = node.getAttribute("role") || tags[node.tagName];
        if (!role || node.closest("script,style,template,[hidden]")) continue;
        let rawName = node.getAttribute("aria-label") || node.getAttribute("placeholder") || "";
        if (!rawName) {
          const textWalker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          let textVisited = 0;
          while (rawName.length < nameLimit && textVisited < scanLimit && textWalker.nextNode()) {
            textVisited++;
            rawName += (textWalker.currentNode.textContent || "").slice(0, nameLimit - rawName.length);
          }
        }
        const name = rawName.trim().slice(0, nameLimit);
        if (name) {
          const safeRole = role.slice(0, roleLimit);
          const cost = encoder.encode(JSON.stringify({ role: safeRole, name })).length + (elements.length ? 1 : 0);
          if (retainedBytes + cost > byteLimit) {
            byteLimitReached = true;
            break;
          }
          retainedBytes += cost;
          elements.push({ role: safeRole, name });
        }
      }
      return { elements, elements_truncated: byteLimitReached || scanned >= scanLimit || elements.length >= elementLimit };
    })()`);
    const rawTitle = await page.evaluate<string>(
      `(document.title || "").slice(0, ${BROWSER_INSPECT_LIMITS.maxTitleLength})`,
    );
    return {
      title: rawTitle.slice(0, BROWSER_INSPECT_LIMITS.maxTitleLength),
      elements: summary.elements,
      elements_truncated: summary.elements_truncated,
      ...this.events.read(
        cursor,
        Math.min(
          maxEvents,
          BROWSER_INSPECT_LIMITS.maxEvents,
          this.observationPolicy.maxBrowserConsoleEvents,
          this.observationPolicy.maxBrowserNetworkEvents,
        ),
      ),
    };
  }

  async close() {
    this.connected = false;
    if (this.timer) clearTimeout(this.timer);
    for (const remove of this.removeListeners.splice(0)) remove();
    if (this.context && this.pageHandler)
      this.context.off("page", this.pageHandler);
    if (this.context && this.routeHandler)
      await this.context.unroute("**/*", this.routeHandler).catch(() => {});
    await this.connection?.close().catch(() => {});
  }
}
