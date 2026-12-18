# Spectrum UV — Agent Instructions

## Context Pointers

- Read `DESIGN.md` before creating or modifying any UI layout, theme token, status badge, AG Grid table, ECharts plot, or dialog.
- Read `HANDOFF.md` when resuming multi-session feature work or aligning new method tabs with TouchUI (`/home/xuanye/workspaces/pe/UV-Touch/TouchUI/src/ClientApp`).

## Product & UI Invariants

- **Full English Laboratory UI**: Keep `0` Chinese characters across `src/` and `index.html`.
- **Minimal Interface Copy**: Prefer self-explanatory controls, clear labels, and structured layouts over explanatory subtitles or prose; retain helper text only for domain constraints, validation, ES compliance, or accessibility.
- **Token-Driven Styling**: Consume colors, spacing, radii, typography, and motion from `src/theme/designTokens.ts` or `:root` `--wb-*` CSS variables (hoisted via `GlobalStyles` in `src/App.tsx` so MUI Portals inherit active Light/Dark and Standard/Compact settings). Keep `src/components/` free of hardcoded hex colors.
- **Approved Component Adapters**: Customize MUI controls through `src/theme/desktopTheme.ts`, AG Grid through `useWorkbenchGridTheme` (`src/theme/gridTheme.ts`), and ECharts through `buildSpectrumChartOption` (`src/utils/spectrumEngine.ts`). Use `lucide-react` linear icons exclusively (no emojis in UI text or headers).
- **Semantic Separation**: Reserve purple (`accent`) for interactive commands, selection, active tabs, and focus rings. Render ES workflow statuses with icon + label + semantic status tokens, and render spectral curves with the scientific series palette (`animation: false`).
- **Container-Aware Layouts**: Use CSS container queries (`containerType: 'inline-size'` + `@container`) for multi-column layouts inside resizable workbench panes so columns adapt cleanly when side docks are open.

## Stack Version Gotchas

- **MUI v9 (`@mui/material` 9.x)**: System props (`alignItems`, `justifyContent`, `fontWeight`, `mb`, `pb`, `display`, etc.) are removed on `Stack` and `Typography`. Place all styling inside `sx={{ ... }}` and use `slotProps={{ primary: { sx: { ... } } }}` on `ListItemText`.
- **TypeScript 7 (`typescript` 7.x)**: `baseUrl` is removed (`paths` resolves relative to `tsconfig.json`). Keep `src/vite-env.d.ts` for CSS side-effect imports.
- **`react-resizable-panels` v4**: Exports `Group`, `Panel`, and `Separator` with `orientation="horizontal"`. Numeric sizes are pixels; strings are percentages.
- **AG Grid v37**: Modules are registered once in `src/main.tsx`. Type `cellStyle` callbacks with explicit `CellStyle | null` return annotations.
- **Vite 8**: Use `import.meta.dirname` rather than `__dirname` in Vite config.

## Verification

- Run `pnpm type-check && pnpm build` before finishing code changes.
- Visually verify Light/Dark modes and Standard/Compact densities in the browser (`pnpm dev`) when changing layout, charts, tables, or dialogs.
