---
version: alpha
name: Spectrum UV
description: "Precision Scientific Workbench — Desktop-first UV-Vis spectroscopy method authoring and laboratory workstation."
derived-from: "flow-pilot/web/flow-pilot-web/DESIGN.md"
colors:
  primary: "#4600B9"
  on-primary: "#FFFFFF"
  light:
    accent: "#4600B9"
    accent-hover: "#390096"
    accent-pressed: "#2C0075"
    on-accent: "#FFFFFF"
    accent-surface: "#F5F1FC"
    accent-border: "#9B7ED6"
    focus: "#4600B9"
    canvas: "#F2F3F6"
    chrome: "#E5EAF0"
    surface: "#FFFFFF"
    surface-subtle: "#F5F7FA"
    border: "#D8DCE4"
    border-strong: "#8492A6"
    on-surface: "#20242D"
    text-secondary: "#596273"
    status-neutral: "#626C7C"
    status-information: "#2563A6"
    status-positive: "#237A57"
    status-caution: "#9B5400"
    status-negative: "#B42318"
    status-critical: "#991B1B"
    status-surface-neutral: "#EEF1F6"
    status-surface-information: "#E8F1FA"
    status-surface-positive: "#E7F5EE"
    status-surface-caution: "#FDF3E3"
    status-surface-negative: "#FDECEC"
    status-surface-critical: "#FBE5E5"
  dark:
    accent: "#C5A4FF"
    accent-hover: "#C5ADFF"
    accent-pressed: "#A481E8"
    on-accent: "#201333"
    accent-surface: "#3A2859"
    accent-border: "#8060B8"
    focus: "#C5A4FF"
    canvas: "#18191E"
    chrome: "#252A31"
    surface: "#202127"
    surface-subtle: "#292E36"
    border: "#41434D"
    border-strong: "#728096"
    on-surface: "#F0F0F5"
    text-secondary: "#A9AFBD"
    status-neutral: "#AAB7C8"
    status-information: "#7CB7F5"
    status-positive: "#70D4A2"
    status-caution: "#FFD180"
    status-negative: "#FF9189"
    status-critical: "#FFABA5"
    status-surface-neutral: "#2B303A"
    status-surface-information: "#1D2F45"
    status-surface-positive: "#1B352A"
    status-surface-caution: "#3D2E16"
    status-surface-negative: "#3F2223"
    status-surface-critical: "#451F20"
  series:
    teal: "#167C80"
    teal-dark: "#2CA6AA"
    amber: "#C47518"
    amber-dark: "#E59B3E"
    blue: "#3971C1"
    blue-dark: "#6BA0E8"
    violet: "#8057B8"
    violet-dark: "#B38CE6"
    rose: "#C24170"
    rose-dark: "#E66B98"
    slate: "#64748B"
    slate-dark: "#94A3B8"
typography:
  workspace-heading:
    fontFamily: '"Noto Sans SC Variable", system-ui, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", sans-serif'
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
  section-heading:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
  panel-heading:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  body-md:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
  body-comfortable:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  label-md:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  label-sm:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  badge-sm:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 10px
    fontWeight: 500
    lineHeight: 14px
  table-cell:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    fontFeature: '"tnum", "lnum"'
  scientific-number:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    fontFeature: '"tnum", "lnum"'
  chart-label:
    fontFamily: "{typography.workspace-heading.fontFamily}"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    fontFeature: '"tnum", "lnum"'
  code:
    fontFamily: '"Cascadia Mono", Consolas, ui-monospace, SFMono-Regular, monospace'
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
rounded:
  none: 0px
  panel: 2px
  sm: 4px
  menu: 6px
  dialog: 8px
