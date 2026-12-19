# Spectrum UV Desktop — Session Handoff

> **Last Updated:** 2026-12-19  
> **Project Path:** `/home/xuanye/workspaces/pe/spectrum-uv`  
> **Reference TouchUI Codebase:** `/home/xuanye/workspaces/pe/UV-Touch/TouchUI/src/ClientApp`  
> **Design & Agent Contracts:** See [`DESIGN.md`](DESIGN.md) and [`AGENTS.md`](AGENTS.md)

---

## 1. Project Goal & Scope

Build a **desktop-first** frontend for the UV-Touch spectroscopy application in `/home/xuanye/workspaces/pe/spectrum-uv`, keeping **100% functional and ES (21 CFR Part 11) parity** with TouchUI while redesigning the UX for mouse/keyboard and widescreen laboratory workstations using the **Precision Scientific Workbench** design language (adapted from `flow-pilot/web`).

**Current milestone:** Working interactive **Method Creation & Method Editing** workbench built on the production tech stack, aligned with `DESIGN.md` and browser-verified across Light/Dark themes and Standard/Compact densities.

---

## 2. Completed Baseline

### Product & UX Architecture
- **Full English Laboratory UI**: `0` Chinese characters across `src/` and `index.html`.
- **Collapsible 11-Module System Sidebar (`SystemSidebar.tsx`)**: `196px` expanded / `48px` icon rail (`Ctrl+B` or header/footer trigger) mirroring TouchUI's modules (*Laboratory*: Instrument, Methods, Tasks, IPV; *Analysis & Reports*: Reports, Report Templates, Query; *Compliance & System*: Audit Trail, Recycle Bin, Administration, My Profile).
- **Direct Desktop Navigation**: No Simple/Advanced mode toggle; all sections for the active method type are directly reachable from the workbench section tree.
- **MDI Document Tabs (`DocumentTabBar.tsx`)**: Square chrome tabs (`36px`) with top accent indicator, unsaved caution dot, read-only lock icon, independent close button hit target, and keyboard arrow/Home/End navigation.
- **3-Pane Methods Library (`MethodsExplorer.tsx`)**: Resizable Library Folders tree + AG Grid method table (double-click to open, search/type filter, favorites) + docked Method Inspector.
- **3-Mode New Method Wizard (`NewMethodDialog.tsx`)**: Blank (enforces `Lambda 35 Peak` disabling `ThermalDenaturation`), Clone Existing, and Import `.wlmx`.
- **Inline Parameter Editors**: Multi-card single-view forms (`DataCollectionSection`, `BeerLawQuantSection`, `SecondarySections`) replacing TouchUI modal chains, with cross-field rules (`E1`/`E2` disables 100%T/0%T baseline; Scan Speed constrains Data Interval; live point and scan-time estimates).
- **Excel-Like Sample Table (`SampleTableSection.tsx`)**: AG Grid `singleClickEdit`, Tab/Enter flow, row drag-reorder, Excel batch paste demo, dynamic accessory `Cell` column, and synced right-hand Inspector.
- **UV-Touch Data Processing & Equation Configuration (`ProcessingStudioSection.tsx`, `EquationEditor.tsx`, `ReferenceSpectrumDialog.tsx`)**: Accepted across 8 review rounds with full dual-chain (`preProcessChain` + `postProcessChain`) parity across all 6 method types and all 10 TouchUI operators (`Smooth`, `Derivative`, `Normalize`, `Arithmetic`, `Difference`, `ConvertX`, `ConvertY`, `Interpolate`, `PeakTable`, `Equation`). Includes:
  - 47-function AST equation engine (`equationEngine.ts`, `processingChain.ts`, `spectrumEngine.ts`) with unified runtime value types (`Scalar`, `NumericVector`, `Spectrum`, `SpectrumVector`, `Invalid`), sample-identity alignment for dynamic spectral arguments, strict member/non-member row semantics (`Sample`, `Standard`, `Blank`, `Control`, Sample Tags, reference broadcast), per-spectrum `MetaD` metadata resolution, and AST-to-Target-Table consistency across all 8 UV-Touch target tables plus `Pending`.
  - Inline + expanded 3-column **Equation Studio**: streamlined single-row inline toolbar (`Yval…`, `Spectrum`, `Insert ▾` popover, `Check`) with auto-focus on new equations, pristine-empty suppression, single-line diagnostics + character-level error selection, and `Yval`/`Xval` naming consistency; expanded Studio uses an isolated shadow-draft transaction (`Apply` validates current + downstream dependents and commits atomically as a single Undo entry without saving; `Cancel` rolls back formula edits while preserving prior inline edits and shared favorites/imported spectra; layered `Esc`/`×`/backdrop close with unsaved confirmation; outer `Ctrl+S`/`Ctrl+Z`/`Ctrl+Y`/`F5` shortcuts blocked; read-only `Close` mode) plus maximize/restore, collapsible side panels, grouped collapsible variables, categorized Function Library (`All / Spectroscopy / Statistics / Math & Trig`), continuous `Live Results` + `Downstream Impact` preview, and focus restoration.
  - Full-lifecycle per-`(methodId, chain, stepId)` `equationVarDrafts` isolation, roving-`tabIndex` Pipeline keyboard navigation (`ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter` into first editable parameter), compact `More` step menu (`Duplicate`, `Insert before`, `Move up/down`, `Delete` with downstream dependency confirmation), focused `Current | All results | Spectrum` equation preview (sticky Sample ID, auto-scroll to active column, explicit empty/disabled/invalid/missing-ref states), per-operator spectral preview summaries (`Normalize` ref/scale factor, `Arithmetic`/`Difference` constant or reference curve overlay, `ConvertX`/`ConvertY` original range & incompatible-unit raw overlay suppression, `Synthetic sample` + `Imported ref` provenance pills, and `PeakTable` row-click chart highlighting), blur-validated `DraftNumberInput` parameter fields, and `ReferenceSpectrumDialog` (`Import file`, single-select Ctrl lock, multi-insert without duplication, inline `Re-select` on invalid references).
