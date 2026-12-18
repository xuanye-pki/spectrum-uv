# Spectrum UV Desktop — Session Handoff

> **Last Updated:** 2026-12-18  
> **Project Path:** `/home/xuanye/workspaces/pe/spectrum-uv`  
> **Reference TouchUI Codebase:** `/home/xuanye/workspaces/pe/UV-Touch/TouchUI/src/ClientApp`

---

## 1. Project Goal & Scope

Build a **desktop-first** frontend for the UV-Touch spectroscopy application in `/home/xuanye/workspaces/pe/spectrum-uv`, keeping **100% functional & ES (21 CFR Part 11) parity** with TouchUI while redesigning the UX for mouse/keyboard and widescreen laboratory workstations.

**Current focus:** **Method Creation & Method Editing** (working interactive prototype built on the real production tech stack).

---

## 2. Confirmed Product & UX Decisions

1. **Full English UI**: Every label, button, tooltip, validation message, sample seed, SOP preview, audit log, and HTML title must be in standard laboratory English (`0` Chinese characters in `src/` or `index.html`).
2. **Collapsible System Sidebar**: Permanent left system navigation (`196px` expanded / `52px` icon rail with hover tooltips, toggleable via header icon, footer button, or `Ctrl+B`) mirroring TouchUI's 11 modules (`useHamburgerNav.jsx`):
   - *Laboratory*: Instrument, Methods, Tasks, IPV
   - *Analysis & Reports*: Reports, Report Templates, Query
   - *Compliance & System*: Audit Trail, Recycle Bin, Administration, My Profile
