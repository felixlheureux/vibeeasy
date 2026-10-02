import { vi } from "vitest";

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

// jsdom cannot navigate native forms; real submission/navigation is covered by
// the local browser smoke. Keep the submission observable in component tests.
vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
