---
name: 家底儿 · HomeFolio
description: Sovereign desktop household wealth studio pairing Optical Prism daylight clarity with Precision Vault obsidian depth.
colors:
  primary: "hsl(221.21 83.19% 53.33%)"
  primary-dark: "hsl(217.04 94.19% 66.27%)"
  positive: "hsl(158.23 75.61% 32.16%)"
  positive-ink: "hsl(158 77% 24%)"
  positive-dark: "hsl(157.66 66.82% 57.45%)"
  negative: "hsl(347.14 77.12% 46.27%)"
  negative-dark: "hsl(348.28 86.49% 70.98%)"
  warning: "hsl(32 88% 36%)"
  warning-dark: "hsl(41 92% 65%)"
  rail-light: "hsl(220 30% 96.08%)"
  canvas-light: "hsl(225 28.57% 97.25%)"
  card-light: "hsl(0 0% 100%)"
  well-light: "hsl(225 33.33% 97.65%)"
  ink-light: "hsl(222.22 47.37% 11.18%)"
  muted-light: "hsl(217.06 15.32% 43.53%)"
  border-light: "hsl(220 20% 89%)"
  rail-dark: "hsl(220 30% 3.92%)"
  canvas-dark: "hsl(222.86 24.14% 5.69%)"
  card-dark: "hsl(221.54 27.66% 9.22%)"
  well-dark: "hsl(224 26.32% 11.18%)"
  ink-dark: "hsl(210 40% 96.08%)"
  muted-dark: "hsl(218.18 17.28% 62.55%)"
  border-dark: "hsl(222 20% 18%)"
typography:
  display:
    fontFamily: "Plus Jakarta Sans Variable, PingFang SC, system-ui, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Plus Jakarta Sans Variable, PingFang SC, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Plus Jakarta Sans Variable, PingFang SC, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Plus Jakarta Sans Variable, PingFang SC, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Plus Jakarta Sans Variable, PingFang SC, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.02em"
  mono:
    fontFamily: "JetBrains Mono Variable, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
  xl: "16px"
  shell: "20px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "20px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.card-light}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "8px 16px"
  button-outline:
    backgroundColor: "{colors.card-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "8px 14px"
  card-default:
    backgroundColor: "{colors.card-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.xl}"
    padding: "20px"
  card-well:
    backgroundColor: "{colors.well-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.lg}"
    padding: "14px"
  nav-active:
    backgroundColor: "{colors.card-light}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "8px 11px"
  input-default:
    backgroundColor: "{colors.card-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "8px 12px"
---

# Design System: 家底儿 · HomeFolio

## Overview

**Creative North Star: "Optical Prism in Daylight, Precision Vault at Night"**

HomeFolio is designed as a quiet, sovereign desktop wealth studio for local-first household balance-sheet management. Rather than enclosing uniform widgets in heavy enterprise admin boxes, the workspace uses a recessed outer navigation tray paired with a framed inner canvas, whisper-quiet hairline borders, nested inner wells, and disciplined asymmetric Bento pacing.

In daylight (**Optical Prism**), cool mist neutrals recede so financial data—assets, liabilities, net worth, member dots, and multi-currency exposure—refracts cleanly across pure white cards. At night (**Precision Vault**), stepped obsidian-graphite planes with 1px top-edge specular highlights deliver calm, high-contrast legibility. One restrained WebGL optical prism anchors the Overview Net Worth Hero while degrading cleanly to a static vector prism under `prefers-reduced-motion` or missing WebGL.

**Key Characteristics:**
- Dual-layer framed desktop shell (`236px` expanded ↔ `72px` collapsed icon rail) with generous Bento gutters.
- Strict offline & Electron CSP compliance: all typography (`Plus Jakarta Sans Variable` and `JetBrains Mono Variable`) is locally self-hosted via Fontsource.
- Financial figures use `lining-nums tabular-nums` with muted currency affixes and fractional decimals (`FormattedAmount`).
- Subtle 45° diagonal hatch tracks (`.bg-hatch-subtle`) give gauges, allocation bars, and upload dropzones tactile precision.

## Colors

The palette stays strictly neutral across 90% of the chrome so semantic financial hues carry immediate, unambiguous meaning in both Light and Dark modes.

### Primary
- **Asset Cobalt** (`colors.primary` light / `colors.primary-dark` dark): Primary CTAs, active navigation icons, asset totals, and primary chart series.

### Secondary
- **Net Emerald** (`colors.positive` / `colors.positive-ink` light; `colors.positive-dark` dark): Net worth health, positive deltas, surplus savings gauge, and on-target badges.

