import { configure } from "@testing-library/dom";
import { vi } from "vitest";

// Full App/HTTP/Router/Query startup can exceed the library's 1s default
// during the overlapping repository check. This bounds DOM observation only;
// it does not change product timing, Vitest deadlines, scheduling, or retries.
configure({ asyncUtilTimeout: 3000 });

// jsdom has no viewport media-query engine. Real mobile/focus proof lives in
// the Playwright journey; DOM tests use a desktop viewport by default.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  })),
});