spacing:
  xxs: 2px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  border: 1px
  focus-ring: 2px
  focus-offset: 2px
  panel-padding: 12px
  workspace-padding: 16px
  dialog-padding: 24px
  shell:
    activity-bar: 48px
    sidebar-expanded: 196px
    global-toolbar: 34px
    workspace-toolbar: 40px
    status-bar: 25px
    document-tab-strip: 36px
    mui-tab-min: 34px
    navigation-width: 240px
    inspector-width: 320px
    splitter-line: 1px
    splitter-hit-area: 8px
  density:
    compact:
      control: 26px
      grid-row: 24px
      grid-header: 26px
      tree-row: 24px
      menu-item: 26px
      panel-header: 26px
      form-gap: 6px
      label-gap: 3px
      field-gap: 10px
      card-padding: 12px
      icon: 16px
    standard:
      control: 30px
      grid-row: 28px
      grid-header: 30px
      tree-row: 28px
      menu-item: 30px
      panel-header: 30px
      form-gap: 8px
      label-gap: 4px
      field-gap: 14px
      card-padding: 16px
      icon: 16px
    comfortable:
      control: 36px
      grid-row: 36px
      grid-header: 36px
      tree-row: 34px
      menu-item: 36px
      panel-header: 34px
      form-gap: 12px
      label-gap: 6px
      field-gap: 16px
      card-padding: 20px
      icon: 18px
  icons:
    activity: 20px
    toolbar: 16px
    tab: 14px
  chart:
    line: 1.5px
    selected-line: 2.5px
    grid-line: 1px
    marker: 4px
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-exit:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-in
  workspace-switch:
    duration: 0ms
    delay: 0ms
    timingFunction: linear
  spectrum-update:
    duration: 0ms
    delay: 0ms
    timingFunction: linear
  panel-resize:
    duration: 0ms
    delay: 0ms
    timingFunction: linear
---

# Spectrum UV — DESIGN.md

## Overview

**Precision Scientific Workbench** is the desktop design language for **Spectrum UV** (UV-Touch desktop workstation), adapted from the `flow-pilot` workbench specification. It prioritizes dense, scannable scientific data, instrument telemetry, parameter forms, and live spectral feedback for widescreen laboratory workstations while keeping full 21 CFR Part 11 Electronic Signature (ES) workflow parity.

### Source of Truth

- YAML frontmatter defines canonical design tokens mirrored in [`src/theme/designTokens.ts`](src/theme/designTokens.ts).
- MUI theme adapter lives in [`src/theme/desktopTheme.ts`](src/theme/desktopTheme.ts) (`createWorkbenchTheme(mode, density)`).
- AG Grid theme adapter lives in [`src/theme/gridTheme.ts`](src/theme/gridTheme.ts) (`useWorkbenchGridTheme`).
- ECharts spectrum option builder lives in [`src/utils/spectrumEngine.ts`](src/utils/spectrumEngine.ts).

## Colors

### Palette and Theme Modes

Brand primary `#4600B9` (`colors.primary`) anchors product identity. Light mode is the default and uses deep purple for interactive accents; Dark mode uses an independent semantic palette with light purple (`#C5A4FF`) for accents and `#201333` for `on-accent` contrast text. Never generate Dark mode by inverting Light mode.

| Role | Token | Usage |
| :--- | :--- | :--- |
| Brand | `colors.primary` / `on-primary` | Product mark (`UV`) across both modes. |
| Interaction accent | `accent`, `accent-hover`, `accent-pressed`, `accent-surface`, `accent-border`, `focus` | Primary commands, active selection, active document tab bar, focus rings. |
| Canvas | `canvas` | Primary editor workspace background behind flat panels. |
| Chrome | `chrome` | Outer application shell: global toolbar, collapsible system sidebar, inactive document tabs. |
| Surface | `surface` / `surface-subtle` | Panels, tables, charts, inspectors, dialogs; subtle fill for nested read-only/summary blocks and dialog footers. |
| Text | `on-surface` / `text-secondary` | Primary values and headings vs. secondary metadata and units. |
| Border | `border` / `border-strong` | `border` for panel dividers and grid lines; `border-strong` for interactive input outlines, outlined buttons, and dialog frames. |

### CSS Custom Properties and Portal Inheritance

`src/App.tsx` hoists all `--wb-*` CSS custom properties and `color-scheme` to `:root` via MUI `GlobalStyles`. This guarantees MUI Portals (`Dialog`, `Menu`, `Popover`, `Tooltip`, `Snackbar`) inherit the active Light/Dark and Standard/Compact tokens identically to `.wb-shell`. Components must consume theme or `--wb-*` tokens and never hardcode hex colors.

