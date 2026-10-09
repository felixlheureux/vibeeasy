import type { Plugin } from "vite";

/** Vite owns the socket and updates. This module reports content-free state only. */
export function workingAppBridge(dashboardOrigin?: string): Plugin {
  const id = "virtual:vibeeasy-working-app";
  const resolved = `\0${id}`;
  // This is non-secret process configuration supplied by VibeEasy, never the
  // referrer, a query parameter or a message from the parent window.
  const origin = dashboardOrigin ? new URL(dashboardOrigin) : null;
  if (
    origin &&
    (!/^https?:$/.test(origin.protocol) || origin.origin !== dashboardOrigin)
  )
    throw new Error("Expected an exact dashboard origin");
  return {
    name: "vibeeasy-working-app",
    apply: "serve",
    transformIndexHtml: {
      // Register early. Vite's initial socket event can still precede module
      // evaluation; initial document readiness remains the viewer's authority.
      order: "post",
      handler: () =>
        origin
          ? [
              {
                tag: "script",
                attrs: { type: "module", src: `/@id/${id}` },
                injectTo: "head-prepend",
              },
            ]
          : [],
    },
    resolveId: (source) => (source === id ? resolved : undefined),
    load: (source) =>
      !origin || source !== resolved
        ? undefined
        : `
if (import.meta.hot && window.parent !== window) {
  const hot = import.meta.hot;
  const send = (state) => window.parent.postMessage({
    source: "vibeeasy-working-app", version: 1, state
  }, ${JSON.stringify(origin?.origin)});
  const listeners = [
    ["vite:ws:connect", () => send("connected")],
    ["vite:ws:disconnect", () => send("reconnecting")],
    ["vite:beforeUpdate", () => send("updating")],
    ["vite:beforeFullReload", () => send("updating")],
    ["vite:afterUpdate", () => send("connected")],
    ["vite:error", () => send("error")]
  ];
  for (const [event, listener] of listeners) hot.on(event, listener);
  hot.dispose(() => {
    for (const [event, listener] of listeners) hot.off(event, listener);
  });
}
`,
  };
}
