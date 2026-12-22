# Spectrum UV Desktop — Session Handoff

> **Last Updated:** 2026-12-22  
> **Reference TouchUI Codebase:** `TouchUI/src/ClientApp` in the `UV-Touch` repository.\
> **Design & Agent Contracts:** See [`DESIGN.md`](DESIGN.md) and [`AGENTS.md`](AGENTS.md)

---

## 1. Project Goal & Scope

Build a **desktop-first** frontend for the UV-Touch spectroscopy application, keeping **100% functional and ES (21 CFR Part 11) parity** with TouchUI while redesigning the UX for mouse/keyboard and widescreen laboratory workstations using the **Precision Scientific Workbench** design language (adapted from `flow-pilot/web`).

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
- **Excel-Like Sample Table (`SampleTableSection.tsx`, `samplePaste.ts`, `sampleEditing.ts`)**: AG Grid `singleClickEdit`, Tab/Enter flow, row drag-reorder, real clipboard TSV/CSV paste (`Ctrl+V` `onPaste` & `Paste Excel` button with permission fallback dialog, header auto-mapping, cell validation, overflow row appending, and atomic single Undo), ES Data Protection (`isDataProtection` / `protected`) interception via `ESignDialog` with signer + old→new Audit Trail logging for both single-cell edits and batch paste, dynamic accessory `Cell` column, and synced right-hand Inspector.
- **UV-Touch Data Processing & Equation Configuration (`ProcessingStudioSection.tsx`, `EquationEditor.tsx`, `ReferenceSpectrumDialog.tsx`)**: Accepted across 8 review rounds with full dual-chain (`preProcessChain` + `postProcessChain`) parity across all 6 method types and all 10 TouchUI operators (`Smooth`, `Derivative`, `Normalize`, `Arithmetic`, `Difference`, `ConvertX`, `ConvertY`, `Interpolate`, `PeakTable`, `Equation`). Includes:
  - 47-function AST equation engine (`equationEngine.ts`, `processingChain.ts`, `spectrumEngine.ts`) with unified runtime value types (`Scalar`, `NumericVector`, `Spectrum`, `SpectrumVector`, `Invalid`), sample-identity alignment for dynamic spectral arguments, strict member/non-member row semantics (`Sample`, `Standard`, `Blank`, `Control`, Sample Tags, reference broadcast), per-spectrum `MetaD` metadata resolution, and AST-to-Target-Table consistency across all 8 UV-Touch target tables plus `Pending`.
  - Inline + expanded 3-column **Equation Studio**: streamlined single-row inline toolbar (`Yval…`, `Spectrum`, `Insert ▾` popover, `Check`) with auto-focus on new equations, pristine-empty suppression, single-line diagnostics + character-level error selection, and `Yval`/`Xval` naming consistency; expanded Studio uses an isolated shadow-draft transaction (`Apply` validates current + downstream dependents and commits atomically as a single Undo entry without saving; `Cancel` rolls back formula edits while preserving prior inline edits and shared favorites/imported spectra; layered `Esc`/`×`/backdrop close with unsaved confirmation; outer `Ctrl+S`/`Ctrl+Z`/`Ctrl+Y`/`F5` shortcuts blocked; read-only `Close` mode) plus maximize/restore, collapsible side panels, grouped collapsible variables, categorized Function Library (`All / Spectroscopy / Statistics / Math & Trig`), continuous `Live Results` + `Downstream Impact` preview, and focus restoration.
  - Full-lifecycle per-`(methodId, chain, stepId)` `equationVarDrafts` isolation, roving-`tabIndex` Pipeline keyboard navigation (`ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter` into first editable parameter), compact `More` step menu (`Duplicate`, `Insert before`, `Move up/down`, `Delete` with downstream dependency confirmation), focused `Current | All results | Spectrum` equation preview (sticky Sample ID, auto-scroll to active column, explicit empty/disabled/invalid/missing-ref states), per-operator spectral preview summaries (`Normalize` ref/scale factor, `Arithmetic`/`Difference` constant or reference curve overlay, `ConvertX`/`ConvertY` original range & incompatible-unit raw overlay suppression, `Synthetic sample` + `Imported ref` provenance pills, and `PeakTable` row-click chart highlighting), blur-validated `DraftNumberInput` parameter fields, and `ReferenceSpectrumDialog` (`Import file`, single-select Ctrl lock, multi-insert without duplication, inline `Re-select` on invalid references).
