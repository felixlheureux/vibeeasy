# Shared platform UI

Dashboard and native Auth share these presentation components and brand assets.
Generated customer applications own their own styles.

Edit colors in [theme.css](theme.css). `:root` defines light values; `.dark`
defines dark values. Edit surface/text pairs together (`--background` /
`--foreground`, `--card` / `--card-foreground`, `--popover` /
`--popover-foreground`). Each `--status-*` role has a foreground and border;
check all three for readable text and visible state boundaries in both themes.
Input, border and opaque ring values need keyboard/focus review too. Radius
intentionally inherits into dark mode. Ordinary Button uses `--primary`,
`--primary-foreground` and `--primary-hover`; edit all three in both themes.
Destructive Button/Badge/Alert reuse the status-danger trio. No action currently
uses a brand gradient; V assets retain their independent brand colors.

[style.css](style.css) imports the values once and maps them through top-level
Tailwind `@theme inline`. Consumer CSS explicitly registers its own source and
shared components with `@source`; do not add a repository-wide safelist.
Import the public `@vibeeasy/ui/style.css` entry for styled components.

After editing values, regenerate native Auth and loading-document assets:

```bash
corepack pnpm --filter @vibeeasy/auth ui:build
corepack pnpm --filter @vibeeasy/auth ui:check
corepack pnpm --filter @vibeeasy/control-panel build
```

Auth's existing generator compiles its actual CSS entry and embeds `theme.css`
plus `loading.css` into script-free loading documents. Native Auth resolves the shared dark palette through system appearance media queries, and uses the dashboard’s shared icon loader. Never edit `.gen.ts`
files by hand. Auth typechecking checks these outputs for staleness. Dashboard
Vite resolves the same imports directly. Recheck light/dark surfaces, statuses,
overlays and contrast after edits; use the [offline design reference](../../docs/local-development.md#offline-design-reference).

Run `corepack pnpm --filter @vibeeasy/control-panel dev:design-system` from the
repository root and open `http://127.0.0.1:5174`. Dark preview changes the root
`.dark` class only for this page; no preference or arbitrary color is stored.
Inspect primary background/text/hover together, invalid-field focus, statuses
and real Menu/Sheet portal surfaces. The reference consumes these actual exports
and presentation primitives; it has no account, API or provider connection.
Stop it with Ctrl-C. Port conflicts fail visibly. Follow the linked workflow for
compiled Auth/dashboard checks and explicit Chromium production-exclusion proof.
