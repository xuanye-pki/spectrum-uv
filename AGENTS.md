# Spectrum UV — Agent Instructions

## Context Pointers

- Read `DESIGN.md` before creating or modifying any UI layout, theme token, status badge, AG Grid table, ECharts plot, or dialog.
- Read `HANDOFF.md` when resuming multi-session feature work or aligning new method tabs with TouchUI (`TouchUI/src/ClientApp` in the `UV-Touch` repository).
- Use relative paths in documentation. For external repositories, name the repository and give the path relative to its root.

## Product & UI Invariants

- **Full English Laboratory UI**: Keep `0` Chinese characters across `src/` and `index.html`.
- **Token-Driven Styling**: Consume colors, spacing, radii, typography, and motion from `src/theme/designTokens.ts` or `:root` `--wb-*` CSS variables (hoisted via `GlobalStyles` in `src/App.tsx` so MUI Portals inherit active Light/Dark and Standard/Compact settings). Keep `src/components/` free of hardcoded hex colors.
- **Approved Component Adapters**: Customize MUI controls through `src/theme/desktopTheme.ts`, AG Grid through `useWorkbenchGridTheme` (`src/theme/gridTheme.ts`), and ECharts through `buildSpectrumChartOption` (`src/utils/spectrumEngine.ts`). Use `lucide-react` linear icons exclusively (no emojis in UI text or headers).
- **Semantic Separation**: Reserve purple (`accent`) for interactive commands, selection, active tabs, and focus rings. Render ES workflow statuses with icon + label + semantic status tokens, and render spectral curves with the scientific series palette (`animation: false`).
- **Container-Aware Layouts**: Use CSS container queries (`containerType: 'inline-size'` + `@container`) for multi-column layouts inside resizable workbench panes so columns adapt cleanly when side docks are open.

## UI & Form Microcopy Rules

Applies to all existing and newly added screens, forms, dialogs, and panels:

- **Zero-Fluff Principle**: Never add decorative subtitles, welcome banners, or "Manage your X here" descriptions. If a heading is self-explanatory, omit the subtitle completely.
- **No Redundant Placeholders**: Never repeat the field label in the placeholder (e.g., NO "Enter your name"). Use placeholders ONLY for format examples (e.g., "e.g., 192.168.1.1") or leave them empty.
- **Helper Text Threshold**: Omit `helperText` / `description` by default. Only include it for:
  1. Hard technical constraints (units, min/max, file format).
  2. Irreversible consequences or security/billing impacts.
- **Progressive Disclosure**: For domain-specific explanations exceeding 10 words, do NOT render them inline. Put them inside a `?` icon Tooltip/Popover.
- **Action-Oriented Labels**: Use concise verb + noun for buttons ("Save", "Delete Project") instead of verbose phrases ("Click here to save your changes").

## Stack Version Gotchas

- **MUI v9 (`@mui/material` 9.x)**: System props (`alignItems`, `justifyContent`, `fontWeight`, `mb`, `pb`, `display`, etc.) are removed on `Stack` and `Typography`. Place all styling inside `sx={{ ... }}` and use `slotProps={{ primary: { sx: { ... } } }}` on `ListItemText`.
- **TypeScript 7 (`typescript` 7.x)**: `baseUrl` is removed (`paths` resolves relative to `tsconfig.json`). Keep `src/vite-env.d.ts` for CSS side-effect imports.
- **`react-resizable-panels` v4**: Exports `Group`, `Panel`, and `Separator` with `orientation="horizontal"`. Numeric sizes are pixels; strings are percentages.
- **AG Grid v37**: Modules are registered once in `src/main.tsx`. Type `cellStyle` callbacks with explicit `CellStyle | null` return annotations.
- **Vite 8**: Use `import.meta.dirname` rather than `__dirname` in Vite config.
- **`i18next` v27**: Use `initAsync: false` (replaces `initImmediate: false`) for synchronous initialization with bundled resources.

## Verification

- Run `pnpm type-check && pnpm test && pnpm build` before finishing code changes.
- Visually verify Light/Dark modes and Standard/Compact densities in the browser (`pnpm dev`) when changing layout, charts, tables, or dialogs.