- **Desktop Workbench Infrastructure**: Per-method Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), live Zod validation checklist with click-to-jump error pulse and character-span selection for formula diagnostics, ES lifecycle (`Draft` / `Unlocked` / `Locked` / `Reviewed` / `Approved`) with `ESignDialog` & `AuditTrailDialog`, and shortcuts (`Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+B`, `F5`).
- **Automated Verification**: `154` Vitest unit tests (`tests/*.test.ts`, including DTO bidirectional adapters, Service/Hardware/Auth contracts, Tasks & Results 6-table routing/temperature suites, and Instrument capabilities/session-isolation/self-check/HTTP/ESign/IPV/interlock/async-race suites) and `56` Playwright E2E tests (`pnpm test:e2e --workers=2`, covering `accessories.e2e.ts`, `dataCollection.e2e.ts`, `format.e2e.ts`, 7 split scenarios in `instrument.e2e.ts`, `methodTypes.e2e.ts`, `processing.e2e.ts`, `sampleTable.e2e.ts`, `tasks.e2e.ts`, and `telemetry.e2e.ts`).
- **Instrument Control Workspace (`/instrument`, `src/features/instrument/`, `src/contracts/instrumentContracts.ts`, `src/services/local/localInstrumentService.ts`, `src/services/http/httpInstrumentService.ts`, `src/services/local/localAuthService.ts`, `src/services/http/httpAuthService.ts`, `src/store/slices/instrumentSlice.ts`)**:
  - Replaced `/instrument` `ModulePlaceholder` in `src/app/WorkbenchRoutes.tsx` with a lazy-loaded 3-pane resizable **Instrument Control** workstation (`Pure Fleet List` + `Central Control Canvas with horizontal / responsive Accessories ▾ tabs` + `Single-view Instrument Inspector`), with deduped, out-of-order-safe workbench-startup connection initialization in `src/App.tsx` (`inFlightLoadPromise`, `instrumentsLoadSeq`, `instrumentsListEpoch`, `connectionSessionId`, and `instrumentTelemetry.instrumentId` alignment) so cold-starting on `/methods` enables `AutoZero` immediately and non-default connected instruments keep control & telemetry targets aligned.
  - **Fleet Registration, Session Isolation & Recovery**: Combines `flow-pilot-web` registration (`TCP/IP` + `COM`, `Physical` / `Simulator`, `Test Connection` verification, `Set as Default` / `Clear Default`, `Remove`) with TouchUI model capabilities (`Lambda 35 Peak` vs `Lambda 365 / 365+`), simulator accessory configuration, master-detail selection (with isolated right-click context menu and draft-preserving registration), `Switch Instrument?` confirmation, monotonic `connectionSessionId` + `instrumentsListEpoch` + per-section `sectionLoadSeq` guards (preventing stale background refreshes or late read/write responses from overwriting newer saved IPV/instrument states), and `instrumentStateUnknown` fail-safe locking across the entire workbench (Instrument, Methods `AutoZero` / `Start acquisition`, Tasks `Run Method`, `TopTelemetryBar` `Align`, `BottomStatusBar` `State Unverified` / `F5` hint, plus full-lifecycle `runMethodAsTask` / `abortTask` / `updateTaskLifecycleStatus` verification with `taskRunEpochs` preventing late `Complete` responses from resurrecting aborted tasks and blocking false success on rejected Aborts/Reviews/Approvals) with non-forced `Reconnect` recovery.
  - **Manual Control, Diagnostics & Two-Stage IPV**: Full TouchUI Manual Control parity (Wavelength `190–1100 nm`, Ordinate Mode `A/%T/E1/E2/%R`, model-specific Slit Width incl. `Two Fiber`, Response Time, `Alignment Mode (0 nm)` synced with `TopTelemetryBar` with per-instrument pre-align wavelength restoration, unsaved-draft `Align` guard, and optical-only real-time telemetry sync, UV/Vis Lamps & Lamp Changeover, `100%T`/`0%T` baseline rules) with string-draft strict validation, `Modified` / `Reset` dirty tracking, React 19 `<Activity>` cross-module draft preservation, two-phase `Preflight → Commit` atomic batch tab close (`DocumentTabBar` + `WorkbenchRoutes` + `getBlockedMethodTabClose`), `IInstrumentService.runSelfCheck` (model-specific 5/7-step checks, `Simulated` provenance badge, 60s HTTP timeout, idempotent result finalization decoupled from dialog close), `LampAfterSelfCheckDialog` (`Lambda 35 Peak`), and two-stage `InstrumentIpvDialog` (live `ipvTargetId` default sync, `Clear Default` preserved across saves, unified `PendingIpvBadge` distinguishing `Pending Signature` / `Saving` / `Re-run Required` across Dialog/Overview/Inspector, pre-await `runSessionId` binding on `Perform` → `IPV_PERFORM_START` + Store-persisted `pendingIpvResultByInstrument` with `Saving` lock & `performId`-matched cleanup → `Save Results (ES)` via `IPVPerformSave` / `IPV_RESULTS_SAVE` / TouchUI `/api/datastorage/ipv/savesetupresult` `BoolRes` `{ value: boolean }` parsing with shared `performGuid`, discarded-result save rejection, recovery across cancelled ES / failed saves / dialog reopen, and confirmed `Discard Result`).
  - **Unified Electronic Signature (`IAuthService` & Workbench-Level `ESignDialog`)**: Mounted `<ESignDialog />` once outside `<Activity>` in `src/app/WorkbenchRoutes.tsx` so all modules (`/instrument`, `/methods`, `/tasks`) can trigger 21 CFR Part 11 signatures directly; backed by `IAuthService` (`LocalAuthService` explicitly tagged `simulated: true`; `HttpAuthService` aligned to TouchUI `POST /api/eventlog/signature/sign` `SignRequestInfo` DTO with separate UI `actionLabel` vs backend `signatureName` / `auditCode` and `SignatureInfoModel` parsing, fail-closed verification, 15s timeout, locked inputs while verifying, request-generation cancellation guard, cleared password state, and `(instrumentId, connectionSessionId)` binding on calibration/IPV).
  - **Live Accessory Control & Interlocks**: Dynamic panels for `Peltier` (setpoint, monitor channels, probe offsets, Auto Tune, On/Off lock), `Cell Changer` (position move + ECharts peak-scan `Calibration` with 21 CFR Part 11 ES save `MulticellCalibrationSave` / `INS_MULTICELL_CAL_SAVE` and model capability enforcement), `Autosampler` (reusing `ITrayHardwareService` for tray layouts, custom tray import, `Goto Position`, and `Set Depth`), `Sipper` (`Fill` / `Flush` / `Sample Return` + pump speed validation), and `Stirrer`, all protected by unified store-level `Acquiring` / `Self-Check` / `instrumentStateUnknown` interlocks and `Promise.allSettled` partial-load resilience.