- **Desktop Workbench Infrastructure**: Per-method Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), live Zod validation checklist with click-to-jump error pulse and character-span selection for formula diagnostics, ES lifecycle (`Draft` / `Unlocked` / `Locked` / `Reviewed` / `Approved`) with `ESignDialog` & `AuditTrailDialog`, and shortcuts (`Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+B`, `F5`).
- **Automated Verification**: `87` Vitest unit tests (`tests/*.test.ts`) and dedicated Playwright E2E coverage (`tests/processing.e2e.ts`, 6 full workflows including `T05` Studio shadow draft and `T09`/`PV-01` read-only Studio + PeakTable/ConvertX verified on Vite dev and production preview).

### Design System & Visual QA (`flow-pilot` Alignment)
- **Tokens & Dual-Mode Adapters**: [`src/theme/designTokens.ts`](src/theme/designTokens.ts) (synced with [`DESIGN.md`](DESIGN.md) including `badge-sm`), reactive MUI v9 [`createWorkbenchTheme(mode, density)`](src/theme/desktopTheme.ts), and theme/density-synced AG Grid [`useWorkbenchGridTheme`](src/theme/gridTheme.ts).
- **Portal-Safe CSS Variables**: All `--wb-*` custom properties and `color-scheme` hoisted to `:root` via `GlobalStyles` in [`src/App.tsx`](src/App.tsx); `0` hardcoded hex colors in `src/components/`.
- **Scientific ECharts & Semantic Status**: `animation: false`, scientific series palette (`teal`, `slate`, `amber`, `blue`, `violet`, `rose`) with dark variants, rotated left-margin Y-axis unit labels, `Synthetic preview` provenance pill, and non-purple ES status badges (`StatusBadge.tsx`).
- **Browser QA Verified**: Verified at `1440×900` and `1280×800` across Light/Dark and Standard/Compact with `0` console errors, `pnpm type-check && pnpm test && pnpm build`, and `tests/processing.e2e.ts` passing.

---

## 3. Repository Structure