### Semantic Status Palette

Reserve purple strictly for interactive accents and selection. Express workflow and system status with **icon + label + semantic tone** (`status-*` and `status-surface-*`), ensuring WCAG 2.2 AA contrast (4.5:1 for normal text, 3:1 for large text and non-text indicators):

| ES Method Status | Semantic Tone | Icon |
| :--- | :--- | :--- |
| `Draft` | `status-caution` | `FileEdit` |
| `Unlocked` | `status-information` | `Unlock` |
| `Locked` | `status-neutral` | `Lock` |
| `Reviewed` | `status-information` | `CheckCircle2` |
| `Approved` | `status-positive` | `ShieldCheck` |

### Scientific Series Palette

Use the scientific series palette exclusively for plotted curves and markers—never semantic status red/green. Series identity stays stable across re-renders and theme toggles, using dedicated dark-mode variants for visibility on dark surfaces:

- **Primary / Processed spectrum**: `teal` (`#167C80` light / `#2CA6AA` dark), `2.5px` solid.
- **Raw / Reference overlay**: `slate` (`#64748B` light / `#94A3B8` dark), `1.5px` dashed.
- **Lamp changeover marker**: `amber` (`#C47518` light / `#E59B3E` dark), `1.5px` dashed.
- **Quant signal band & baseline markers**: `blue` (`#3971C1` light / `#6BA0E8` dark).
- **Peak detection threshold**: `violet` (`#8057B8` light / `#B38CE6` dark), `1.5px` dotted.
- **Detected peak markers**: `rose` (`#C24170` light / `#E66B98` dark) scatter with `surface` halo.

## Context Menus

Use [WorkbenchContextMenu](src/components/common/WorkbenchContextMenu.tsx) for non-modal row and tree actions. A second right-click on another target must immediately replace the menu and its action target. Outside clicks dismiss the menu. Escape returns focus to the invoking control.

Workspace tabs use the same menu. Close commands follow visible tab order and always keep the Methods library pinned. Disable commands with no eligible tabs. Check all targeted table drafts before closing any tabs.

The workbench shell suppresses the browser context menu by default. Preserve native editing commands in text and numeric inputs, text areas, and editable content. Allow copying when the menu is invoked on selected text. Component menus take precedence and must support the Context Menu key and Shift+F10.

## Typography and Scientific Precision

- Use the local font fallback stack (`Noto Sans SC`, system UI) and monospace (`Cascadia Mono`, `Consolas`) for formulas, revision tags, and timestamps.
- Apply `font-variant-numeric: tabular-nums lining-nums` (`.tabular-nums`) and right alignment to numeric columns, wavelengths, readouts, counts, and numeric inputs.
- Format units cleanly: place units in parentheses for column/field/axis labels (`Wavelength (nm)`, `Absorbance (A)`), and keep a space before standalone value units (`260 nm`, `1.0 nm`, `0.15 A`).
- Never substitute `0` for missing or non-applicable scientific values; display `—` or an explicit validation prompt (`Required`).