- **Tasks & Results Workspace (`/tasks`, `src/features/tasks/`, `src/utils/taskResults.ts`, `src/store/slices/taskSlice.ts`)**:
  - Replaced `/tasks` `ModulePlaceholder` in `src/app/WorkbenchRoutes.tsx` with a lazy-loaded 3-pane resizable **Tasks & Results** workstation (`Task Queue` + container-query `Results / Spectrum / Peak Table` canvas + collapsible `Execution Log & Equation Routing` dock).
  - Closed the **Method → Task → Results** loop through `ITaskService` (`LocalTaskService` / `HttpTaskService`), `taskSlice`, and `telemetrySlice`: methods can be launched from `/methods` (`Start acquisition (F5)` / `F5` with one-click `Open Tasks` toast action) or from `/tasks` (`Run Method` dialog with live validation & temperature controller preview), with live simulated execution progress, `Abort Task`, `Review` / `Approve` semantic task status badges (`TaskStatusBadge`), live `TopTelemetryBar` instrument status sync, and 21 CFR Part 11 Audit Trail logging.
  - Directly consumes `analyzeEquationTargetTable` from `src/utils/processingChain.ts` via `routeMethodEquationsToResultTables` to populate and switch all **6 canonical result tables** (`SampleResult`, `StandardResult`, `SampleReplicate`, `StandardReplicate`, `SampleCustom`, `StandardCustom`) using `useWorkbenchGridTheme` AG Grid styling, including replicate expansion, conditional formatting, and reserved/live measured temperature columns (`ActualTemp (°C)`, `CalcTemp (°C)`, `Monitor`, `Peltier Probe (°C)` for PTCK & Routine Peltier).
  - Supports **bidirectional highlighting** across Result Rows ↔ Spectrum Chart (`buildSpectrumChartOption` `'taskResults'` mode & `SpectrumChart` `onChartClick`) ↔ Peak Table AG Grid (`TaskSpectrumAndPeaks`), adapting cleanly via CSS container queries (`@container tasks-canvas`).
