import { loadingStyle } from "./loading-style.gen.js";
import { loaderImage } from "./logo-loader.js";

/** The caller supplies an already validated continuation, never an arbitrary URL. */
export function loadingDocument(target: string): string {
  const escaped = target
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${escaped}"><link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg"><title>VibeEasy</title><style>${loadingStyle}</style></head><body class="auth-transition"><main role="status" aria-label="Opening sign in"><img src="${loaderImage.src}" alt="" width="${loaderImage.intrinsicSize}" height="${loaderImage.intrinsicSize}" class="logo-loader" style="width:${loaderImage.size}px;height:${loaderImage.size}px;object-fit:contain"><span class="loading-label">Opening sign in</span></main></body></html>`;
}
