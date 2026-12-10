---
version: 1
slug: "frontend-src-pages-overviewpage-tsx"
primary_target: "frontend/src/pages/OverviewPage.tsx"
related_targets: ["frontend/src/components/layout/AppShell.tsx","frontend/src/styles/workspace.css"]
---

# HomeFolio Frontend Redesign Surface Brief

- **Scope**: Whole web & macOS Electron frontend (`frontend/src/`) across all 7 routes (`/` Overview, `/analytics`, `/entry`, `/cashflow`, `/members`, `/import`, `/settings`).
- **Visitor mode**: Operate (desktop-first household wealth stewardship studio; dual Light & Dark flagship parity; 320px/768px/1440px zero horizontal overflow).
- **Audience & job**: Household financial steward reviewing family net worth, multi-currency exposure, target-ratio rebalance drift, and recurring monthly cashflow estimates on macOS Electron or local Web without cloud dependency.
- **Constraints**: Strict Electron CSP (`default-src 'self'`, `font-src 'self' data:`, zero external CDN requests), 126 Node unit tests + 21 Playwright E2E tests preserved, `prefers-reduced-motion` and WebGL fallback honored, `FRONTEND.md` 1.2.0 & `AGENTS.md` rules followed.
- **Craft bar references**: Skymetrics (editorial light/dark parity, striped conversion bars, semi-circle gauge), Fleet Route Optimization (magnetic focal hero card, clean Bento gutters, glowing chart endpoints), Tessera (recessed workspace framing, hairline grids, 100% stacked capacity bar, restrained aurora accents), Exylon / Executive Business Dashboard (diagonal hatch fills, corner `↗` jump chips, crisp floating tooltips), Prodify (collapsible sidebar, calm ambient polish).

## Direction contract

THESIS: HomeFolio is a quiet, sovereign desktop wealth studio—light Optical Prism clarity paired with dark Precision Vault depth—refusing the flat white-box enterprise admin template in favor of layered recessed framing, whisper hairlines, diagonal-hatched data density, and one restrained WebGL focal prism.

OWN-WORLD: Light mode uses cool mist tray `#F4F5F8`, pure white floating cards `#FFFFFF`, whisper borders `rgba(15,23,42,0.06)`, titanium ink `#0F172A`, and calibrated asset cobalt / net emerald / debt rose; Dark mode uses obsidian ground `#090B10`, stepped graphite cards `#11141C` / `#171B26`, specular top-edge `inset 0 1px 0 rgba(255,255,255,0.09)` highlights, and luminous semantic accents. Self-hosted geometric sans + tabular numerals with muted currency symbols and fractional decimals; consistent low-saturation color dots per household member; corner `↗` module links and `motion` sliding active pills.

STORY: On opening `/`, the user grasps exact household Net Worth, asset-vs-liability balance, monthly surplus rate, 90-day trajectory, Top 5 concentration, and any rebalance drift within two seconds, then drills cleanly into Analytics, Entry, Cashflow, Import, Members, or Settings via the collapsible rail or card `↗` links.

FIRST VIEWPORT: Dual-layer desktop shell (collapsible left rail with brand, grouped 7-route nav, and desktop update notice + framed workspace canvas). The borderless top utility header aligns the single-line page title on the left with the quick Light/Dark toggle (synced to `homefolio:appearance`) and two badges for base currency and FX source on the right. Below sits an 8:4 Bento hero row—Left: Net Worth Prism Vault card with headline tabular net worth, delta pill, lazy-loaded Three.js optical-prism refraction band (static SVG/CSS fallback on reduced motion), and 100% stacked Asset/Liability rail; Right: Monthly Cashflow Pulse card with semi-circular savings-rate gauge and nested income/expense wells—leading into a 7:5 Trend & Top 5 Holdings row and modular Rebalance Drift strip.

FORM: Optical Prism (Light) fused with Precision Vault (Dark) — candidate #7 raised with candidate #1 dark palette and Dribbble Bento craft bar; seed:b72d251795648854.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