- **Contract Alignment, Service Boundaries & Modular Store Architecture**:
  - **TouchUI Wire Contracts (`src/contracts/`)**: Mirrors TouchUI `PbDtoMethodSettings`, `PbDtoMethod`, `PbDtoProcessChainSetting`, `PbDtoSample`, `PbDtoCalibration`, `PbDtoTask`, `DtoReport*`, and canonical enums verbatim (`touchUiEnums.ts`, `touchUiDtos.ts`), plus reserved hardware/file contracts (`hardwareContracts.ts`) for `.sp` binary spectrum decoding (`ISpectrumFileDecoder`), tray hardware layouts (`ITrayHardwareService` covering `S10` excluding `Lambda 35 Peak`, `S23`, `S25`, per-model `maxZ`, and custom tray import), and real-time / measured temperature telemetry (`RealTimeInstrumentTelemetry`, `PeltierTelemetrySnapshot`, `MeasuredSampleTemperature` for PTCK & Routine Peltier).
  - **Bidirectional DTO ↔ Domain Adapters (`src/adapters/`)**: Pure `methodRecordToDto` / `dtoToMethodRecord`, `processStepToDto` / `dtoToProcessStep`, and `buildProcessTaskRequest` handling all 6 method types, all 10 processing operators, TouchUI wire quirks (`operater`, `MSEquation`, `EnumSmoothType=3`, `EnumCurveTypes` Cubic=1/Quadratic=2, `isDisplayProble2`, `cellChanger.activeCells` bitmask, ARGB ↔ semantic tones), optional `filterDisabledSteps`, and backend-only field `MethodDtoPassthrough`.
  - **Switchable Local/HTTP Services (`src/services/`)**: Clean `IMethodService`, `ITaskService`, `IReportService`, `IInstrumentTelemetryService`, `ITrayHardwareService`, and `DefaultSpectrumDecoderRegistry` behind `WorkbenchServices` (`registry.ts`, defaulting to zero-network `'local'` mode and switchable to `'http'` TouchUI endpoints with `Authorization` + `signedTicket` headers).
  - **Modular Zustand Store (`src/store/`)**: Decomposed the 2,009-line monolith into 6 cohesive Zustand v5 slices (`uiSlice`, `librarySlice`, `documentSlice`, `processingSlice`, `complianceSlice`, `telemetrySlice`) + `seeds/methodSeeds.ts` + `types.ts`, keeping `useWorkbenchStore.ts` as a 44-line backward-compatible composition facade.