```text
spectrum-uv/
├── AGENTS.md                                       # Agent instructions, UI invariants, stack gotchas
├── DESIGN.md                                       # Precision Scientific Workbench spec & YAML tokens
├── HANDOFF.md                                      # Current session handoff and prioritized backlog
├── index.html
├── package.json
├── playwright.config.ts                            # Playwright E2E config (port 5175, --bypass-lock)
├── tsconfig.json
├── vite.config.ts
├── tests/
│   ├── processing.test.ts                          # Processing pipeline, 47-fn equation engine & draft tests
│   ├── processing.e2e.ts                           # 6 full Processing & Equation Studio browser E2E workflows
│   └── *.test.ts / *.e2e.ts                        # Sample table, method types, accessories, format, library
└── src/
    ├── main.tsx                                    # Fonts, AG Grid module registration
    ├── index.css                                   # Root color-scheme, scrollbars, splitters, utility classes
    ├── vite-env.d.ts                               # Vite client types
    ├── App.tsx                                     # ThemeProvider, :root GlobalStyles, shell, modals, shortcuts
    ├── theme/
    │   ├── designTokens.ts                         # Canonical Light/Dark, Density, Series, Radii, Motion tokens
    │   ├── desktopTheme.ts                         # Reactive MUI v9 theme adapter
    │   └── gridTheme.ts                            # Theme- & density-aware AG Grid Quartz hook
    ├── schemas/
    │   ├── methodSchema.ts                         # Zod schemas, domain constants, validateMethodRecord()
    │   └── processingSchema.ts                     # 10 processing step schemas, Equation & ReferenceSpectrum types
    ├── utils/
    │   ├── equationEngine.ts                       # 47-fn AST parser, unified runtime evaluator, syntax diagnostics
    │   ├── processingChain.ts                      # Dual-chain rules, unit/range propagation, AST Target Table inference
    │   └── spectrumEngine.ts                       # Synthetic UV spectrum + processing pipeline + ECharts builder
    ├── store/useWorkbenchStore.ts                  # Zustand store (tabs, undo/redo, isolated var drafts, ES)
    └── components/
        ├── common/
        │   ├── ResizeHandle.tsx                    # react-resizable-panels v4 Separator
        │   ├── SpectrumChart.tsx                   # Responsive ECharts v6 wrapper
        │   └── StatusBadge.tsx                     # Semantic ES status & method type badges
        ├── layout/
        │   ├── TopTelemetryBar.tsx                 # 34px telemetry bar + Align + Density + Theme toggle
        │   ├── SystemSidebar.tsx                   # Collapsible 11-module chrome navigation (196px / 48px)
        │   ├── ModulePlaceholder.tsx               # Placeholder views + inline Audit Trail view
        │   ├── DocumentTabBar.tsx                  # Square-tab MDI strip with keyboard nav
        │   └── BottomStatusBar.tsx                 # 25px status, dirty/validation dots, Audit dialog trigger
        ├── dialogs/
        │   ├── NewMethodDialog.tsx                 # Blank / Clone / Import .wlmx wizard
        │   ├── SaveMethodDialog.tsx                # Save / Save As with folder selector & flags
        │   ├── ESignDialog.tsx                     # 21 CFR Part 11 ES signature dialog
        │   ├── FormatTableDialog.tsx               # Sample table format configuration
        │   └── AuditTrailDialog.tsx                # ES Audit Trail viewer modal
        ├── explorer/
        │   └── MethodsExplorer.tsx                 # 3-pane Methods library (Folders + AG Grid + Inspector)
        └── workbench/
            ├── MethodWorkbench.tsx                 # Command bar + 3-pane resizable method workbench
            ├── RightContextDock.tsx                # Preview (ECharts) / Inspector / SOP / Live Validation
            ├── processing/
            │   ├── EquationEditor.tsx              # Inline + expanded 3-column Equation Studio
            │   ├── ProcessingStepParams.tsx        # Parameter editors for all 9 spectral/peak operators
            │   ├── ProcessingPreviewPane.tsx       # Live raw/processed spectrum, peak table & equation preview
            │   └── ReferenceSpectrumDialog.tsx     # Single/multi reference spectrum picker + CSV/TSV/TXT import
            └── sections/
                ├── SampleTableSection.tsx          # AG Grid inline-editable sample table
                ├── DataCollectionSection.tsx       # Inline 4-card Data Collection (Scan & Wavelength)
                ├── BeerLawQuantSection.tsx         # Inline 4-card Beer's Law Quant
                ├── ProcessingStudioSection.tsx     # Container-query Processing Pipeline Studio + keyboard nav
                ├── AccessoriesSection.tsx          # Model-specific accessories and sample defaults
                └── SecondarySections.tsx           # Corrections, Output & Options
```

---

## 4. Verification Commands

```bash
cd /home/xuanye/workspaces/pe/spectrum-uv
pnpm type-check                              # tsc --noEmit
pnpm test                                    # Vitest unit suite (87 tests)
pnpm build                                   # tsc --noEmit && vite build
pnpm exec playwright test tests/processing.e2e.ts  # Processing & Equation Studio E2E (6 workflows)
pnpm dev                                     # Local dev server (http://localhost:5173)
```