### Tertiary
- **Liability Rose & Drift Amber** (`colors.negative` / `colors.warning` light; `colors.negative-dark` / `colors.warning-dark` dark): Liabilities, negative deltas, overweight/underweight rebalance alerts, and missing FX warnings.

### Neutral
- **Optical Mist & White Surfaces** (`colors.rail-light`, `colors.canvas-light`, `colors.card-light`, `colors.well-light`, `colors.ink-light`, `colors.muted-light`, `colors.border-light`): Recessed outer tray, framed canvas, floating white cards, subtle nested inner wells, high-contrast slate ink, and whisper hairlines.
- **Obsidian Vault Surfaces** (`colors.rail-dark`, `colors.canvas-dark`, `colors.card-dark`, `colors.well-dark`, `colors.ink-dark`, `colors.muted-dark`, `colors.border-dark`): Deep matte obsidian tray, stepped dark-graphite cards, elevated popovers, and moon-white foreground ink.

### Named Rules
**The Semantic Clarity Rule.** Blue encodes Assets/Income, Emerald encodes Net Worth/Surplus, and Rose encodes Liabilities/Expenses consistently across KPIs, badges, progress bars, and all 6 ECharts views.
**The Quiet Chrome Rule.** Navigation chrome, containers, and filter bars remain neutral; full-saturation fills are reserved for the single primary CTA per view and live data series.

## Typography

**Display & Body Font:** `Plus Jakarta Sans Variable` (locally bundled via Fontsource, falling back to `system-ui`, `-apple-system`, `PingFang SC`, `Hiragino Sans GB`, `Microsoft YaHei`, `sans-serif`).
**Numeric / Mono Font:** `JetBrains Mono Variable` (locally bundled via Fontsource, falling back to `ui-monospace`, `SFMono-Regular`, `monospace`).

**Character:** Geometric, crisp Latin numerals and labels paired seamlessly with native macOS/Chinese CJK legibility, engineered for rapid balance-sheet scanning.

### Hierarchy
- **Display** (`700`, `2.75rem`, `1.05` line-height, `-0.035em` tracking): Overview Net Worth hero figure (`FormattedAmount`).
- **Headline** (`700`, `1.75rem`, `1.2` line-height, `-0.025em` tracking): Route `PageHeader` titles.
- **Title** (`600`, `0.9375rem`, `1.35` line-height): Card headers and section titles.
- **Body** (`400`, `0.875rem`, `1.5` line-height): Table cells, form fields, and descriptive helper text.
- **Label** (`600`, `0.75rem`, `0.02em` tracking): Nav section captions, table headers, KPI kickers, and badges.

### Named Rules
**The Tabular Affix Rule.** Every monetary amount uses `tabular-nums`; headline and card amounts separate the bold integer core from muted, smaller (`0.67em`) currency symbols and fractional decimals without breaking copy/screen-reader continuity.

## Layout

- **Desktop Shell (`≥768px`)**: CSS Grid `236px minmax(0, 1fr)` (`72px minmax(0, 1fr)` when collapsed) over the recessed rail tray (`--rail-bg`). The main workspace sits inside a framed rounded sheet (`20px` radius, `10px` outer inset, `max-width: 1500px` centered content).
- **Overview Bento Grid**: Three-row asymmetric rhythm (`8:4` Net Worth Hero & Monthly Cashflow Pulse → `7:5` 90-Day Trend & Top 5 Holdings → Full-width modular Rebalance Drift cards) with `20px` gutters.
- **Settings Layout (`≥1024px`)**: Two-column `200px minmax(0, 1fr)` layout with a sticky left section-jump anchor nav and all 6 grouped settings cards mounted and accessible on the right.
- **Mobile (`320px–767px`)**: Sticky frosted top bar (`backdrop-filter: blur(12px)`) with menu button, page title, and quick theme toggle; native `<dialog>` navigation drawer; single-column zero-horizontal-overflow reflow.

## Elevation & Depth

HomeFolio uses a **hybrid tonal + whisper-shadow** system: recessed outer tray → framed canvas → floating cards → nested inner wells.

### Shadow Vocabulary
- **Card Shadow Light** (`0 1px 2px rgb(15 23 42 / 0.035), 0 8px 22px -15px rgb(15 23 42 / 0.22)`): Gentle ambient lift for floating cards on the cool-mist canvas.
- **Card Shadow Dark** (`inset 0 1px 0 rgb(255 255 255 / 0.075), 0 12px 30px -17px rgb(0 0 0 / 0.78)`): Crisp top-edge specular rim paired with deep ambient grounding on obsidian.
- **Primary Button Depth** (`inset 0 1px 0 rgb(255 255 255 / 0.18), 0 2px 4px rgb(15 23 42 / 0.12)`): Subtle tactile specular edge for primary actions.
- **Elevated Popover/Dialog** (`--shadow-elevated`): Modal dialogs, drawers, and floating ECharts tooltips.