### Design System & Visual QA (`flow-pilot` Alignment)
- **Tokens & Dual-Mode Adapters**: [`src/theme/designTokens.ts`](src/theme/designTokens.ts) (synced with [`DESIGN.md`](DESIGN.md) including `badge-sm`), reactive MUI v9 [`createWorkbenchTheme(mode, density)`](src/theme/desktopTheme.ts), and theme/density-synced AG Grid [`useWorkbenchGridTheme`](src/theme/gridTheme.ts).
- **Portal-Safe CSS Variables**: All `--wb-*` custom properties and `color-scheme` hoisted to `:root` via `GlobalStyles` in [`src/App.tsx`](src/App.tsx); `0` hardcoded hex colors in `src/components/`.
- **Scientific ECharts & Semantic Status**: `animation: false`, scientific series palette (`teal`, `slate`, `amber`, `blue`, `violet`, `rose`) with dark variants, rotated left-margin Y-axis unit labels, `Synthetic preview` provenance pill, and non-purple ES status badges (`StatusBadge.tsx`).
- **Browser QA Verified**: Verified at `1440×900` and `1280×800` across Light/Dark and Standard/Compact with `0` console errors, `pnpm type-check && pnpm test && pnpm build`, and full `pnpm test:e2e` (`33` tests) passing.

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
│   ├── dtoAdapters.test.ts                         # TouchUI DTO <-> Domain bidirectional mapping & quirk tests
│   ├── services.test.ts                            # Local/HTTP services, SignalR mock, tray S10/maxZ & .sp contracts
│   ├── taskResults.test.ts                         # 6-table target routing, replicate/custom mapping & PTCK/Peltier temps
│   ├── instrument.test.ts                          # Instrument capabilities, strict validation, self-check & HTTP endpoint contracts
│   ├── instrument.e2e.ts                           # Instrument workspace, registration, manual control, self-check & accessories E2E
│   ├── tasks.e2e.ts                                # Tasks & Results closed-loop, 6-table switching & spectrum/peak linkage E2E
│   ├── processing.test.ts                          # Processing pipeline, 47-fn equation engine & draft tests
│   ├── processing.e2e.ts                           # 6 full Processing & Equation Studio browser E2E workflows
│   ├── sampleTable.e2e.ts                          # Clipboard TSV/CSV paste, single Undo & ES Data Protection E2E
│   └── *.test.ts / *.e2e.ts                        # Sample table, method types, accessories, format, library
└── src/
    ├── main.tsx                                    # Fonts, AG Grid module registration
    ├── index.css                                   # Root color-scheme, scrollbars, splitters, utility classes
    ├── vite-env.d.ts                               # Vite client types
    ├── App.tsx                                     # ThemeProvider, :root GlobalStyles, shell, modals, shortcuts
    ├── contracts/
    │   ├── touchUiEnums.ts                         # Canonical TouchUI wire enums (TS 7 / Vite 8 safe)
    │   ├── touchUiDtos.ts                          # PbDtoMethodSettings, PbDtoProcessChainSetting, Task/Report DTOs
    │   ├── hardwareContracts.ts                    # Reserved .sp decoder, tray hardware (S10/maxZ) & PTCK/Peltier contracts
    │   ├── instrumentContracts.ts                  # Instrument registration, manual control, self-check, IPV & accessory contracts
    │   └── index.ts
    ├── adapters/
    │   ├── processingAdapter.ts                    # Bidirectional 10-operator ProcessStep <-> PbDtoProcessChainSetting
    │   ├── methodAdapter.ts                        # Bidirectional MethodRecord <-> MethodDetailDto + ProcessTaskReq
    │   └── index.ts
    ├── services/
    │   ├── contracts.ts                            # IAuthService, IInstrumentService, IMethodService, ITaskService, IReportService, IInstrumentTelemetryService
    │   ├── registry.ts                             # Switchable Local/HTTP WorkbenchServices registry (default: 'local')
    │   ├── local/                                  # Deterministic Local/Mock Auth, Instrument, Method, Task, Report, Telemetry & Hardware impls
    │   ├── http/                                   # Fetch-based HttpClient & TouchUI endpoint adapters (incl. HttpAuthService & HttpInstrumentService)
    │   └── index.ts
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
    │   ├── samplePaste.ts                          # RFC-4180 TSV/CSV clipboard parser, cell validator & atomic paste planner
    │   ├── spectrumEngine.ts                       # Synthetic UV spectrum + processing pipeline + ECharts builder (incl. taskResults)
    │   └── taskResults.ts                          # 6-table equation routing, replicate/custom mapping & PTCK/Peltier temperatures
    ├── store/
    │   ├── useWorkbenchStore.ts                    # Backward-compatible Zustand v5 slice composition facade
    │   ├── types.ts                                # Shared store & slice interfaces
    │   ├── seeds/methodSeeds.ts                    # createMethodSeed, INITIAL_METHODS, INITIAL_AUDIT_LOGS, pref helpers
    │   └── slices/                                 # uiSlice, librarySlice, documentSlice, processingSlice, complianceSlice, telemetrySlice, taskSlice, instrumentSlice
    ├── features/
    │   ├── audit-trail/AuditTrailWorkspace.tsx     # Dedicated Audit Trail workspace
    │   ├── instrument/                             # InstrumentWorkspace, Fleet, Overview, ManualControl, dialogs & 5 accessory panels
    │   ├── methods/MethodsWorkspace.tsx            # Methods Explorer + Method Workbench + F5 task launch
    │   └── tasks/                                  # TasksWorkspace, TaskResultsTables (6-table AG Grid), TaskSpectrumAndPeaks, RunTaskDialog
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