---

## 5. Prioritized Next Steps (Backlog)

1. **Completed Milestones (Reference)**:
   - Method-specific editors: Time Drive acquisition & Rate, Thermal Denaturation Ramp, and Calibration for both Quant types.
   - Data Processing & Equation Configuration: all 10 TouchUI operators, dual chains, 47-function AST engine, Equation Studio, reference spectrum import, isolated variable drafts, and Processing E2E (signed off in Round 8, commit `598e5f4`).
   - Processing UI/UX Polish Waves 1–3 (all 8 review items completed): streamlined inline `Insert ▾` toolbar, auto-focus & pristine-empty suppression, character-level error selection, Studio shadow-draft `Apply`/`Cancel` transaction with single Undo & shortcut isolation, maximize/collapsible panels/grouped variables/categorized functions/continuous `Live Results` + `Downstream Impact`, Pipeline `More` menu (`Duplicate`, `Insert before`, dependency delete confirm, `Enter`-to-param), focused `Current | All results | Spectrum` equation preview, per-operator spectral previews (`PeakTable` row-click chart highlight, `Normalize`/`Difference`/`ConvertX`/`ConvertY` summaries & raw-overlay suppression, `Synthetic sample` + `Imported ref` provenance), `DraftNumberInput` blur validation, and `Yval`/`Xval` naming normalization.
2. **Dedicated Results / Replicates / Custom Workspaces (Deferred from Processing Sign-Off)**:
   - Build multi-table Results views (`SampleResult`, `StandardResult`, `SampleReplicate`, `StandardReplicate`, `SampleCustom`, `StandardCustom`) consuming the Target Table metadata already persisted by `analyzeEquationTargetTable`.
   - Add measured temperatures during acquisition integration (PTCK `ActualTemp` / `CalcTemp` / `Monitor`; Routine Peltier block & external probe temperatures).
3. **Sample Table Power Features**:
   - Real clipboard TSV/CSV paste (`onPaste` parsing multi-row/multi-column Excel data directly into AG Grid rows).
   - ES Data Protection (`isDataProtection`) interception triggering `ESignDialog` when editing protected cells.
4. **Instrument Hardware & File Format Integration**:
   - Private `.sp` binary spectrum file decoding (deferred from Processing Sign-Off; current reference import supports strict two-column `.csv`/`.tsv`/`.txt`).
   - Integrate instrument tray service before enabling S10 (exclude Lambda 35 Peak), per-model `maxZ`, and custom tray import (current S23/S25 presets and 152 mm ceiling are local placeholders).
5. **Repo-Wide Polish, E2E Coverage & Optional Processing P3**:
   - Expand `tests/processing.e2e.ts` with remaining edge cases (duplicate-name/missing-Y CSV import cancel/reopen, mutually-exclusive operator param draft validation, and empty/disabled/long-name/>8-sample states).
   - Update legacy E2E locators in `tests/accessories.e2e.ts`, `tests/dataCollection.e2e.ts`, and `tests/methodTypes.e2e.ts` where document tabs are still queried via `getByRole('tab', ...)` instead of `Open workspaces` buttons.
   - Reconcile button casing (`DESIGN.md` sentence-case vs `AGENTS.md` / existing Title Case) in a single repo-wide microcopy pass rather than per-dialog edits.
   - Trim any remaining prototype explainer subtitles in workbench headers to match the minimal-copy rules in `AGENTS.md` and `DESIGN.md`.
   - Optional Processing P3 enhancements: resizable Equation Studio splitters with layout persistence, cross-method step copy/paste, and reusable processing chain templates.
6. **Backend Integration Layer**:
   - Align `src/schemas/methodSchema.ts` & `src/schemas/processingSchema.ts` with TouchUI's `Types/methodSetting/methodTypes.ts` (`PbDtoMethodSettings`) and wire REST APIs (`methodServiceApi`, `taskApi`, `reportApi`) + SignalR instrument telemetry.

---

## 6. Quick Starter Prompt for Next Session

> Read `/home/xuanye/workspaces/pe/spectrum-uv/AGENTS.md`, `DESIGN.md`, and `HANDOFF.md`. Then continue with the next prioritized item in the backlog (e.g., dedicated Results / Replicates / Custom workspaces, Sample Table Excel clipboard paste & ES Data Protection, or legacy E2E tab locator cleanup) and verify with `pnpm type-check && pnpm test && pnpm build` plus Playwright E2E.
