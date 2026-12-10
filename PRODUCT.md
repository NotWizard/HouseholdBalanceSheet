# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary user**: A household financial steward (individual or family decision-maker) running HomeFolio primarily on macOS desktop (Electron `.app` DMG) or a wide desktop browser via the local Web launcher, with occasional narrow-viewport viewing.
- **Usage scene**: Periodic (weekly/monthly) balance-sheet reviews, multi-member asset & liability updates (manual entry, CSV, AI screenshot/agent-assisted imports), multi-currency exposure checks, target-ratio rebalancing, and recurring major cashflow estimation.

## Product Purpose

**家底儿 / HomeFolio** is a local-first, privacy-sovereign household balance-sheet and cashflow estimation application. It unifies multi-member, multi-currency assets (10 fixed top-level categories, 3-level taxonomy) and liabilities (6 fixed top-level categories), tracks daily snapshots over time, calculates target-ratio rebalancing actions, and estimates recurring monthly/weekly household cashflows—without cloud accounts, brokerage execution, or per-transaction bookkeeping.

Success for this redesign means transforming the existing functional ledger into a modern, high-craft desktop-grade financial dashboard (comparable in polish and clarity to flagship modern dashboards) with refined Light and Dark themes, clear visual hierarchy across all 7 routes, elevated data visualization, purposeful motion, and a restrained, degradable Three.js/WebGL visual focal element—while preserving 100% of existing business logic, offline/CSP integrity, accessibility, and automated test guarantees.

## Positioning

Unlike cloud personal-finance SaaS or brokerage trading terminals, HomeFolio keeps the family ledger strictly on the local machine (`SQLite` + local FastAPI sidecar inside Electron or local Web), supports multi-member household allocation and cross-currency normalization (CFETS + Frankfurter FX), and pairs human-confirmed AI/Agent draft imports with strict auditability.

## Operating Context

- **Hosts**: macOS Apple Silicon Electron desktop app (`HouseholdBalanceSheet.app`) and local standalone Web launcher (`HomeFolio-Web`).
- **Seven core routes**: `/` 总览 (Overview), `/analytics` 分析看板 (4 subviews: 整体概览, 风险与配置, 币种总览, 现金流), `/entry` 资产负债录入, `/cashflow` 现金流, `/members` 成员管理, `/import` 数据导入 (AI截图更新, Agent草稿队列, CSV导入, 导入记录), `/settings` 设置 (Agent连接, 全局设置, 显示主题, 桌面更新, AI服务, 迁移备份).
- **Primary environment**: Desktop-first (1440px+ and 768px+), with both Light and Dark themes required to be first-class, plus 320px narrow-viewport zero-horizontal-overflow compatibility.

## Capabilities and Constraints

- **Frontend stack**: React 18, TypeScript (strict), Vite 6, React Router 6, Tailwind CSS 3, TanStack Query 5, TanStack Virtual 3, ECharts 5 (`echarts/core` + SVG), Lucide React, Zustand 5. Governed by `FRONTEND.md` 1.2.0.
- **Redesign scope (confirmed)**: Full visual language and layout/IA upgrade (redesigned Bento Overview hero, sidebar navigation, card & chart craftsmanship, structured Settings layout, etc.) while preserving all 7 routes and existing business functionality.
- **Visual & motion tech budget (confirmed)**: Introduce `motion` (`motion/react`) for purposeful micro-interactions, self-hosted Fontsource typography, deeply styled ECharts, CSS/SVG material depth, and a lightweight Three.js / WebGL interactive visual focal point (e.g., Overview hero or asset structure) with graceful static fallback and `prefers-reduced-motion` support.
- **Strict Electron CSP & offline constraint**: `default-src 'self'`, `script-src 'self'`, `font-src 'self' data:`, `img-src 'self' data: blob:`. Zero external CDN font/script/asset requests; all fonts and shaders/assets must be locally bundled.
- **Quality & verification gates**: `npm run typecheck`, `npm run lint` (Oxlint `--deny-warnings`), `node --test tests/*.test.ts`, `npm run build`, and Playwright E2E tests (`shell`, `primitives`, `charts`, `forms`, `desktop-updates`, `ai-import`, `agent-review`).
- **Theme persistence**: Supports `system` / `light` / `dark` via `public/appearance.js` without first-paint flash.

## Brand Commitments

- **Display brand**: 家底儿 · HomeFolio (Chinese-first UI copy centralized in `frontend/src/content/*`, with English subtitle `HomeFolio`).
- **Existing brand mark**: `frontend/public/favicon.svg` (and root `logo.png`).
- **Semantic financial encoding**: Preserve clear, consistent differentiation between Assets (资产), Liabilities (负债), and Net Worth (净资产) across KPI cards, badges, and ECharts series, including accessible tabular fallbacks for charts.
- **Internal identifiers unchanged**: Bundle ID (`com.householdbalancesheet.desktop`), `.app` name, `HBS_*` env vars, and SQLite schema/API contracts remain untouched.

## Evidence on Hand

- Existing frontend implementation: `frontend/src/` (7 pages, UI primitives, ECharts configurations, centralized Chinese copy modules).
- Existing reference screenshots of the incumbent UI: `docs/design/screenshots/2026-11-29/` and `docs/design/screenshots/production/`.
- Technical selection & verification baseline: `FRONTEND.md` and `docs/design/2026-11-29-frontend-refactor.md`.
- Real E2E fixtures & simulated household ledger test harness in `frontend/e2e/`.

## Product Principles

1. **Clarity before ornament**: Every visual element, WebGL accent, and animation must sharpen comprehension of family net worth, risk, or cashflow—never obscure numbers or slow down routine data entry.
2. **Sovereign desktop craft**: Feel like a bespoke, quiet, high-precision macOS wealth studio in both Light and Dark modes, never a generic enterprise CRUD admin panel.
3. **Asymmetric hierarchy**: Give headline Net Worth, trend trajectory, and actionable alerts (rebalance drift, missing FX, pending drafts) clear primary visual weight over metadata.
4. **Honest offline resilience**: Bundle all fonts, icons, and WebGL visuals locally; degrade smoothly under `prefers-reduced-motion`, missing WebGL context, slow responses, or empty ledgers.
5. **Preserve verified semantics**: Keep keyboard navigation, screen-reader names, URL state, tabular chart data access, and single-axis scrolling intact across 320px–1440px+.

## Accessibility & Inclusion

- Follow `FRONTEND.md` §1 constraints: WCAG 2.2 focus visibility (`focus-not-obscured-minimum`), 4.5:1 text contrast in both Light and Dark themes, keyboard-operable navigation/dialogs/pickers, `prefers-reduced-motion` support (disabling entrance/WebGL motion and ECharts animation), and accessible data tables paired with every chart.