Run these commands from the root of the `spectrum-uv` repository.

```bash
pnpm type-check                              # tsc --noEmit
pnpm test                                    # Vitest unit suite (154 tests)
pnpm build                                   # tsc --noEmit && vite build
pnpm test:e2e --workers=2                    # Full Playwright E2E suite (56 tests)
pnpm dev                                     # Local dev server (http://localhost:5173)
```

---

## 5. Prioritized Next Steps (Backlog)

1. **Completed Milestones (Reference)**:
   - Method-specific editors: Time Drive acquisition & Rate, Thermal Denaturation Ramp, and Calibration for both Quant types.
   - Data Processing & Equation Configuration: all 10 TouchUI operators, dual chains, 47-function AST engine, Equation Studio, reference spectrum import, isolated variable drafts, and Processing E2E (signed off in Round 8, commit `598e5f4`).
   - Processing UI/UX Polish Waves 1–3 (all 8 review items completed): streamlined inline `Insert ▾` toolbar, auto-focus & pristine-empty suppression, character-level error selection, Studio shadow-draft `Apply`/`Cancel` transaction with single Undo & shortcut isolation, maximize/collapsible panels/grouped variables/categorized functions/continuous `Live Results` + `Downstream Impact`, Pipeline `More` menu (`Duplicate`, `Insert before`, dependency delete confirm, `Enter`-to-param), focused `Current | All results | Spectrum` equation preview, per-operator spectral previews (`PeakTable` row-click chart highlight, `Normalize`/`Difference`/`ConvertX`/`ConvertY` summaries & raw-overlay suppression, `Synthetic sample` + `Imported ref` provenance), `DraftNumberInput` blur validation, and `Yval`/`Xval` naming normalization.
   - Sample Table Power Features & E2E Stabilization: aligned legacy E2E workspace tab & method type locators across `accessories.e2e.ts`, `dataCollection.e2e.ts`, and `methodTypes.e2e.ts` (all 31 Playwright tests green); replaced `handlePasteExcelDemo` with real TSV/CSV clipboard `onPaste` + `Paste Excel` button/fallback parsing (visible-column & header mapping, cell validation, atomic single Undo); integrated 21 CFR Part 11 ES Data Protection (`isDataProtection` / `protected`) interception via `ESignDialog` with signer & old→new Audit Trail logging for both single-cell edits and batch paste.
   - Architecture Upgrade (Contract Alignment, Services & Modular Store): added `src/contracts/` (TouchUI wire DTOs/enums + reserved `.sp`, tray `S10`/`maxZ`, and PTCK/Peltier temperature contracts), `src/adapters/` (bidirectional `MethodRecord` / `ProcessStep` ↔ `PbDtoMethodSettings` / `PbDtoProcessChainSetting` mapping), `src/services/` (switchable Local/HTTP `Method`, `Task`, `Report`, `Telemetry`, and `Hardware` services), and split `src/store/useWorkbenchStore.ts` (2,009 lines → 6 cohesive slices + seeds + 44-line compatible facade), verified with `108` Vitest + `31` Playwright tests.
   - Dedicated Tasks & Results Workspace (`/tasks`): replaced `/tasks` placeholder with full Method → Task → 6-Table Results closed loop (`taskSlice`, `taskResults.ts`, `TasksWorkspace`, `TaskResultsTables`, `TaskSpectrumAndPeaks`, `RunTaskDialog`, `TaskStatusBadge`); directly consumes `analyzeEquationTargetTable` for `SampleResult`, `StandardResult`, `SampleReplicate`, `StandardReplicate`, `SampleCustom`, `StandardCustom` AG Grids; supports bidirectional Result Row ↔ Spectrum Chart ↔ Peak Table highlighting, PTCK (`ActualTemp`/`CalcTemp`/`Monitor`) & Routine Peltier measured temperature columns, and container-query layouts; verified with `113` Vitest + `33` Playwright tests and Light/Dark × Standard/Compact visual QA (`0` console errors).
   - Dedicated Instrument Control Workspace (`/instrument`): replaced `/instrument` placeholder with 3-pane fleet/control/inspector workstation (`instrumentContracts.ts`, `LocalInstrumentService`, `HttpInstrumentService`, `LocalAuthService`, `HttpAuthService`, `instrumentSlice`, `InstrumentWorkspace`, `InstrumentFleetView`, `InstrumentOverviewSection`, `ManualControlSection`, `SelfCheckDialog`, `LampAfterSelfCheckDialog`, `InstrumentIpvDialog`, and 5 live accessory panels: `Peltier`, `Cell Changer` + ECharts calibration with ES save, `Autosampler` via `ITrayHardwareService`, `Sipper`, `Stirrer`); hardened across 10 collaborator review rounds through commit `391033d` (session isolation, `instrumentsListEpoch` refresh versioning, deduped boot init with telemetry target alignment, workbench-wide `instrumentStateUnknown` & `taskRunEpochs` strict Start/Complete/Abort/Review/Approve transitions, Align pre-align wavelength restore & draft guard, two-stage IPV pre-await `runSessionId` + `performGuid` persistence + `Saving` lock + discarded-save guard + TouchUI `BoolRes` `/api/datastorage/ipv/savesetupresult` parsing + unified `PendingIpvBadge`, two-phase `Preflight → Commit` atomic batch tab close, and 7 split E2E scenarios); verified with `154` Vitest + `56` Playwright E2E tests passing.