## Layout, Shell, and Density

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Global Toolbar (34px, chrome): UV Brand, Live Readings, Tools        │
├──────────┬───────────────────────────────────────────────────────────┤
│ System   │ Document Tab Strip (36px, chrome, square tabs)            │
│ Sidebar  ├───────────────────────────────────────────────────────────┤
│ (196px / │ Workspace Command Bar (40px, surface)                     │
│  48px    ├───────────────┬──────────────────────────┬────────────────┤
│  rail,   │ Method        │ Central Editor Canvas    │ Right Context  │
│  chrome) │ Sections      │ (canvas bg + flat cards) │ Dock (320px,   │
│          │ (240px, surf) │                          │ surface)       │
├──────────┴───────────────┴──────────────────────────┴────────────────┤
│ Bottom Status Bar (25px): Method, Draft, Issues, Audit, Instrument   │
└──────────────────────────────────────────────────────────────────────┘
```

- **Brand alignment** follows the system sidebar width (196px expanded, 48px collapsed). Center the UV mark in the collapsed rail and hide the product name. Below 680px use the mark alone to protect measurement space.
- **Live readings** stay on one line in the 34px global toolbar. Keep wavelength and signal first, using 14px semibold tabular values and 12px secondary labels and units. Display unavailable values as `—`. Separate groups with 14px hairlines and up to 20px spacing. Keep Align in the right control group, separated from the density button by a vertical rule. Accessory updates must not shift Align. Hide slit width first, then lamp indicators as space narrows. Show the supervisor identity without a badge frame.
- **Lamp indicators** share one muted 14px Lucide `Lightbulb` with a 1.5px stroke. Pair each 12px UV or Vis label with a 5px solid green dot when on or a hollow neutral ring when off. Expose the full lamp name and state on hover and to screen readers. Reserve a red warning icon for an explicit per-lamp fault signal.
- **Accessory telemetry** follows reported devices, independent of method settings. Put warnings first, followed by the monitored temperature, vial, cell position, stirrer and sipper states. Omit the entire group when absent. Collapse overflow into `+N` with a warning icon for hidden faults. Open the accessory summary to inspect all reported states, temperature channels, target and probe depth. Keep instrument identity and operating status in the footer.
- **Instrument status** appears at the far right of the bottom status bar (surface), after Audit trail. Pair the status dot with the model and state label. Keep wavelength, signal, slit, and lamp readings in the global toolbar.
- **Workspace hierarchy** uses selection fill and accent text for the system sidebar. Reserve the vertical accent line for the current method section. The 240px section list and 320px context dock restore user-resized widths. Keep the 25px footer visible while panes scroll.
- **Method commands** use an icon for Back to Methods, muted version and method type text, and a semantic status badge. Use text or icon buttons for history, Save As and ES actions, outlined buttons for Save draft and AutoZero, and a filled primary button for Start acquisition.
- **Data Collection** uses muted two-digit step numbers and secondary header metadata. Keep Cycles at its natural height so cycle mode, interval and validation can expand without moving the count field.
- **Spectrum preview** uses a 280–320px plot for continuous curves, with dashed raw data above the solid reference where they coincide. Retain the synthetic provenance label and separate the summary with a top rule.
- **Density**: `Standard` (default: `30px` controls, `28px` grid rows) and `Compact` (`26px` controls, `24px` grid rows) switch independently of Light/Dark mode via the Global Toolbar and persist in `localStorage`.
- **Resizable Splitters**: `8px` hit area with a `1px` center rule (`border`) that highlights instantly (`0ms`) to `accent` on hover, drag, or keyboard focus.
- **Container Queries**: Multi-column layouts inside resizable center panes (such as `ProcessingStudioSection`) must use CSS container queries (`containerType: 'inline-size'` + `@container`) instead of viewport media queries so panels never squish when side docks are open.

## Elevation, Shapes, Icons, and Motion

- **Flat Panel-Oriented Depth**: Establish hierarchy via `Canvas → Chrome / Surface → Overlay` with `1px` borders and panel headers. Buttons have `disableElevation: true`. `MuiPaper` sets `backgroundImage: 'none'` so MUI Dark mode never adds grey elevation overlays.
- **Crisp Engineering Geometry**: `0–2px` for docked panels and tab strips, `4px` for buttons, inputs, and compact badges, `6px` for menus, `8px` for dialogs. Avoid pill-capsule chips in table cells.
- **Icons**: Use `lucide-react` linear icons exclusively (`20px` collapsed rail, `16px` toolbar, `14px` tabs). Never use emojis in labels, column headers, or statuses. Every icon-only button requires an accessible `aria-label`.
- **Focus & Scrollbars**: `2px` solid `focus` outline with `2px` offset (`focus-visible`). Use standard `scrollbar-width: thin` + `scrollbar-color` with an `@supports not (scrollbar-color: auto)` WebKit fallback.
- **Motion**: `100ms ease-out` for control state changes, `150ms` / `100ms` for menus and dialogs, `0ms` for tab switching, splitter drags, and ECharts spectrum updates. Respect `@media (prefers-reduced-motion: reduce)`.

## Voice, Language, and UI Microcopy

- **Full English Laboratory UI**: Every visible label, tooltip, validation issue, sample seed, SOP preview, audit entry, and HTML title must be standard laboratory English (`0` Chinese characters in `src/` or `index.html`).
- **Zero-Fluff Principle**: Never add decorative subtitles, welcome banners, or "Manage your X here" descriptions. Omit subtitles whenever a heading is self-explanatory.
- **No Redundant Placeholders**: Never repeat a field label in its placeholder. Use placeholders solely for concrete format examples (e.g., `e.g., 230, 340`) or leave them empty.
- **Helper Text Threshold**: Omit `helperText` / inline descriptions by default; retain them only for hard technical constraints (units, min/max, file format) or irreversible/compliance/security impacts (such as 21 CFR Part 11 ES actions).
- **Progressive Disclosure**: Move domain-specific explanations exceeding 10 words out of inline layout and into a `HelpCircle` (`?`) icon `Tooltip` or `Popover` with an accessible `aria-label`.
- **Action-Oriented Labels**: Use concise sentence-case verb + noun labels (`Save draft`, `Save As`, `Lock (ES)`, `Start acquisition (F5)`) instead of verbose phrases.

## Component Adapters

- **MUI v9 (`src/theme/desktopTheme.ts`)**: Primary foundation for forms, commands, tabs, menus, and dialogs. Customize via theme `styleOverrides` and `defaultProps` before writing custom controls.
- **Precision Form System (`src/components/form/`)**: Standardized desktop form primitives replacing Material floating notched labels across all parameter cards, inspectors, dialogs, and toolbars:
  - **Static External Top Labels (`FormField`)**: Always place crisp `<label htmlFor>` elements above inputs (`--wb-label-gap`: `4px` standard / `3px` compact vs. `--wb-field-gap`: `14px` / `10px`) for Gestalt proximity and identical visual rhythm across text inputs, selects, segmented controls, and sliders. Labels shift softly to primary text on `:focus-within` and semantic negative on error.
  - **Precision Crisp Borders & Focus Halos (`FormInput`, `FormSelect`)**: `1px` neutral outlines mixed from `border-strong` and `status-neutral` (`notched={false}`), subtle hover contrast, `1px` `accent` border + soft `2px` focus halo (`color-mix`) without border-width jump, and legible `surface-subtle` disabled/read-only fills for locked 21 CFR Part 11 methods.
  - **Integrated Unit & Operator Slots**: Flush `.wb-unit-slot` / `.wb-prefix-slot` adornments separated by a hairline border and `surface-subtle` fill (`nm`, `%`, `days`, `≥`, `±`) paired with right-aligned `tabular-nums` values. Joined compound value+unit controls (`FormUnitInput`) share a single top label and seamless seam.
  - **Structured Form Layouts (`FormSectionCard`, `FormCardGrid`, `FormCheckInputRow`, `FormSwitchRow`, `FormSegmented`, `FormSlider`)**: Container-query-aware 1/2-column card grids (`containerType: 'inline-size'`) and structured checkbox-threshold / switch rows.
- **Document Tabs (`DocumentTabBar.tsx`)**: Muted inactive tabs, close controls that darken on hover or focus, and an active surface flush with the command bar. Square chrome tabs with a `2px` top `accent` indicator on the active tab, `6px` caution dot for unsaved drafts, `Lock` icon for read-only controlled methods, independent close button focus/hit area, and `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard support.
- **AG Grid Community v37 (`src/theme/gridTheme.ts`)**: Styled via `themeQuartz.withParams(...)` synced to active `mode` and `density`, wrapped in `.wb-grid` for `tabular-nums lining-nums`.
- **ECharts v6 (`src/utils/spectrumEngine.ts`, `SpectrumChart.tsx`)**: `animation: false`, rotated left-margin Y-axis label with units, top-left legend clear of axis titles, `insideEndTop` markLine labels, `confine: true` tooltip styled with surface/borderStrong tokens, and explicit `Synthetic preview` provenance badge for modeled spectra.