### Named Rules
**The Specular Rim Rule.** In dark mode, elevation comes from stepped graphite lightness plus a `1px` top inset highlight—never muddy thick gray outlines or neon outer glow.

## Shapes

- **Shell Frame**: Generous `20px` (`1.25rem`) desktop canvas radius.
- **Cards & Dialogs**: Soft `16px` (`1rem`) corners (`0` radius on right-docked full-height drawers).
- **Nested Wells & Inputs**: Crisp `12px` (`0.75rem`) corners (`--radius`).
- **Buttons & Active Nav Pills**: Compact `10px` (`0.625rem`) corners; status badges and filter chips use full pills (`9999px`).
- **Diagonal Hatch Tracks**: Repeating `-45deg` 1px hairline hatch (`.bg-hatch-subtle`) on empty progress tracks, semi-circle gauge tracks, and file upload dropzones.

## Components

### Buttons
- **Shape:** Gently rounded (`10px` radius), `40px` default height (`36px` small, `40×40px` icon).
- **Primary:** Cobalt fill with subtle top sheen gradient and specular top inset shadow; gentle elevation shadow on hover.
- **Secondary / Outline / Ghost:** Crisp card-surface outline buttons and soft hover ghost buttons; all interactive states include visible `2px` focus rings.

### Cards / Containers
- **Corner Style:** `16px` rounded containers with whisper hairline borders (`border-border/70`) and theme-calibrated elevation.
- **Internal Structure:** Generous `20–24px` padding, optional nested `.ledger-well` inner sub-cards (`12px` radius) for secondary metrics, and subtle corner `↗` (`ArrowUpRight`) jump buttons on modular overview cards.

### Inputs / Fields
- **Style:** `40px` height (`h-10`), `12px` radius, hairline border, strictly equal height across `Input`, `Select`, and `SearchableSelect`.
- **Focus:** `2px` primary focus ring with crisp offset.

### Navigation & Segmented Controls
- **Sidebar:** Grouped 7-route navigation (`核心工作台`, `账本管理`, `系统`) with a `motion` `layoutId="nav-active-indicator"` floating white/graphite active pill, collapsible to a `72px` icon rail while keeping full accessible link names (`sr-only` + `title`).
- **Segmented Controls:** Recessed track (`.ledger-segments`, zero bottom border) with spring-animated floating active pill for Analytics sub-views and Import modes.

### Signature Components
- **PrismVaultCanvas**: Lazy-loaded native `three` GLSL fragment shader rendering a calm, pointer-tilting optical refraction prism inside the Overview Net Worth Hero, automatically paused on hidden tabs and falling back to a crisp static vector prism under `prefers-reduced-motion: reduce` or missing WebGL (zero Three.js chunk download when reduced motion is enabled).
- **SavingsGauge & BalanceRatioBar**: Semi-circular hatched-track SVG gauge for Monthly Savings Rate and 100% stacked Asset/Liability ratio bar with vertical tick dividers.
- **Member Identity Dots**: Deterministic 6-color low-saturation identity dots (`memberColors.ts`) unifying member attribution across Overview, Entry, Cashflow, and Members.

## Do's and Don'ts

### Do:
- **Do** keep `PageHeader` and `分析视图` navigation free of `border-bottom` rules (`border-bottom-width: 0px`) to preserve clean visual framing and E2E shell invariants.
- **Do** bundle all fonts, icons, and WebGL shaders locally with zero external CDN requests so Electron CSP (`default-src 'self'`) stays intact.
- **Do** preserve native `<dialog>` modality, `ChartFrame` `<figure>` + `<details>` accessible data tables, and `prefers-reduced-motion` static fallbacks across all animations and WebGL surfaces.
- **Do** route all theme changes through the `homefolio:appearance` custom event so topbar quick toggle and Settings `显示主题` stay synchronized across reloads.

### Don't:
- **Don't** place decorative `<svg>` elements inside `<figure>` tags on `/analytics` or break exported layout constants in `chartOptionLayout.ts`.
- **Don't** use loud full-saturation colored pill bricks for inactive or multi-select member filter chips—use neutral chips with member identity dots and soft tinted active states.
- **Don't** introduce heavy 3D charts or continuous unthrottled WebGL loops; keep WebGL demand-driven and restricted to the single Overview focal surface.