3. **No Simple / Advanced Mode Toggle on Desktop**: Removed from the workbench command bar and store. All sections applicable to the active method type are directly accessible in the workbench left navigation tree.
4. **Touch-to-Desktop Ergonomic Upgrades & Precision Scientific Workbench Design System (`flow-pilot` Alignment)**:
   - **Design tokens & dual-theme/density architecture (`src/theme/designTokens.ts`, `src/theme/desktopTheme.ts`, `src/theme/gridTheme.ts`)**: Applied the `flow-pilot/web` (`DESIGN.md`) token system — Light (default) & Dark modes (separate semantic palettes, never inverted), Standard (`30px` controls / `28px` grid rows) & Compact (`26px` / `24px`) density toggle, UV-Touch brand purple `#4600B9` (dark accent `#C5A4FF`), crisp engineering radii (`0–2px` panels/tabs, `4px` controls, `6px` menus, `8px` dialogs), flat panel hierarchy (`Canvas → Chrome / Surface → Overlay`, no elevation gradients), `tabular-nums lining-nums`, and `:root` `--wb-*` CSS variables hoisted via `GlobalStyles` so MUI portals (`Dialog`, `Menu`, `Popover`, `Snackbar`) inherit active tokens.
   - **Scientific series palette & instant ECharts (`src/utils/spectrumEngine.ts`)**: `animation: false`, teal (`#167C80` light / `#2CA6AA` dark) primary spectrum, slate dashed raw spectrum, amber changeover line, blue baseline/signal zone, violet peak threshold, rose peak markers, rotated left-margin Y-axis label with units, and `Synthetic preview` provenance pill.
   - **Semantic status indicators (`StatusBadge.tsx`)**: Purple reserved strictly for interactive accents; status badges use icon + label + theme-aware semantic tokens (`caution`, `information`, `neutral`, `positive`) in compact `4px` engineering badges.
   - **MDI multi-method tabs (`DocumentTabBar.tsx`)**: Square-cornered chrome tab strip (`36px`) with `2px` top accent bar on active tab, amber unsaved dot, independent close button hit target, and `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation.
   - **3-pane Methods Library (`MethodsExplorer.tsx`)**: Resizable folder tree + theme/density-aware AG Grid method table (double-click to open, search/filter, favorites) + right Method Inspector panel.
   - **3-mode New Method Wizard (`NewMethodDialog.tsx`)**: Blank (preserves `Lambda P (LP)` disabling `ThermalDenaturation`), Clone Existing, and Import `.wlmx`.
   - **Inline parameter forms**: Replaced TouchUI's `SummaryActionRow` + 4–5 modal dialogs with single-view multi-section cards (`DataCollectionSection`, `BeerLawQuantSection`), preserving cross-field rules (E1/E2 disables 100%T/0%T baseline; Scan Speed constrains Data Interval; live point & scan-time estimation).
   - **Excel-like Sample Table (`SampleTableSection.tsx`)**: Replaced TouchUI's `isCellEditable={() => false}` + blocking 700px drawer with AG Grid `singleClickEdit`, Tab navigation, row drag-reorder, Excel batch paste demo, dynamic accessory `Cell` column, and a synced docked right-hand Inspector.
   - **Container-query Processing Pipeline Studio (`ProcessingStudioSection.tsx`)**: Ordered pipeline list + inline parameter editor (slider / formula token chips) + live **ECharts** Raw vs. Processed spectrum comparison & detected peak table, adapting cleanly via `@container` queries across narrow and wide dock widths.
   - **Desktop infrastructure**: Per-method Undo/Redo stacks (`Ctrl+Z` / `Ctrl+Y`), live **Zod** validation checklist with click-to-jump highlight, ES electronic signature lifecycle (`Draft` / `Unlocked` / `Locked` / `Reviewed` / `Approved`), and keyboard shortcuts (`Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+B`, `F5`).

---

## 3. Tech Stack & Critical Version Gotchas

| Package | Installed Version | Important API Notes for Next Session |
| :--- | :--- | :--- |
| `react` / `react-dom` | `19.3.1` | React 19 JSX transform (`react-jsx`) |
| `vite` | `8.4.4` | Uses `import.meta.dirname` in `vite.config.ts` (avoid `__dirname`) |
| `typescript` | `7.0.2` | **`baseUrl` is removed in TS 7**; `paths` resolves relative to `tsconfig.json`. `src/vite-env.d.ts` is required for CSS side-effect imports. |
| `@mui/material` | `9.6.0` | **MUI v9 removed System Props** (`alignItems`, `justifyContent`, `fontWeight`, `pb`, `mb`, `display`, etc. on `Stack`/`Typography`). Put ALL style props inside `sx={{ ... }}` and use `slotProps={{ primary: { sx: { ... } } }}` on `ListItemText`. |
| `react-resizable-panels` | `4.27.5` | **v4 exports `Group`, `Panel`, `Separator`** (NOT `PanelGroup`/`PanelResizeHandle`). Use `orientation="horizontal"` on `Group`; numeric sizes (e.g., `defaultSize={220}`) are pixels, strings (e.g., `"30%"`) are percentages. |
| `ag-grid-community` / `ag-grid-react` | `37.0.0` | Modules registered once in `src/main.tsx` via `ModuleRegistry.registerModules([AllCommunityModule])`. Styled via `themeQuartz.withParams(...)`. Use explicit `CellStyle` return types on `cellStyle` callbacks. |
| `echarts` | `6.1.0` | Wrapped in `src/components/common/SpectrumChart.tsx` with `ResizeObserver`. |
| `zod` | `4.6.7` | Validation rules in `src/schemas/methodSchema.ts` (`safeParse` + `error.issues`). |
| `zustand` | `5.1.0` | Global workbench store in `src/store/useWorkbenchStore.ts`. |
| `lucide-react` | `1.93.0` | All icons come from `lucide-react`. |
| `@fontsource/noto-sans-sc` | `5.3.2` | Weights `400/500/600/700` imported in `src/main.tsx`. |

---

## 4. Current Git & File Status

- **Branch:** `master`
- **Last Committed Baseline:** `55dc64b` — `feat: add collapsible system sidebar and remove simple/advanced toggle`
- **Current Working Tree Changes (verified passing `pnpm type-check && pnpm build` + browser visual QA across Light/Dark & Standard/Compact):**
  - **Added:** `src/theme/designTokens.ts`, `src/theme/gridTheme.ts`
  - **Updated:** `index.html`, `src/index.css`, `src/main.tsx`, `src/App.tsx`, `src/theme/desktopTheme.ts`, `src/store/useWorkbenchStore.ts`, `src/utils/spectrumEngine.ts`, `src/components/common/StatusBadge.tsx`, all layout chrome (`TopTelemetryBar`, `SystemSidebar`, `DocumentTabBar`, `BottomStatusBar`, `ModulePlaceholder`), `MethodsExplorer`, `MethodWorkbench`, `RightContextDock`, all workbench sections, and all 5 dialogs.

### Directory Structure

```text
spectrum-uv/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── .gitignore
├── HANDOFF.md
└── src/
    ├── main.tsx                                    # Fonts, AG Grid module registration, MUI ThemeProvider
    ├── index.css                                   # Scrollbars, tabular-nums, resize handle & error pulse CSS
    ├── vite-env.d.ts                               # Vite client types for CSS imports
    ├── App.tsx                                     # Root shell (TopBar + SystemSidebar + Workspace + StatusBar + Dialogs + Shortcuts)
    ├── theme/
    │   ├── designTokens.ts                         # Precision Scientific Workbench tokens (Light/Dark, Density, Series, Motion)
    │   ├── desktopTheme.ts                         # Reactive MUI v9 createWorkbenchTheme(mode, density)
    │   └── gridTheme.ts                            # Theme- and density-aware AG Grid Quartz adapter hook
    ├── schemas/methodSchema.ts                     # Zod schemas, domain constants, validateMethodRecord()
    ├── utils/spectrumEngine.ts                     # Synthetic UV spectrum + processing math + ECharts option builder
    ├── store/useWorkbenchStore.ts                  # Zustand store (tabs, sidebar, per-method undo/redo, ES audit logs, modals)
    └── components/
        ├── common/
        │   ├── ResizeHandle.tsx                    # react-resizable-panels v4 Separator
        │   ├── SpectrumChart.tsx                   # Responsive ECharts v6 wrapper
        │   └── StatusBadge.tsx                     # Method status & type chips
        ├── layout/
        │   ├── TopTelemetryBar.tsx                 # 38px instrument telemetry & Align toggle + sidebar trigger
        │   ├── SystemSidebar.tsx                   # Collapsible 11-module system navigation bar (196px / 52px)
        │   ├── ModulePlaceholder.tsx               # Placeholder views + inline Audit Trail list for non-Methods modules
        │   ├── DocumentTabBar.tsx                  # MDI multi-method tab strip
        │   └── BottomStatusBar.tsx                 # Status, dirty indicator, validation count, Audit dialog trigger
        ├── dialogs/
        │   ├── NewMethodDialog.tsx                 # Blank / Clone / Import .wlmx wizard
        │   ├── SaveMethodDialog.tsx                # Save / Save As with folder list & correction/calibration flags
        │   ├── ESignDialog.tsx                     # 21 CFR Part 11 ES signature dialog
        │   ├── FormatTableDialog.tsx               # Sample table format (prefix, preparation, replicates, controls)
        │   └── AuditTrailDialog.tsx                # ES Audit Trail viewer modal
        ├── explorer/
        │   └── MethodsExplorer.tsx                 # 3-pane Methods library (Folder tree + AG Grid + Preview)
        └── workbench/
            ├── MethodWorkbench.tsx                 # Command bar + 3-pane resizable workbench
            ├── RightContextDock.tsx                # Preview (ECharts) / Row Inspector / SOP / Live Validation Checklist
            └── sections/
                ├── SampleTableSection.tsx          # AG Grid Excel-like inline editable sample table
                ├── DataCollectionSection.tsx       # Inline 4-card Data Collection (Scan & Wavelength)
                ├── BeerLawQuantSection.tsx         # Inline 4-card Beer's Law Quant
                ├── ProcessingStudioSection.tsx     # 3-column Processing Pipeline Studio with live ECharts preview
                └── SecondarySections.tsx           # Accessories, Corrections, Output & Options