2. **Instrument Hardware & File Format Integration**:
   - Private `.sp` binary spectrum file decoding (deferred from Processing Sign-Off; current reference import supports strict two-column `.csv`/`.tsv`/`.txt`).
   - Integrate instrument tray service before enabling S10 (exclude Lambda 35 Peak), per-model `maxZ`, and custom tray import (current S23/S25 presets and 152 mm ceiling are local placeholders).
3. **Repo-Wide Polish, E2E Coverage & Optional Processing P3**:
   - Expand `tests/processing.e2e.ts` with remaining edge cases (duplicate-name/missing-Y CSV import cancel/reopen, mutually-exclusive operator param draft validation, and empty/disabled/long-name/>8-sample states).
   - Reconcile button casing (`DESIGN.md` sentence-case vs `AGENTS.md` / existing Title Case) in a single repo-wide microcopy pass rather than per-dialog edits.
   - Trim any remaining prototype explainer subtitles in workbench headers to match the minimal-copy rules in `AGENTS.md` and `DESIGN.md`.
   - Optional Processing P3 enhancements: resizable Equation Studio splitters with layout persistence, cross-method step copy/paste, and reusable processing chain templates.
4. **Live Backend & SignalR Activation**:
   - Wire `WorkbenchServices` `'http'` mode (`src/services/http/`) to live TouchUI REST endpoints and implement a concrete `@microsoft/signalr` transport for `IInstrumentTelemetryService` (`src/services/contracts.ts`) to feed `telemetrySlice` and `TopTelemetryBar`.

---

## 6. Quick Starter Prompt for Next Session

> Read `AGENTS.md`, `DESIGN.md`, and `HANDOFF.md` in the repository root. Then continue with the next prioritized item in the backlog (e.g., dedicated Results / Replicates / Custom workspaces, `.sp` binary spectrum decoding, or TouchUI backend integration) and verify with `pnpm type-check && pnpm test && pnpm build` plus `pnpm test:e2e`.
