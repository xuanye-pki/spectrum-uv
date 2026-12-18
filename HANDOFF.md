# Spectrum UV Desktop — Session Handoff

> **Last Updated:** 2026-12-18  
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
- **Container-Query Processing Pipeline Studio (`ProcessingStudioSection.tsx`)**: Ordered pipeline list + inline parameter controls (slider / monospace formula chips) + live ECharts Raw vs. Processed spectrum and detected peak table, adapting via `@container` queries when side docks are open.
- **Desktop Workbench Infrastructure**: Per-method Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), live Zod validation checklist with click-to-jump error pulse, ES lifecycle (`Draft` / `Unlocked` / `Locked` / `Reviewed` / `Approved`) with `ESignDialog` & `AuditTrailDialog`, and shortcuts (`Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+B`, `F5`).

### Design System & Visual QA (`flow-pilot` Alignment)
- **Tokens & Dual-Mode Adapters**: [`src/theme/designTokens.ts`](src/theme/designTokens.ts), reactive MUI v9 [`createWorkbenchTheme(mode, density)`](src/theme/desktopTheme.ts), and theme/density-synced AG Grid [`useWorkbenchGridTheme`](src/theme/gridTheme.ts).
- **Portal-Safe CSS Variables**: All `--wb-*` custom properties and `color-scheme` hoisted to `:root` via `GlobalStyles` in [`src/App.tsx`](src/App.tsx); `0` hardcoded hex colors in `src/components/`.
- **Scientific ECharts & Semantic Status**: `animation: false`, scientific series palette (`teal`, `slate`, `amber`, `blue`, `violet`, `rose`) with dark variants, rotated left-margin Y-axis unit labels, `Synthetic preview` provenance pill, and non-purple ES status badges (`StatusBadge.tsx`).
- **Browser QA Verified**: Verified at `1440×900` across Light/Dark and Standard/Compact with `0` console errors and `pnpm type-check && pnpm build` passing.

---

## 3. Repository Structure

```text
spectrum-uv/
├── AGENTS.md                                       # Agent instructions, UI invariants, stack gotchas
├── DESIGN.md                                       # Precision Scientific Workbench spec & YAML tokens
├── HANDOFF.md                                      # Current session handoff and prioritized backlog
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx                                    # Fonts, AG Grid module registration
    ├── index.css                                   # Root color-scheme, scrollbars, splitters, utility classes
    ├── vite-env.d.ts                               # Vite client types
    ├── App.tsx                                     # ThemeProvider, :root GlobalStyles, shell, modals, shortcuts
    ├── theme/
    │   ├── designTokens.ts                         # Canonical Light/Dark, Density, Series, Radii, Motion tokens
    │   ├── desktopTheme.ts                         # Reactive MUI v9 theme adapter
    │   └── gridTheme.ts                            # Theme- & density-aware AG Grid Quartz hook
    ├── schemas/methodSchema.ts                     # Zod schemas, domain constants, validateMethodRecord()
    ├── utils/spectrumEngine.ts                     # Synthetic UV spectrum + processing math + ECharts builder
    ├── store/useWorkbenchStore.ts                  # Zustand store (theme, density, tabs, sidebar, undo/redo, ES)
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
            └── sections/
                ├── SampleTableSection.tsx          # AG Grid inline-editable sample table
                ├── DataCollectionSection.tsx       # Inline 4-card Data Collection (Scan & Wavelength)
                ├── BeerLawQuantSection.tsx         # Inline 4-card Beer's Law Quant
                ├── ProcessingStudioSection.tsx     # Container-query Processing Pipeline Studio + ECharts
                ├── AccessoriesSection.tsx          # Model-specific accessories and sample defaults
                └── SecondarySections.tsx           # Corrections, Output & Options
```

---

## 4. Verification Commands

```bash
cd /home/xuanye/workspaces/pe/spectrum-uv
pnpm type-check   # tsc --noEmit
pnpm build        # tsc --noEmit && vite build
pnpm dev          # Local dev server (http://localhost:5173)
```

---

## 5. Prioritized Next Steps (Backlog)

1. **Method-specific editors implemented**: Time Drive acquisition and Rate, Thermal Denaturation Ramp, and Calibration for both Quant types. Ramp previews use programmed rates in °C/min. Calibration uses manually entered standard responses until instrument integration.
2. **Sample Table Power Features**:
   - Real clipboard TSV/CSV paste (`onPaste` parsing multi-row/multi-column Excel data directly into AG Grid rows).
   - ES Data Protection (`isDataProtection`) interception triggering `ESignDialog` when editing protected cells.
   - Full `FormatTable` dynamic column visibility/custom fields and live replicate/control row generation.
3. **Accessories and additional processors**:
   - Method editing supports model-specific controls and dynamic sample columns. Current S23/S25 tray presets and the 152 mm depth ceiling are local placeholders. Integrate the instrument tray service before enabling S10 (exclude Lambda 35 Peak), per-model maxZ and custom tray import.
   - Add measured temperatures to the results workspace during acquisition integration. PTCK supplies ActualTemp, CalcTemp and Monitor (thermal methods use Monitor only). Routine Peltier supplies actual block temperature when control is enabled and external temperature when the probe is enabled. Only target temperature belongs in routine sample entry.
   - Remaining TouchUI processing steps (`Arithmetic`, `ConvertX`, `ConvertY`, `Difference`, `Interpolate`, plus full `PeakTable` & `Equation` column formatting).
4. **Minimal Interface Copy Pass**:
   - Trim remaining prototype explainer subtitles in workbench section headers (`SampleTableSection`, `DataCollectionSection`, `BeerLawQuantSection`, `ProcessingStudioSection`, `SecondarySections`, `RightContextDock`) to match the minimal-copy principle in `AGENTS.md` and `DESIGN.md`.
5. **Backend Integration Layer**:
   - Align `src/schemas/methodSchema.ts` with TouchUI's `Types/methodSetting/methodTypes.ts` (`PbDtoMethodSettings`) and wire REST APIs (`methodServiceApi`, `taskApi`, `reportApi`) + SignalR instrument telemetry.

---

## 6. Quick Starter Prompt for Next Session

> Read `/home/xuanye/workspaces/pe/spectrum-uv/AGENTS.md`, `DESIGN.md`, and `HANDOFF.md`. Then continue with the next prioritized item in the backlog (e.g., Time Drive + Thermal Denaturation tabs, Calibration curve preview, or real Excel clipboard paste in Sample Table) and verify with `pnpm type-check && pnpm build` plus browser visual QA.