```

---

## 5. Verification Commands

```bash
cd /home/xuanye/workspaces/pe/spectrum-uv
pnpm type-check   # tsc --noEmit (passes, 0 errors)
pnpm build        # tsc --noEmit && vite build (passes, ~1.1s)
pnpm dev          # Starts local dev server on http://localhost:5173
```

---

## 6. Recommended Next Steps (Backlog)

1. **Git Commit & Visual QA**:
   - Commit the uncommitted collapsible sidebar + Simple/Advanced removal changes.
   - Start `pnpm dev` and visually verify the layout, panel resizing, AG Grid inline editing, and ECharts rendering in a real browser.
2. **Complete Remaining Method-Type-Specific Tabs** (referencing `/home/xuanye/workspaces/pe/UV-Touch/TouchUI/src/ClientApp/src/views/MethodEditor/`):
   - **Time Drive**: `TimeDriveDataCollection` (wavelength, duration, time unit, sampling interval, response time, estimated points) + `Rate` (Slope Analysis / Endpoint Analysis, enzyme activity / substrate concentration parameters inline).
   - **Thermal Denaturation**: `Ramp` editable table + live **ECharts temperature-vs-time ramp curve** preview.
   - **Calibration Tab** (`StandardTable.jsx`): Standard summary grid + calibration curve ECharts preview (`a0..a3`, `R²`, residuals).
   - **Accessories Detail Forms**: Expand inline sub-forms for `AutoSampler` (interactive tray grid), `CellChanger` (active cell toggle matrix), `Peltier` / `RoutinePeltier`, `Sipper`, and `Stirrer`.
   - **Processing Pipeline**: Add remaining TouchUI processors (`Arithmetic`, `ConvertX`, `ConvertY`, `Difference`, `Interpolate`, plus full `PeakTable` & `Equation` column formatting).
3. **Sample Table Power Features**:
   - Real clipboard TSV/CSV paste (`onPaste` parsing multi-row/multi-column Excel data directly into AG Grid rows).
   - ES Data Protection (`isDataProtection`) interception triggering `ESignDialog` when editing protected cells.
   - Full `FormatTable` column visibility/custom field configuration and live replicate/control row generation.
4. **Backend Integration Layer**:
   - Align `src/schemas/methodSchema.ts` with TouchUI's `Types/methodSetting/methodTypes.ts` (`PbDtoMethodSettings`) and wire REST APIs (`methodServiceApi`, `taskApi`, `reportApi`) + SignalR instrument telemetry.

---

## 7. Quick Starter Prompt for Next Session

> Read `/home/xuanye/workspaces/pe/spectrum-uv/HANDOFF.md` first. Then commit the pending sidebar changes, start `pnpm dev` to visually review the current desktop Method Workbench, and let's continue iterating on [pick next item: e.g., TimeDrive/Thermal tabs, real Excel paste in Sample Table, or visual polish].
