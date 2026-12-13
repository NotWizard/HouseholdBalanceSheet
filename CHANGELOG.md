# Changelog

本文件记录本仓库的所有重要代码变更。

格式遵循 [Keep a Changelog 1.1.0](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本 SemVer 2.0.0](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Changed

- 全面优化后端与桌面端运行性能：启用基于 `orjson` 的快速 JSON 序列化、SQLite 复合索引迁移（`20261213_000001`）与已到头库的零 Alembic 启动快路径，以及按需延迟加载非首屏重模块；采用 `math.sumprod` 与覆盖索引版本键缓存加速趋势与相关性分析接口，优化大批量 CSV 导入提交与现金流/汇率查询热路径；桌面端消除冗余启动 IPC、改为快速自适应健康探测、将 CSP 响应头拦截收窄至文档/子框架、延后自动更新检查并为系统加密密钥库增加密文级解密缓存。后端 API 契约与前端代码完全兼容。
- Optimize backend and desktop runtime performance without changing API contracts or frontend code: adopt `orjson`-backed JSON serialization, add SQLite composite indexes (`20261213_000001`) with a zero-Alembic schema fast path when already at head, and lazy-load heavy optional modules; accelerate correlation and trend analytics via `math.sumprod`, covering-index cache keys, and pre-serialized responses; streamline bulk CSV batch commits and hot cash-flow/FX queries; in Electron desktop, remove redundant pre-navigation IPC, use adaptive fast health polling, restrict CSP header interception to main/sub frames, defer updater startup until after bootstrap, and cache decrypted AI vault entries by ciphertext.

- 「设置 → 连接 Agent」自动准备本机接入，可一键复制 MCP 与全部官方 Skills 的安装指令、原地切换权限，并分别查看本机检测与外部调用记录。常用提问可直接复制，手动配置和独立授权收在折叠区。交互遵循 Modern Web Guidance 1.0.4（Accordion、Tabs、Copy button、Dialog、Forms）。
- Prepare local access automatically in Settings → Connect Agent. Copy one prompt for MCP and all official Skills, change scope in place, and see local health separately from external calls. Ready-to-copy prompts stay visible, with manual configuration and separate grants in disclosures. Follows Modern Web Guidance 1.0.4 (Accordion, Tabs, Copy button, Dialog, Forms).

- 区分 AI 识别服务的空态、新建和编辑。切换预设保留自定义名称，保存后再开放验证操作。表单遵循 Modern Web Guidance 1.0.3（Forms）。
- Separate empty, create and edit states for AI recognition services. Keep custom names when switching presets and show verification actions only after saving. Follows Modern Web Guidance 1.0.3 (Forms).

- 「设置 → 连接 Agent」新增三步接入指引和权限边界，支持一键复制 AI 配置指令、Codex / Claude Code 注册命令与按权限提供的提问示例。
- Add a three-step Agent setup guide and visible permission boundaries, with one-click copying for AI setup instructions, Codex / Claude Code registration commands, and scope-aware starter prompts. Follows Modern Web Guidance 1.0.3 (Copy button, Single-line text overflow).
- 家底儿七页换用 Optical Prism 浅色与 Precision Vault 深色工作区。新增可记忆的图标侧栏、顶栏主题切换、首页三段资产仪表盘及按需加载的 Three.js 棱镜（支持静态回退），重整图表、导入和设置布局，字体由 Fontsource 自托管。
- Refresh all seven HomeFolio pages with Optical Prism and Precision Vault themes, a persistent icon rail, a quick theme switch, a three-row overview with a lazy Three.js prism and static fallback, refined charts, and self-hosted type. Uses Fontsource Plus Jakarta Sans and JetBrains Mono (OFL-1.1) and Modern Web Guidance 1.0.3 (CSS Layouts, Motion, Dialog and Dark Mode Toggle).
- 精简资产总览和分析看板的顶栏，移除两页副标题及总览的主录入按钮，保留主题切换和总览的基准币、汇率源徽标。临时任务和设计产物不再纳入 Git 跟踪。
- Simplify the Overview and Analytics headers by removing their subtitles and the primary entry button on Overview, while retaining the theme switch and ledger badges. Ignore local task and design artifacts in Git.
- 官方支持范围限定为 macOS（Apple Silicon）；Windows 安装包不列入交付、验收或发布要求。
- Limit official platform support to Apple Silicon macOS; Windows packages are outside delivery, acceptance and release scope.

### Added

- 新增本地 Agent 配对、按范围查询、变更草稿与应用内确认；CLI 和标准输入输出 MCP 共用随包连接器。提供官方 Skill、接入教程与隔离账本验收；原有 CSV、AI 配置和历史批次保留。
- Add locally paired Agent access, scoped queries, reviewable change drafts and in-app approval. Ship a shared CLI/stdio MCP connector, official Skill, setup guide and isolated acceptance coverage; preserve CSV, existing AI settings and historical batches.
- 本地 Web ZIP 的解压验收还会通过标准输入输出调用包内 MCP，核对握手、只读工具列表和账本身份。
- The unpacked local Web ZIP smoke check also exercises the bundled MCP over stdio and verifies negotiation, read-only discovery and ledger identity.

## [0.6.2] - 2026-12-01

### Fixed

- 多截图识别按资产或收支提供对应的记录格式，避免无关字段占用输出空间；DeepSeek Responses 提取使用高清图片及非思考模式，未完成的结果不会进入账本。普通持仓同时识别到数量和原币现价时，核对市值并提示数字差异，不自动改价。
- Use high-detail images and domain-specific formats for multi-image imports. Reserve DeepSeek's output budget for extracted records, reject incomplete results, and flag inconsistent share counts, prices and market values for review.

- 修复官方 DeepSeek HTTPS 在本机代理使用合成 DNS 地址时无法获取模型、验证连接及识别的问题；保留原有密钥绑定、TLS 与重定向限制，设置页只显示当前操作的反馈。
- Allow official DeepSeek HTTPS requests over synthetic DNS without changing credential scope or weakening protections for custom endpoints. Clear stale provider feedback on retry.
- AI 资产预检区分按证券与按分类汇总，保留账户组成；拦截冲突行、负市值及未经确认的余额覆盖。增加原币对账、未匹配旧条目和明确排除选项，不改变 CSV 规则。确认控件沿用原生标签与复选框（Modern Web Guidance 1.0.1，Styling Checkboxes）。
- Separate security and category rollups, retain component evidence, and require review for duplicates, negative positions and balance replacements. Show comparable account totals and unmatched holdings; leave CSV matching unchanged.
- 键盘回归测试等待收支分类加载完成后再打开录入抽屉，避免将加载中的禁用状态误报为故障。
- Wait for cash-flow categories before activating the drawer in the keyboard regression test.

## [0.6.1] - 2026-12-01

### Added

- 在根目录加入 `FRONTEND.md` v0.1.2，并从 `AGENTS.md` 引用，供前端开发与审查使用。
- Reference the shared frontend development and review guidelines in `FRONTEND.md` from `AGENTS.md`.

- 新增本地 Web 启动器，复用现有前后端，仅监听本机地址，自动选端口、打开浏览器、保留固定用户账本并防止同账本重复启动。浏览器通过受限入口取得 HttpOnly 会话授权，写操作校验同源；桌面 Token 鉴权保持兼容。新增独立 ZIP 打包、解压后的持久化冒烟检查及手动 Windows x64 构建工作流，不自动发布或升级版本。
- Add a local Web launcher reusing the frontend/backend with loopback-only binding, automatic ports, browser opening, persistent per-user ledgers and a single instance per ledger. Bootstrap an HttpOnly browser session and require same-origin writes while retaining desktop token authentication. Add standalone ZIP packaging, smoke checks against the unpacked archive and a manual Windows x64 workflow, without publishing or changing versions.

- 新增现金流大项估算：收支项目、成员、原币金额、分类、频率、有效期、暂停/结束及分类管理；月均/周均按365天、52周、12月年化，单次项目与缺失汇率单列，不自动改动资产余额。新增总览摘要与现金流分析，包括成员、分类、项目贡献及守恒流向图。
- Add major-item cash-flow estimates with members, currencies, categories, frequencies, effective dates, pause/end states and category management. Monthly/weekly estimates use 365 days, 52 weeks and 12 months; one-off items and missing FX are listed separately without changing balances. Add overview summaries and member/category/item/flow analytics.

- 新增内置 AI 图片/文案导入，接入 DeepSeek、OpenAI、Gemini、Anthropic 和自定义兼容服务；复用 httpx 实现四类协议，支持模型发现、文本/非敏感图片验证、有界后台识别、来源证据与用量摘要。图片限20张/50MB，单图10MB/2000万像素，实际解码校验新增锁定依赖 Pillow 12.2.0。
- Add built-in image/text AI imports for DeepSeek, OpenAI, Gemini, Anthropic and custom compatible services using four bounded httpx adapters, model discovery, text/synthetic-image verification, background recognition, source evidence and token summaries. Enforce 20 images/50MB per batch and 10MB/20MP per image; pin Pillow 12.2.0 for real decoding checks.

- 新增 CSV/AI 共用的确认批次：编辑、before/after/差额、显式匹配与币种确认、重复口径检查、选择性 CSV 导出、幂等原子提交、并发指纹校验、草稿恢复与逐行审计。默认保留旧目标占比，未出现/未选条目不变；导出防公式注入。旧 CSV 接口和兼容入口保持原有部分成功语义；AI 资产来源保存在批次审计中，持仓 source 仍使用兼容的 csv 值。
- Add shared confirmed CSV/AI batches with editable before/after/delta previews, explicit matching/currency consent, duplicate-account checks, selected CSV exports, idempotent atomic commits, conflict fingerprints, resumable drafts and row-level audit. Preserve target allocations and omitted/unselected rows; protect spreadsheet exports from formula injection. Keep legacy partial-success CSV endpoints; AI provenance lives in batch audit while holding source remains the compatible csv value.

- 新增桌面系统加密密钥存储和受限 IPC，Web 密钥仅留会话内存；凭据绑定服务地址/协议，拒绝私有/元数据地址、跳转、超量/超时响应和密钥回显，校验失败不回传敏感输入。迁移包升级 v2，包含现金流、草稿和审计，可选非敏感 AI 配置，排除密钥/原图并兼容 v1。
- Add OS-encrypted desktop keys and restricted IPC, with memory-only web keys. Bind credentials to endpoint/protocol; reject private/metadata destinations, redirects, oversized/overdue responses and echoed credentials without returning sensitive validation inputs. Upgrade migration packages to v2 with cash flow, drafts and audit, optional non-secret AI profiles, no keys/images, and v1 compatibility.

- 新增项目级技能 `.agents/skills/asset-snapshot-import`：把「截图识别资产 → 读取本机账本 → 对比归类 → 生成导入 CSV → 预检干跑」的完整流程固化，含只读账本读取与 CSV 预检两个脚本，方便后续周期性更新资产负债表时重复使用。
- Add the project-level skill `.agents/skills/asset-snapshot-import`: it captures the full pipeline of recognizing asset screenshots, reading the local ledger, comparing and mapping categories, generating an import CSV, and dry-running the preview — with two scripts for read-only ledger reads and CSV preview — so future balance sheet updates can repeat the flow.

### Changed

- 移除七个页面标题、分析视图导航、侧栏更新区、移动顶栏和表单弹层中的装饰横线。用留白、紧凑的视图切换区和轻量交替行底色分组，保留数据表行界与图表参考线。
- Replace decorative rules in page headers, view navigation, update area and form panels with spacing and grouped surfaces. Keep data-table boundaries and chart guides for reading values.

- 按 FRONTEND.md 重构本地 Web 与桌面共用前端：沿用 Vite/React，统一导航、明暗主题、语义色、表单控件、原生弹层与减少动态偏好。图表统一按需 ECharts SVG 并提供可展开的数据表；补充表单错误恢复、接口校验和业务日期边界。手工资产录入的空目标占比与已有“不参与再平衡”说明一致。新增 lint 与隔离账本的生产浏览器回归，不新增运行时 UI 框架。
- Refactor the shared local Web/desktop UI under FRONTEND.md: preserve Vite/React, unify navigation, appearance, controls, native overlays and reduced motion, and use on-demand ECharts SVG with keyboard-readable data tables. Cover form recovery, API validation and business-date boundaries. Align blank manual allocation targets with the documented opt-out. Add lint and isolated production browser checks without a new runtime UI framework.

- 同步 `FRONTEND.md` v1.2.0，区分交付约束与默认选型，补全 48 个场景的更换条件、验收方法和官方参考。
- Sync `FRONTEND.md` v1.2.0 with delivery requirements, default choices, switching criteria, acceptance checks and official references across 48 scenarios.

- 总览改为两行共七张指标卡：净资产/总资产/总负债/基准币在前，预计月均收入/支出/结余在后；收支卡复用同一结构并明确估算口径，基准币不再误标为历史涨跌。首页趋势直接复用分析看板的堆积图与负净资产回退，移除被替代的迷你趋势和顶部收支大卡。收入蓝、支出红、结余绿同步应用到现金流图表。
- Arrange overview metrics into four balance-sheet/currency cards followed by three monthly income/expense/surplus cards using the same structure and explicit estimate captions. Remove the misleading currency comparison caption. Reuse the analytics stacked trend and negative-net-asset fallback, removing the superseded mini-chart and top cash-flow panel. Keep cash-flow income blue, expense red and surplus green throughout.

- 统一资产蓝、负债红、净资产绿的属性配色，复用于总览、趋势、币种对比、圆环、结构图及指标卡；分项圆环使用属性色系。现金流收入、支出、结余与缺口同步使用独立且一致的语义配色。分析趋势以净资产与负债堆积组成总资产，含负净资产的区间保留分线展示。
- Unify asset blue, liability red and net-asset green across overview trends, currency bars, donut shade families, structure charts and metric cards. Keep cash-flow income, expense, surplus and shortfall colors consistent. Stack net assets and liabilities beneath the total-asset boundary, retaining separate lines when net assets become negative.

- 将旧版 CSV 兼容入口收进资产负债 CSV 导入页，显式切换后才启用；重新进入 CSV 或切换数据领域时默认新版预检确认流程。币种对比柱图常显折算金额与图例，小屏在图内横向浏览，完整金额保留在提示中。
- Move legacy CSV compatibility into the asset/liability CSV page as an explicit opt-in. Re-entering CSV or switching domains defaults to the current preview/confirmation flow. Show currency-bar amounts and legends, keep narrow charts internally scrollable, and retain exact amounts in tooltips.

- 现金流分析以横向收入分配条替代收入/支出/结余三柱对比，明确展示支出与结余占比；超支时单独展示收入覆盖及缺口，兼顾零收入、空数据、月均/周均与窄屏，不改变下方桑基图或计算口径。
- Replace the three cash-flow comparison bars with an income-allocation strip showing expense and surplus shares. Show income coverage and a separate shortfall for deficits, with zero-income, empty, monthly/weekly and narrow-screen states; retain the Sankey diagram and calculation rules.

- 补充全站排版与本地功能验收记录；演示成员、资产负债、现金流及历史数据仅保存在独立临时账本，不提交数据库或真实资料。
- Document whole-app layout/local-flow acceptance; keep demo members, holdings, cash flows and synthetic history in an isolated temporary ledger, without committing databases or real financial data.

- 显示品牌改为「家底儿 / HomeFolio」，更新导航、启动页、窗口、安装背景及文档；保留 bundle ID、账本目录、.app 文件名、更新资产命名和内部 HBS 标识。复用既有 UI 组件，补充右侧抽屉、焦点恢复和键盘边界；桌面 CSP 仅允许额外的本地 blob 图片预览。同步完整设计、交互原型与隔离账本验收证据，未发布变更仍保留在 Unreleased。
- Rebrand visible surfaces to HomeFolio while retaining bundle ID, ledger paths, .app filename, update asset naming and HBS identifiers. Reuse existing UI components with a right drawer, focus restoration and keyboard boundaries; desktop CSP additionally permits only local blob image previews. Include delivery design, prototype and isolated-ledger acceptance evidence; changes remain Unreleased.

### Fixed

- 修复趋势图只设置线条颜色、图例圆点与提示标记却沿用 ECharts 默认色的问题；图例、标记、折线统一取语义色，不重复堆积总资产。补充现金流 AI 识别请求携带成员、收支分类、领域提示词并经预检提交的回归核验。
- Fix trend legend/tooltip markers inheriting ECharts defaults while lines use explicit colors. Use the same semantic colors for legends, markers and lines without stacking total assets twice. Verify that cash-flow AI recognition receives members, categories and domain instructions before preview and commit.

- 修复无标题栏卡片被共用内容组件清空顶部内边距的问题，现金流摘要按卡片高度垂直居中；统一分析页同类留白。持久日期越出当前账本历史时自动收敛到有效区间，分析请求加载期间显示加载态，避免误报无数据或尚未配置。
- Restore top padding for cards without headers and vertically center cash-flow summaries; apply consistent spacing across analytics cards. Clamp persisted dates to the current ledger history and show loading states while analytics requests are pending instead of misleading empty/unconfigured states.

- 修复无空格的长资产/收支名称和长成员名撑宽总览提醒、现金流列表及成员筛选按钮；允许内容按容器宽度完整换行，总览大金额按断点调整字号，避免1280px窗口卡片内溢出。
- Wrap long unbroken holding/cash-flow names and member-filter labels within overview alerts and cash-flow layouts, and scale overview amounts by breakpoint to avoid overflowing cards at 1280px.

- 统一新旧导入记录的 UTC 时间解析，修复旧版日志将无时区后缀的 UTC 当成本地时间导致的时差。
- Parse UTC timestamps consistently in new and legacy import histories, avoiding local-time interpretation of suffixless UTC values.

- 修复窄屏日期范围省略日部分、日历超出视口、资产桑基图被固定侧边距挤扁，以及风险图超长名称叠行；日期分层完整显示，结构图容器内横向浏览，纯资产结构不再保留空的左侧层级，风险表状态和金额不竖排，长图表名称通过有界换行提示查看。
- Show full date ranges and bounded calendars on narrow screens, keep asset Sankey layouts horizontally scrollable instead of crushed by fixed margins, remove empty leading stages for asset-only graphs, and prevent long risk-chart names from overlapping. Keep risk-table statuses/amounts horizontal and full names available in bounded tooltips.

- 共用表格增加横向滚动与不换行表头，卡片允许随网格收缩，修复币种明细和图表在窄屏下撑宽页面；币种明细长名称限制列宽并换行。圆环图长标签与图例省略显示，极小扇区不强挤外标签，完整名称保留在可换行 tooltip 和明细中，避免密集标签与连线错乱。
- Keep shared tables internally scrollable with horizontal headers and allow cards to shrink with their grids. Bound currency-detail names and donut labels/legends, omit crowded tiny-sector callouts, and preserve full names in wrapping tooltips and details without changing data.

- 修复窄屏资产负债列表及配比弹窗表头逐字竖排、金额断行：表格在自身容器内横向滚动，长名称可换行；补充条目编辑、删除和成员删除按钮的可访问名称。
- Fix narrow-screen holding and allocation-dialog headers and split amounts with internally scrollable tables and wrapping long names; label holding edit/delete and member-delete icon buttons.

- 将导入授权绑定具体服务、协议/地址、模型、领域与成员范围；后台识别再次核对配置，避免默认服务或模型变化后沿用旧授权。连接验证期间配置变化不再错误标记新模型已验证；非标准上游 JSON 返回可见的受控错误，不抛未处理异常。
- Bind import consent to provider identity, endpoint/protocol, model, domain and member scope, and recheck the configuration before recognition. Do not certify a changed configuration after an in-flight probe; turn malformed upstream JSON shapes into controlled errors.

## [0.6.0] - 2026-09-13

### Changed

- 同步桌面端、前端与后端版本号为 `0.6.0`，归档整改清单 v2 全部修复与 CSV 导入体验优化用于发布。
- Align desktop, frontend, and backend versions to `0.6.0` and archive all remediation v2 fixes plus the CSV import UX improvements for release.

### Removed

- 下线无消费方的重端点 `GET /api/v1/snapshots/events`：每次响应反序列化最多 500 条完整快照 payload（数 MB）且无任何前端/脚本调用；事件列表请使用已有的轻量 `GET /api/v1/snapshots/events/summary`。（整改清单 v2 · V2-26）
- Retire the consumerless heavy endpoint `GET /api/v1/snapshots/events`: every response deserialized up to 500 full snapshot payloads (several MB) with no frontend or script callers. Use the existing lightweight `GET /api/v1/snapshots/events/summary` instead. (Remediation v2 · V2-26)

- 移除后端零调用死代码：`invalidate_timezone_cache`（时区缓存在 settings 不可改时区的前提下无使用场景）与 `_apply_settings_update`（仅测试引用的私有入口，测试已改走公开 `update_settings`）。（整改清单 v2 · V2-24 / V2-25）
- Remove zero-caller backend dead code: `invalidate_timezone_cache` (no use case while timezone stays non-editable) and `_apply_settings_update` (a private entry referenced only by tests; the test now goes through the public `update_settings`). (Remediation v2 · V2-24 / V2-25)

- 清理前端死代码与重复定义：录入表格目标占比列的恒等同分支三目（连带移除不再使用的 `overflowDanger` prop）、总览页恒为 `'--'` 的死条件、`hasValidTwoDecimalAmount` 在 logic/controller 双份定义（归入唯一消费方 controller）。（整改清单 v2 · V2-30 / V2-31 / V2-32）
- Remove frontend dead code and duplicate definitions: the entry table's identical-branch ternary for target ratio (plus the now-unused `overflowDanger` prop), the overview page's always-`'--'` dead condition, and the dual definition of `hasValidTwoDecimalAmount` in logic/controller (now homed solely in its only consumer, the controller). (Remediation v2 · V2-30 / V2-31 / V2-32)

- 收敛前端重复维护的工具与常量：`formatError` 从三份拷贝统一为 `utils/formatError`；币种展示名/搜索别名从分析页、币种总览、录入页、设置页四处收敛为 `utils/currency` 单一来源（设置页币种标签风格顺带统一为 `CNY（人民币）`）。（整改清单 v2 · V2-33 / V2-34）
- Consolidate duplicated frontend utilities and constants: `formatError` collapses from three copies into `utils/formatError`; currency labels/search aliases collapse from four page-level copies into a single `utils/currency` source (the Settings page currency label style is unified to `CNY（人民币）` along the way). (Remediation v2 · V2-33 / V2-34)

### Fixed

- 修复发布流水线版本断言脚本在 bash UTF-8 locale 下把全角括号粘连进变量名导致首次发版失败：成功提示改用 `${DESKTOP_VERSION}` 花括号定界，并新增回归测试禁止裸 `$VAR` 后紧跟非 ASCII 字符。
- Fix the release pipeline's version assertion failing on the first v0.6.0 run: under a UTF-8 locale, bash glued a full-width parenthesis into the `$DESKTOP_VERSION` variable name. The success message now uses `${DESKTOP_VERSION}` brace delimiting, and a regression test bans bare `$VAR` immediately followed by non-ASCII characters.

- 修复 CSV 导入允许空名称行静默入库：`_build_payload` 现在对空名称报行级错误，与录入接口的 `min_length=1` 约束保持一致。
- Fix CSV import silently accepting rows with empty names: `_build_payload` now raises a row-level error, matching the entry API's `min_length=1` constraint.

- `docs/整改清单-v2.md` 全部 44 项处理完毕：43 项修复落地，V2-42（桌面 postinstall 死脚本）复核驳回——`macos-alias` rebuild 仍被 build-dmg.mjs 的 ds-store 链路需要，非死脚本。修复记录表已回填逐项状态与 commit。
- All 44 items in `docs/整改清单-v2.md` are now resolved: 43 fixes landed, and V2-42 (desktop postinstall dead script) was rejected on re-verification — the `macos-alias` rebuild is still required by build-dmg.mjs's ds-store chain. The remediation table now records per-item status and commits.

- 修复桌面端数据库路径含 `?` 时静默写到错误文件：SQLAlchemy URL 解析会把 `?` 后内容当 query 截断且 percent-encoding 无法往返，现在直接 fail fast 给出明确错误。（整改清单 v2 · V2-44）
- Fix the desktop database path silently resolving to the wrong file when containing `?`: SQLAlchemy URL parsing truncates at `?` as a query separator and percent-encoding does not round-trip, so the app now fails fast with a clear error. (Remediation v2 · V2-44)

- 修复桌面日志文件无界增长：`main.log` 原先纯 append 无轮转；现在启动时超过 5MB 即截断，仅保留最近 1MB 并写入截断标记。（整改清单 v2 · V2-41）
- Fix unbounded desktop log growth: `main.log` was append-only with no rotation. Logs over 5MB are now truncated at startup, keeping the most recent 1MB with a truncation marker. (Remediation v2 · V2-41)

- 修复桌面打包资源缺失时静默产出残包：`.stage` 目录缺失原先被 `existsSync` 过滤跳过，打出的安装包缺前端/后端只能运行时才暴露；现在 forge package/make 时缺资源直接报错中断（dev start 不受影响）。（整改清单 v2 · V2-40）
- Fix silently producing broken bundles when packaged resources are missing. Missing `.stage` directories were previously filtered out via `existsSync`, so the packaged app lacked the frontend/backend and only failed at runtime. Packaging now fails fast when resources are missing (dev start unaffected). (Remediation v2 · V2-40)

- 修复桌面端健康检查可能被其他本地服务冒充：端口 bind/close 与 spawn 之间存在 TOCTOU 窗口，原先只校验 `status === 'ok'`；现在健康检查同时校验 `app_name`，端口被抢占时明确报错并指引重试（重试即重新分配端口）。（整改清单 v2 · V2-39）
- Fix desktop health checks being spoofable by other local services: a TOCTOU window exists between port bind/close and spawn, and probes previously only checked `status === 'ok'`. Health checks now also validate `app_name`; a hijacked port produces a clear error with retry guidance (retry reallocates the port). (Remediation v2 · V2-39)

- 修复桌面更新状态在前端被重复订阅：`useDesktopUpdateState` 原先每个调用方各挂一份 IPC 监听并各发一次 getState（常驻左下角入口 + 设置页卡片共两份），现在改为模块级单订阅 + 多播，IPC 监听全局只有一份。（整改清单 v2 · V2-38）
- Fix duplicate desktop update-state subscriptions on the frontend. Each `useDesktopUpdateState` caller previously attached its own IPC listener and issued its own getState (two copies for the persistent corner entry plus the Settings card). A module-level singleton subscription with multicast now keeps exactly one IPC listener. (Remediation v2 · V2-38)

- 修复弹窗不支持键盘退出：Dialog 组件原先只能点遮罩关闭；现在支持 Escape 关闭、打开即聚焦面板、Tab 键在面板内循环（轻量焦点陷阱），并补齐 `role="dialog"`/`aria-modal` 语义。（整改清单 v2 · V2-37）
- Fix dialogs being impossible to dismiss via keyboard. The Dialog component previously only closed via backdrop click; it now supports Escape to close, focuses the panel on open, cycles Tab within the panel (lightweight focus trap), and carries proper `role="dialog"`/`aria-modal` semantics. (Remediation v2 · V2-37)

- 修复左下角更新入口点击“立即升级并重启”失败后无任何提示且产生 unhandled rejection：安装确认现在捕获异常并在对话框内给出可见错误，与设置页手动更新卡片行为一致。（整改清单 v2 · V2-36）
- Fix the bottom-left update entry silently failing on “Install and restart” with an unhandled rejection. The install confirmation now catches errors and shows a visible message in the dialog, matching the Settings manual-update card. (Remediation v2 · V2-36)

- 修复 web 模式下导入错误明细下载与迁移包导出使用裸 `fetch` 无超时：本地服务挂起时这两个请求会永不返回，现在统一走带 30s 超时的 `fetchWithTimeout`。（整改清单 v2 · V2-35）
- Fix bare `fetch` without timeout for the import-error download and migration export on the web path: both requests could hang forever if the local service stalled. They now go through `fetchWithTimeout` with a 30s timeout. (Remediation v2 · V2-35)

- 修复开发模式开启 `HBS_REQUIRE_AUTH=true` 时浏览器跨域预检必失败：CORS `allow_headers` 补上 `X-HBS-Token`（桌面同源场景不受影响）。（整改清单 v2 · V2-29）
- Fix browser CORS preflight always failing in dev mode with `HBS_REQUIRE_AUTH=true`: `X-HBS-Token` is now in the CORS `allow_headers` list (the same-origin desktop scenario is unaffected). (Remediation v2 · V2-29)

- 优化迁移包校验与恢复的分类解析性能：原先每条持仓逐行 3 次 SELECT（大包下校验+恢复共 6N 次小查询），现在一次性预取分类表后按名字路径 O(1) 解析，错误消息与原有分级提示完全一致。（整改清单 v2 · V2-28）
- Optimize category path resolution during migration validation and restore: previously 3 SELECTs per holding (6N small queries across both passes for large packages), now a single upfront category-table prefetch with O(1) name-path lookups, preserving the exact graduated error messages. (Remediation v2 · V2-28)

- 修复后台汇率刷新线程无去重：同一缺失日期被反复查询时会并发多个线程同时请求外部数据源并写库；现在同一 (日期, 基准币) 在途只保留一个后台刷新线程。（整改清单 v2 · V2-27）
- Fix undeduplicated background FX refresh threads: repeated lookups of the same missing date could spawn multiple concurrent threads hitting external providers and writing to the database. Only one in-flight refresh thread per (date, base currency) is now kept. (Remediation v2 · V2-27)

- 修复 CI desktop job 与发布流水线的验证漂移：原先只做 typecheck（--noEmit），emit 期错误（如 import 扩展名重写、preload 产物缺失）要延迟到发版才暴露；CI 现在实际执行 `tsc -p` 构建冒烟。（整改清单 v2 · V2-23）
- Fix validation drift between the CI desktop job and the release pipeline. CI previously only ran typecheck (--noEmit), so emit-time errors (import-extension rewrites, missing preload artifacts) only surfaced at release time. CI now runs a real `tsc -p` build as a smoke check. (Remediation v2 · V2-23)

- 修复打包态后端日志完全丢失：后端 sidecar 的 stdout/stderr 原先只转发到主进程控制台（Finder 启动时无人接收），现在同步落盘 `main.log`，错误页“打开日志目录”提交日志的指引真正可用。（整改清单 v2 · V2-22）
- Fix backend logs being completely lost in packaged builds. The sidecar's stdout/stderr was only forwarded to the main process console (unreadable when launched from Finder); it now also lands in `main.log`, making the error page's “open logs directory” guidance actually useful. (Remediation v2 · V2-22)

- 修复安装更新时主进程被同步解压冻结数秒：`ditto` 解压与 staged 目录清理从同步 `spawnSync` 改为异步 `spawn`，解压期间窗口与 IPC 保持响应。（整改清单 v2 · V2-21）
- Fix the main process freezing for seconds during update installation. `ditto` extraction and staged-directory cleanup now use async `spawn` instead of synchronous `spawnSync`, keeping the window and IPC responsive while extracting. (Remediation v2 · V2-21)

- 收紧桌面端导航守卫：原先 `127.0.0.1` 任意端口都视为内部地址，渲染窗口一旦被诱导导航到恶意本地服务页面，该页面即获得带 token 的完整本地 API 能力；现在只放行与当前后端端口精确同源的地址。（整改清单 v2 · V2-20）
- Tighten desktop navigation guards. Previously any `127.0.0.1` port counted as internal, so a renderer window lured onto a malicious local service page would gain full token-authenticated local API access. Only URLs exactly matching the current backend port now count as internal. (Remediation v2 · V2-20)

- 修复录入页成员分组组件的 memo 失效：内联 `onToggle` 闭包每次渲染都新建，浅比较永远失败；`toggleGroup` 改为 `useCallback` 稳定引用，memberId 由子组件内部回传，勾选/输入不再连带重渲染全部分组。（整改清单 v2 · V2-19）
- Fix the memoized member-group blocks on the entry page never actually memoizing: the inline `onToggle` closure was recreated every render, so shallow comparison always failed. `toggleGroup` is now a stable `useCallback` reference with memberId passed back from inside the child, so checking boxes or typing no longer re-renders every group. (Remediation v2 · V2-19)

- 修复 CSV 导入提交成功后按钮立即恢复可点、可能重复导入同一文件：成功后现在会清空所选文件与预检结果，提交按钮随之禁用，需重新选择文件。（整改清单 v2 · V2-18）
- Fix the CSV import page allowing accidental re-submission of the same file right after a successful commit. The selected file and preview are now cleared on success, disabling the submit button until a new file is chosen. (Remediation v2 · V2-18)

- 修复汇率列表接口在目标日期无数据时返回全量历史的问题：兜底分支原先无 LIMIT 无去重（一年约 7000+ 行），现在按币种分组返回各自最近一次可用汇率。（整改清单 v2 · V2-17）
- Fix the FX rates endpoint returning unbounded full history when no rows exist for the requested date. The fallback previously had neither LIMIT nor dedupe (~7000+ rows after a year); it now returns the latest available rate per currency. (Remediation v2 · V2-17)

- 修复迁移包导入后残留“幽灵”历史：恢复时原先漏清 `snapshot_event` 与 `import_log` 两张表，导入后仍会列出已失效旧家庭状态的事件快照与导入日志；现在恢复删除清单已补齐这两张表。（整改清单 v2 · V2-16）
- Fix ghost history surviving migration package imports. The restore path previously forgot to clear `snapshot_event` and `import_log`, so event snapshots and import logs from the replaced family state lingered after import. Both tables are now included in the restore-time delete list. (Remediation v2 · V2-16)

- 修复并发写同一天快照时用户请求偶发 500：`snapshot_daily` 与 `daily_totals` 的写入从 SELECT-then-INSERT 改为 SQLite `INSERT ... ON CONFLICT DO UPDATE`，定时任务与用户操作并发撞同一天不再触发唯一键冲突回滚。（整改清单 v2 · V2-15）
- Fix user requests occasionally failing with HTTP 500 when concurrent writers snapshot the same day. Writes to `snapshot_daily` and `daily_totals` now use SQLite `INSERT ... ON CONFLICT DO UPDATE` instead of SELECT-then-INSERT, so a scheduled job racing a user edit no longer hits unique-constraint rollbacks. (Remediation v2 · V2-15)

- 修复大文件导入期间整个后端无响应：CSV 预检/提交与迁移包导入原本在 async 路由里同步执行重活，阻塞事件循环（连健康检查都不响应）；现在重活经 `run_in_threadpool` 卸载到工作线程，事务边界完整落在同一线程。（整改清单 v2 · V2-14）
- Fix the backend becoming unresponsive during large imports. CSV preview/commit and migration package import previously ran heavy work synchronously inside async routes, blocking the event loop (even health checks stalled). The heavy work now runs in the threadpool via `run_in_threadpool`, with transaction boundaries kept entirely on the same worker thread. (Remediation v2 · V2-14)

- 修复桌面模式下 API 请求无超时兜底、卸载取消失效：桌面桥（IPC）路径原先忽略 timeoutMs 与 signal，主进程挂起时请求永不返回；新增 `withRequestTimeout` 为桌面路径补齐与 web fetch 一致的 30s 超时与取消透传。（整改清单 v2 · V2-13）
- Fix desktop-mode API requests having no timeout fallback and ignoring cancellation. The desktop bridge (IPC) path previously dropped `timeoutMs` and `signal`, so a stuck main process meant requests never returned. A new `withRequestTimeout` gives the desktop path the same 30s timeout and cancellation semantics as the web fetch path. (Remediation v2 · V2-13)

- 修复图表 tooltip 的 HTML 注入面：持仓名/成员名等用户输入（含 CSV 导入渠道）原先直接拼进 ECharts tooltip 的 HTML；新增统一 `escapeHtml` 工具并接入相关性矩阵、波动率、币种构成、币种敞口与桑基图的全部 tooltip 拼接点。（整改清单 v2 · V2-12）
- Fix an HTML injection vector in chart tooltips. User-controlled strings such as holding and member names (including the CSV import channel) were previously interpolated into ECharts tooltip HTML as-is. A shared `escapeHtml` utility now covers every tooltip interpolation point across the correlation matrix, volatility, currency breakdown, currency exposure, and Sankey charts. (Remediation v2 · V2-12)

- 修复录入表单“期望占比”留空必报错的自相矛盾：提示文案写明“留空表示不参与计算”，校验却强制必填；现在留空合法并提交为 null，非空才校验 0–100 范围，顺带拦住非数字输入穿透。（整改清单 v2 · V2-11）
- Fix the entry form's “target ratio” field contradicting itself: the hint said leaving it empty opts out of rebalancing, yet validation rejected empty values. Empty is now valid and submitted as null, non-empty values are range-checked 0–100, and non-numeric input no longer slips through. (Remediation v2 · V2-11)

- 修复分析看板“风险与配置”视图的再平衡金额可能错标为 ¥：settings 查询原先只在币种总览视图启用，冷启动直达风险视图时基准币回退默认值 CNY；现在 risk 与 currency 视图都会加载 settings。（整改清单 v2 · V2-10）
- Fix rebalance amounts in the Analytics “Risk & Allocation” view potentially being mislabeled with ¥. The settings query was previously only enabled for the currency view, so landing directly on the risk view fell back to the default CNY. Settings now load for both risk and currency views. (Remediation v2 · V2-10)

- 修复发布流水线不校验 tag 与包版本一致性：release workflow 现在在构建前强制断言 tag == desktop/frontend/backend 三端版本号，不一致直接 fail fast，避免产物名与更新器期望不符导致更新静默失效。x64 未随 CI 发布的缺口维持 README 的显式声明（仅 Apple Silicon）。（整改清单 v2 · V2-9）
- Fix the release pipeline never checking tag-to-package-version consistency. The release workflow now asserts tag == desktop/frontend/backend versions before building and fails fast otherwise, preventing silent update breakage from asset-name mismatches. The x64 gap remains an explicit README-documented decision (Apple Silicon only). (Remediation v2 · V2-9)

- 修复退出应用时后端 sidecar 可能变僵尸进程：原 SIGKILL 兜底挂在 unref 定时器上，退出阶段事件循环销毁后永不执行；现在 before-quit 会拦截退出，等待后端真正退出（SIGTERM → 宽限期 → SIGKILL 升级）后才放行，避免孤儿进程占用同一本地数据库与调度任务。（整改清单 v2 · V2-8）
- Fix backend sidecars potentially becoming zombies on app quit. The SIGKILL fallback lived on an unref'd timer that never fires once the event loop is torn down. before-quit now intercepts the quit, waits for the backend to actually exit (SIGTERM → grace period → SIGKILL escalation), and only then lets the app exit, preventing orphan processes from holding the same local database and duplicating scheduled jobs. (Remediation v2 · V2-8)

- 修复桌面更新链路所有 fetch 无超时：元数据/校验文件请求统一 30s 超时，主资产下载改为 60s 无数据看门狗（不限总时长，慢网拉大文件不受影响），连接挂死不再无限悬挂。（整改清单 v2 · V2-7）
- Fix all updater fetches lacking timeouts. Metadata and checksum requests now share a 30s timeout, while the main asset download uses a 60s no-data watchdog instead of a total-time limit so slow networks can still finish large packages. Stalled connections no longer hang forever. (Remediation v2 · V2-7)

- 修复桌面更新下载写盘失败可能直接打崩主进程：写流创建即挂 error 监听（原先下载循环结束后才挂），下载循环接入 drain 背压避免慢盘时内存堆积，异常路径先关流再清理 .partial，且清理失败不再遮盖原始错误。（整改清单 v2 · V2-6）
- Fix desktop update downloads potentially crashing the main process on write failures. The write stream now gets an error listener immediately upon creation (previously only after the download loop), the loop respects drain backpressure so slow disks no longer pile the package up in memory, failure paths destroy the stream before removing the partial file, and cleanup failures no longer mask the original error. (Remediation v2 · V2-6)

- 修复桌面更新器在下载/检查中途退出后永久卡死：`checking`/`downloading` 瞬态之前会被持久化到 `state.json` 但启动清洗不覆盖，重启后所有更新入口静默失效；现在启动时 `checking` 复位为 idle、未完成的 `downloading` 回退为 available（已完成 rename 的恢复为 downloaded）。（整改清单 v2 · V2-5）
- Fix the desktop updater deadlocking permanently after quitting mid-check or mid-download. The transient `checking`/`downloading` states were persisted to `state.json` but never sanitized on startup, silently disabling every update entry point. Startup now resets `checking` to idle and rolls unfinished `downloading` back to available (or downloaded when the verified archive is already in place). (Remediation v2 · V2-5)

- 修复迁移导入前的 SQLite 备份在 WAL 模式下可能缺最新事务：备份从直接复制主库文件改为 sqlite3 在线备份 API，始终得到一致的最新已提交状态，失败时清理半成品备份文件。（整改清单 v2 · V2-4）
- Fix the pre-import SQLite backup potentially missing the latest transactions under WAL mode. Backups now use the sqlite3 online backup API instead of copying the main database file, always capturing a consistent latest committed state, and partial backup files are cleaned up on failure. (Remediation v2 · V2-4)

- 修复同一 CSV 文件内业务键重复导致重复持仓落库或静默覆盖：解析阶段即对文件内重复业务键报行级错误（preview 与正式提交语义一致），用户可下载错误明细修正后重导。（整改清单 v2 · V2-3）
- Fix duplicate business keys within one CSV file causing duplicated holdings or silent overwrites. The parse phase now flags in-file duplicate keys as row-level errors (preview matches commit semantics), and users can download the error report to fix and re-import. (Remediation v2 · V2-3)

- 修复基准币切换后历史 `daily_totals` 汇总行不重建、与 snapshot payload 永久失同步：重估全部快照时现在同步按新基准币口径重建对应 `daily_totals` 行，两口径不再混杂。（整改清单 v2 · V2-2）
- Fix historical `daily_totals` rows not being rebuilt after a base currency switch, which left them permanently out of sync with snapshot payloads. Revaluing snapshots now rebuilds the corresponding `daily_totals` rows in the new base currency within the same transaction. (Remediation v2 · V2-2)

- 修复周末/节假日的汇率被错标为当天精确值：中国外汇交易中心按窗口返回最近交易日记录、Frankfurter 在非交易日返回前一工作日数据，两者现在都以响应自带的实际数据日期落库；非交易日查询走历史 fallback 并正确标记为估算值，空缓存冷启动在周末也不再报“无法获取汇率”。（整改清单 v2 · V2-1）
- Fix weekend/holiday FX rates being stored as exact same-day values. Both the CFETS window query and Frankfurter non-trading-day responses now persist under the actual data date from the response; non-trading-day lookups use the historical fallback marked as estimated, and cold starts on weekends no longer fail with “rate unavailable”. (Remediation v2 · V2-1)

### Added

- 录入页单个删除增加二次确认：点击条目的删除按钮现在先弹出确认对话框（显示名称、类型与金额，警示不可撤销），明确点击「确认删除」后才真正删除，防止误点丢数据。
- Add a confirmation step for single-item deletion on the entry page: clicking a row's delete button now opens a dialog showing the item's name, type, and amount with an irreversibility warning, and the deletion only happens after an explicit “Confirm delete”.

- CSV 导入体验优化：预检结果表格新增「名称」列（行号/名称/动作/错误 四列，解析失败的行也会尽力显示原始名称）；提交导入后显示显性化结果横幅——全部成功为绿色、部分失败为琥珀色并附错误明细下载入口、提交失败为红色原因提示，横幅可手动关闭且选择新文件时自动清除；错误明细 CSV 同步增加名称列。（docs/plans/2026-09-13-csv-import-preview-name-and-result-banner.md）
- CSV import UX improvements: the preview table gains a "name" column (row/name/action/error; rows that fail parsing still show their raw name when available); after commit, an explicit result banner appears—green for full success, amber for partial success with an error-report download entry, red with the failure reason on request failure; the banner is dismissible and clears automatically when a new file is selected; the downloadable error report CSV gains a name column too.

- 新增 `docs/整改清单-v2.md`：全仓深度审查报告（44 项发现：4 高 / 19 中 / 21 低），与整改清单 v1 互补，作为本轮逐项修复的基线清单。
- Add `docs/整改清单-v2.md`: a full-repo review report (44 findings: 4 high / 19 medium / 21 low) complementing remediation list v1, serving as the baseline for this round of item-by-item fixes.

## [0.5.0] - 2026-07-03

### Added

- 设置页新增桌面端手动更新入口：用户可主动检查正式版更新，查看版本摘要和官方发布说明，并按“检查、下载、安装并重启”分步操作；自动更新仍会静默下载兜底，两种入口共用同一进度和安装状态。
- Add a desktop manual-update entry to Settings. Users can check for stable releases, review version details and official release notes, then proceed through check, download, and install-and-restart steps. Automatic silent downloads remain available as a fallback, and both entry points share the same progress and installation state.

### Changed

- 同步桌面端、前端与后端版本号为 `0.5.0`，归档本次手动更新功能与修复用于发布。
- Align desktop, frontend, and backend versions to `0.5.0` and archive the manual-update feature and fixes for release.

### Fixed

- 修复 macOS 自动更新在清理包含 `app.asar` 的旧 staging 目录时被 Electron 虚拟文件系统误判为目录、点击“立即升级并重启”无响应的问题；安装流程改用系统 `/bin/rm` 清理 staging，并在清理失败时进入可见的安装错误状态。
- Fix macOS auto-update appearing unresponsive after clicking “Install and restart” when Electron's virtual filesystem treats `app.asar` inside a stale staging directory as a folder. Installation now clears staging through system `/bin/rm` and surfaces a visible install error if cleanup fails.
- 保留 5% 再平衡偏离阈值，同时移除总览页最多展示六项的截断，所有超过阈值的提醒现在都会完整显示。
- Keep the 5% rebalance deviation threshold while removing the six-item Overview cap so every alert above the threshold is displayed.

## [0.4.1] - 2026-07-02

### Changed

- 同步桌面端、前端与后端版本号为 `0.4.1`，准备发布补丁版本。
- Bump desktop, frontend, and backend versions to `0.4.1` for patch release.

### Fixed

- 修复分析看板币种总览中资产与负债构成圆环图的小扇区标签和引导线重叠：共享图表布局现在会先纵向避让标签，空间仍不足时隐藏冲突标签，完整数据仍可通过图例和 Tooltip 查看。
- Fix overlapping small-slice labels and guide lines in the Analytics currency overview asset and liability donut charts. The shared chart layout now shifts labels vertically first and hides remaining conflicts when space is insufficient, while the legend and tooltip continue to expose the complete data.

## [0.4.0] - 2026-07-01

### Added

- 再平衡预警新增当前金额、目标金额和建议增持/减持金额：仅目标占比大于 `0%` 的资产进入所属成员的计算分母，`0%` 或未设置资产不影响其他项目；每位成员目标合计不是 `100%` 时明确提示差额并停止给出调仓建议，不做静默归一化。总览页采用行动优先卡片，分析看板同步增加金额列，显式“一键归一化”也只调整正目标占比项目。
- Add current, target, and suggested buy/sell amounts to rebalance warnings. Only assets with targets above `0%` enter their member's calculation pool, while zero or unset targets no longer affect other assets. If any member's targets do not total `100%`, the UI reports the gap and suppresses adjustment advice without silent normalization. Overview now uses action-first cards, Analytics adds amount columns, and explicit one-click normalization only adjusts positive-target assets.

### Changed

- 同步桌面端、前端与后端版本号为 `0.4.0`，归档本次新增功能与修复记录用于发布。
- Align desktop, frontend, and backend versions to `0.4.0` and archive this release's feature and fix records.

### Fixed

- 修复 Linux GitHub Actions 无法安装桌面端依赖的问题：仅在 macOS DMG 构建中使用的 `ds-store` 改为可选依赖，Linux CI 会跳过其 macOS 专用子依赖，macOS 发布构建仍正常安装；日志写入测试改为等待异步写流实际完成，跨平台构建测试显式注入目标平台，避免并发或 Runner 系统差异造成误报。
- Fix Linux GitHub Actions failing to install desktop dependencies. The `ds-store` package used only for macOS DMG creation is now optional, so Linux CI skips its macOS-only transitive dependency while macOS release builds continue to install it. Logger tests now wait for asynchronous stream writes, and cross-platform build tests inject their target platform to avoid false failures from concurrency or runner OS differences.
- 修复资产与负债录入弹窗中的说明 Tooltip 被滚动正文裁剪：共享 Tooltip 现在通过 Portal 渲染到页面顶层，并根据视口空间自动上下翻转、横向收口，分类、金额与期望占比提示在弹窗边缘及窄窗口下均可完整显示。
- Fix explanatory tooltips in the asset and liability entry dialog being clipped by the scrollable body. The shared Tooltip now renders through a portal and automatically flips vertically and clamps horizontally to the viewport, keeping category, amount, and target-ratio guidance fully visible near dialog edges and in narrow windows.
- 修复导入数据迁移包后，资产明细与 Top Assets 已恢复但总览净资产、总资产、总负债仍为 0，且资产总览趋势无金额的问题：迁移恢复现在会与 `snapshot_daily` 同步清理并重建 `daily_totals` 汇总副本，避免总览继续读取导入前的陈旧汇总。
- Fix Overview net assets, total assets, total liabilities, and trend values remaining at zero after importing a migration package even though holdings and Top Assets were restored. Migration restore now clears and rebuilds the `daily_totals` summary copy alongside `snapshot_daily`, preventing Overview from reading stale pre-import totals.

## [0.3.3] - 2026-06-29

### Changed

- 同步桌面端、前端与后端版本号为 `0.3.3`，更新 README 中的汇率来源、桑基图展示和实际发布流程说明，并让发布流水线测试与 tag 默认使用 `unsigned` 的现行策略一致。
- Align desktop, frontend, and backend versions to `0.3.3`, update the README to document the current FX sources, Sankey behavior, and release workflow, and align the workflow test with the current `unsigned` default for tag releases.

### Fixed

- 修复首次创建 USD 等外币条目时报 `Unexpected token 'I', "Internal Server Error"... is not valid JSON`：原 Frankfurter 地址已重定向，而 `httpx` 默认不跟随重定向，备用 `exchangerate.host` 又已要求 API Key，导致空汇率缓存时所有数据源失效。现改为优先读取中国外汇交易中心公开中间价 JSON，并按 CNY 交叉计算应用支持的全部币种；备用源切换到 Frankfurter 官方直连地址 `api.frankfurter.dev/v1`。两个源均不可用时返回可解析的 JSON 业务错误，不再把后端纯文本 500 暴露为前端 JSON 解析异常。
- Fix foreign-currency creation failing with `Unexpected token 'I', "Internal Server Error"... is not valid JSON` on an empty FX cache. The old Frankfurter host now redirects while `httpx` does not follow redirects by default, and the former `exchangerate.host` fallback now requires an API key, leaving no usable source. The app now reads China Foreign Exchange Trade System central parity JSON first and derives all supported cross rates through CNY, with Frankfurter's official `api.frankfurter.dev/v1` endpoint as fallback. If both sources fail, the API returns a structured JSON error instead of exposing a plain-text HTTP 500 as a frontend JSON parsing failure.
- 修复家庭资产负债桑基图末级标签被图表边界截断，以及自动布局把同一父分类的子项拆散后产生交叉连线：图表左右固定预留 168px 标签空间；服务端按成员、父分类金额和子项金额生成确定性节点顺序，前端关闭 ECharts 迭代重排，使同一父分类的子项保持相邻。
- Fix final-level labels being clipped at the Sankey chart boundary and automatic layout splitting siblings from the same parent into crossing flows. The chart now reserves 168px on both sides for labels; the backend emits a deterministic node order by member, parent amount, and child amount, while the frontend disables ECharts layout iterations so siblings remain adjacent.
- 修复总览页后台刷新部分失败但仍有缓存数据时缺少状态提示：页面现在继续保留最近一次成功结果，并明确提示当前展示的是缓存数据。
- Fix the Overview page providing no status when a background refresh partially fails with cached data available. The page now keeps the last successful result visible and clearly identifies it as cached data.

## [0.3.2] - 2026-06-14

### Fixed

- 修复桌面端左下角在 GitHub API 限速（HTTP 403）或网络抖动时误显"更新失败，重试"按钮。当前已是最新版本时，网络类检查失败会静默降级到上一次成功结论，不再把错误状态持久化到 `state.json` 反复打扰用户；下载 / 校验 / 安装阶段的真实失败仍保留显眼重试入口，并按失败类型细分文案（下载失败 / 校验失败 / 安装失败）。同时加入陈年 error 状态 1 小时 TTL 自动复位、连续失败 4h/24h 退避轮询、旧 state.json 字段向后兼容推断，避免重启后旧错误残留。
- Fix the desktop update notice incorrectly showing "更新失败，重试" in the bottom-left when GitHub Releases API is rate-limited (HTTP 403) or the network is flaky. When the app is already on the latest version, network-class check failures now silently fall back to the last successful conclusion instead of persisting an error state in `state.json` and pestering the user across restarts. Real failures in the download / validation / install stages still surface a prominent retry entry with error-kind-specific labels (download / validation / install). Also added: 1-hour TTL auto-reset for stale error states, 4h/24h backoff polling on consecutive failures, and backward-compatible inference of new fields in old `state.json` files so stale errors don't linger after upgrade.

## [0.3.1] - 2026-06-02

> 本版本重新打了 v0.3.1 tag，覆盖了 2026-06-01 首次发出的同名版本（见下方 `[0.3.1-pre]` 段）。原 v0.3.1 因桌面 preload 在 sandbox 下加载失败、首页持续触发 CORS 误报与 HTTP 401，实质不可用，故重发覆盖。

### Fixed

- 修复资产负债录入页「当前还没有可用成员」黄色提示卡里的文案与按钮垂直方向贴顶、卡片底部留白：`CardContent` 默认带 `pt-0`（设计上是和 `CardHeader` 配套使用），单独用它做 banner 时只加 `pt-5` 在 ≥md 屏幕上会被默认的 `md:pt-0` 覆盖回零。改为显式 `p-5 md:p-6` 让上下 padding 一致，文字与按钮在 flex 居中后整体视觉居中卡片。
- Fix the vertical alignment of the "no member yet" amber banner on the Entry page: `CardContent` defaults to `pt-0` (designed to pair with `CardHeader`); using it standalone with only an added `pt-5` got reset to zero by the default `md:pt-0` on ≥md screens, leaving the text/button hugging the top with empty space below. Switch to explicit `p-5 md:p-6` so top and bottom paddings match and the flex-centered content sits visually centered in the card.
- 修复桌面端打开几秒后 OverviewPage 黄色 banner "正在连接本地服务" 误报：根因是 frontend 通过 `file://` 加载、`fetch` 到 `http://127.0.0.1:<port>` 触发 CORS 预检，但 `desktop/src/config.ts` 主动注入 `HBS_CORS_ORIGINS=''` 让 `CORSMiddleware` 完全不挂载（而 `X-HBS-Token` + JSON Content-Type 会强制带上预检），所有 `/api/v1/*` 请求都以 `TypeError: Failed to fetch` 失败，命中 `OverviewPage` 网络错误正则，4 个 query 全部 isError → `allNetworkError=true`。改成同源：`spawnBackend` 把 `HBS_FRONTEND_DIST_DIR` 注入 sidecar，bootstrap 的 `startBackend` 把 appUrl 从 `file://...index.html` 改成 `http://127.0.0.1:<port>/`，让 frontend 与后端 origin 一致，浏览器直接放行同源请求，不再发预检。HashRouter 在 http:// 下行为不变。
- Fix the desktop OverviewPage incorrectly showing the yellow "connecting to local service" banner a few seconds after launch. Root cause: the frontend was loaded via `file://` and `fetch`-ing `http://127.0.0.1:<port>` triggered a CORS preflight, but `desktop/src/config.ts` set `HBS_CORS_ORIGINS=''` which skips `CORSMiddleware` entirely. Combined with `X-HBS-Token` + JSON `Content-Type` (both non-safelisted, forcing a preflight), every `/api/v1/*` request failed with `TypeError: Failed to fetch`, matching `OverviewPage`'s network-error regex; all four queries hit `isError` → `allNetworkError=true` → yellow banner. Make the desktop runtime same-origin: `spawnBackend` now passes `HBS_FRONTEND_DIST_DIR` so the sidecar serves the SPA, and the bootstrap `startBackend` returns `http://127.0.0.1:<port>/` as the app URL instead of the `file://...index.html`. The browser no longer cross-origin-checks the API; HashRouter behavior is unchanged on http://.
- 修复 `desktop/src/bootstrap-controller.ts` 的端口竞态：原本「先 fire prepare 再同步建窗口」的并行优化在生产中根本拿不到端口——`findAvailablePort` 是跨 tick 的 libuv I/O，BrowserWindow 同步构造时 `backendController.getPort()` 必为 null，导致 preload 拿到的 `additionalArguments=[]`、`apiBaseUrl=undefined`。改成先 `await prepare` 再 `ensureWindow`，同时 catch 分支把 `ensureWindow` 移到 `showErrorDialog` 之前，避免 prepare 阶段失败时弹无主对话框。`bootstrap-controller.test.ts` 的"启动流程会先完成准备步骤"用例之前是假阳性（mock prepare 没真 await），改写为真异步 I/O 跨 tick 验证，未来若 race 重新引入会立即失败。
- Fix a port race in `desktop/src/bootstrap-controller.ts`. The "fire prepare, then synchronously build the window" optimization could never see the port in production: `findAvailablePort` is libuv I/O across ticks, so when the `BrowserWindow` constructor runs synchronously, `backendController.getPort()` is still `null` and the preload script gets `additionalArguments=[]` / `apiBaseUrl=undefined`. Now `await dependencies.prepare?.()` completes before `ensureWindow()`. Also, in the catch branch `ensureWindow` is moved before `showErrorDialog` so a prepare-stage failure no longer pops a parentless error dialog. The `"启动流程会先完成准备步骤"` test in `bootstrap-controller.test.ts` was a false positive (the mocked `prepare` never actually awaited); it now uses real async I/O across ticks so any future regression is caught.
- 修复本机 Node 比 22 LTS 新（如 v26）时 `npm --prefix desktop run make:dmg:*` 失败：`ds-store` 依赖的 `macos-alias` 原生模块 ABI 与新 Node 对不上（`NODE_MODULE_VERSION 133 vs 147`），抛出后 dmg 阶段中断。`desktop/package.json` 加 `postinstall: npm rebuild macos-alias --if-present`，让本机依赖装好后立即按当前 Node 重编一次；CI 上 Node 22 与该模块预编译版本一致，rebuild 也是 no-op，不引入额外开销。
- Fix `npm --prefix desktop run make:dmg:*` failing when the host Node is newer than 22 LTS (e.g. v26). `ds-store`'s `macos-alias` native module is shipped pre-built for `NODE_MODULE_VERSION 133` and crashes the dmg step under newer Node ABIs (e.g. 147). Add `postinstall: npm rebuild macos-alias --if-present` to `desktop/package.json` so a rebuild happens right after install on the host; CI on Node 22 is already ABI-compatible, so the rebuild is a no-op there.
- 修复打包后 preload 永远加载失败（`Unable to load preload script: ... Error: module not found: ./preload-bridge.js`）：原本 `desktop/src/preload.cts` 编译成 CJS 后 `require('./preload-bridge.js')`，而后者是 ESM；更关键的是 `webPreferences.sandbox=true` 下 Electron 的 sandboxed preload runtime 只允许 require `electron` 自身，任何相对路径的本地 module 都会被拒绝。后果是 `__HBS_DESKTOP__` 从未被 `contextBridge.exposeInMainWorld` 暴露，frontend 的 `getDesktopBridge()` 永远返回 undefined，请求绕过 desktop bridge → 没带 `X-HBS-Token` → backend 401。之前 file:// 模式下被 CORS 黄色 banner 误报掩盖，同源化后真相暴露成红色 HTTP 401。把 `preload-bridge.ts` 中需要 sandboxed preload 运行时使用的逻辑直接内联进 `preload.cts`，让 `preload.cjs` 自包含、只 require `electron`；`preload-bridge.ts` 保留为 ESM 给单元测试 import。
- Fix the packaged preload always failing to load (`Unable to load preload script: ... Error: module not found: ./preload-bridge.js`). `desktop/src/preload.cts` was compiled to CJS and `require('./preload-bridge.js')` (ESM); more importantly, with `webPreferences.sandbox=true` Electron's sandboxed preload runtime only allows `require('electron')` and rejects any relative path module. The result was that `__HBS_DESKTOP__` was never exposed via `contextBridge.exposeInMainWorld`; frontend's `getDesktopBridge()` always returned `undefined`, so requests bypassed the desktop bridge, never carried `X-HBS-Token`, and the backend returned 401. The yellow banner under `file://` was masking this — once the same-origin fix landed, the same root cause surfaced as red HTTP 401 errors. Inline the runtime logic from `preload-bridge.ts` directly into `preload.cts` so the compiled `preload.cjs` is self-contained and only requires `electron`. `preload-bridge.ts` is kept as the ESM source of truth for unit tests.

## [0.3.1-pre] - 2026-06-01

> 已被 `[0.3.1] - 2026-06-02` 覆盖。该版本曾发布到 GitHub release 但实质不可用：preload 在 Electron sandbox 下加载失败导致桌面 token 无法注入、首页 4 个 query 持续触发 CORS 预检失败。保留本段以记录历史。

### Added

- `uiStore` 接入 zustand `persist` middleware：localStorage key `hbs-ui-store`，持久化分析时间段 / view / 选中币种 / 初始化标志四项；setter 由 partialize 显式过滤不写入存储。跨刷新 / 重启保留用户上次选择，避免每次进入分析页都要重选时间段与币种。
- Persist `uiStore` via the zustand `persist` middleware. The analytics date range, view, selected currency, and initialization flag are saved to localStorage under key `hbs-ui-store`; setters are explicitly excluded via `partialize`. User selections now survive refreshes and app restarts so the analytics page no longer demands re-selecting the date range and currency on every visit.

### Changed

- `.github/workflows/ci.yml` 的 frontend / desktop job 把 `node-version` 从 `"20"` 升到 `"22"`，与 `release.yml` 对齐——测试通过版本与发布版本不再漂移，避免 CI 绿但 release build 红的情况。同步在两个 setup-node 步骤加注释说明：release 流水线 `make-macos-release.mjs` 通过 type-stripping 加载 `forge.config.ts`，Node 22 LTS 原生支持、Node 20 会报 `Unknown file extension .ts`。
- Bump `node-version` from `"20"` to `"22"` in both the frontend and desktop jobs of `.github/workflows/ci.yml`, aligning CI with `release.yml`. The test version must equal the publish version, eliminating the "CI green but release build red" drift. Inline comments on both setup-node steps spell out the reason: the release pipeline's `make-macos-release.mjs` loads `forge.config.ts` via Node's native type-stripping, supported by Node 22 LTS but not by Node 20 (which reports `Unknown file extension .ts`).

### Fixed

- 修复 308063c 引入的 `HBS_MACOS_RELEASE_MODE=unsigned` 路径在 CI 上失败（连续 4 次 release run 全挂）：`@electron/osx-sign` 不认 ad-hoc identity `-`、PyInstaller Python.framework 内部 symlink 让 `codesign` 拒绝。最终方案：unsigned 模式完全跳过 sign + verify——与 codex 分支成功发布的 run 26746152749 行为对齐。Electron 出厂 helpers 及 PyInstaller 二进制保持各自工具链已有的签名，用户首次启动时需右键→打开或 `xattr -cr` 放行。developer-id 模式（配合 Apple 证书 + notarization）仍走完整签名链路不受影响。
- Fix the `HBS_MACOS_RELEASE_MODE=unsigned` path introduced by 308063c which failed on CI (4 consecutive release runs broken). `@electron/osx-sign` rejects the ad-hoc identity `-`, and PyInstaller's `Python.framework` internal symlinks make `codesign` refuse the bundle. Final approach: skip sign + verify entirely in unsigned mode — matching the behavior of the codex branch's successful release run 26746152749. Electron helpers and PyInstaller binaries keep their factory signatures; users must right-click → Open or `xattr -cr` on first launch. The developer-id mode (with Apple certificate + notarization) remains fully functional.
- 修复 v0.3.0 macOS DMG 安装后启动崩溃：旧 `desktop/scripts/build-dmg.mjs#copyAppToStaging` 直接 `cpSync(... { recursive: true })`，把 `Electron Framework.framework` 的相对 symlink（`Electron Framework -> Versions/Current/Electron Framework` 等）解析成构建机绝对路径，用户机器上 dyld 会报 Library missing。改用 `cpSync(... { verbatimSymlinks: true })` 保留相对链接，并新增 `validateMacAppBundleForDistribution` 在 staging 前后双重校验 framework binary 存在 + 递归拒绝 framework 目录内任何绝对 symlink；新增 `desktop/tests/build-dmg.test.ts` 回归测试覆盖相对 symlink 保留、缺失 framework、绝对 symlink 拒绝三个场景。
- Fix the v0.3.0 macOS DMG launch crash. The old `desktop/scripts/build-dmg.mjs#copyAppToStaging` did a plain recursive `cpSync` and Node resolved `Electron Framework.framework` relative symlinks (`Electron Framework -> Versions/Current/Electron Framework`, etc.) into absolute build-machine paths, so dyld reported "Library missing" on user machines. Switch to `cpSync(... { verbatimSymlinks: true })` to keep the links relative, and add `validateMacAppBundleForDistribution` which checks the framework binary exists both before and after staging and recursively rejects any absolute symlink inside `Contents/Frameworks`. Regression tests in `desktop/tests/build-dmg.test.ts` lock down the three scenarios.
- 缓解 GitHub Actions macOS release runner 上 `hdiutil convert` 偶发 `Resource temporarily unavailable` 中断发布：`runHdiutil` 增加可注入 runner / sleep 的重试包装；`convertToCompressed` 启用最多 3 次、间隔 1.5s 的重试，匹配条件白名单严格限定为 `Resource temporarily unavailable`，其他错误不重试。
- Mitigate intermittent `hdiutil convert` failing with `Resource temporarily unavailable` on the GitHub Actions macOS release runner. `runHdiutil` now accepts an injectable `runner` / `sleep` pair and `convertToCompressed` retries up to 3 times with a 1.5 s gap, gated by a strict whitelist that only matches the `Resource temporarily unavailable` message — other errors fail fast.
- EntryPage 修复 `memberDeleteOptions` useMemo 依赖数组语义不一致：`members` 之前是 `membersQuery.data ?? EMPTY_MEMBERS` 不带 useMemo，但下游 `memberDeleteOptions` 依赖数组用的是 `membersQuery.data`（而不是 `members`）。本次把 `members` 用 useMemo 兜底，下游统一改依赖 `members`，避免数据从 undefined → [] 切换时下游漏掉重算 / 重复 invalidate 的潜伏 bug。
- Fix the latent dependency-array inconsistency around `memberDeleteOptions` in EntryPage. `members` was previously the bare expression `membersQuery.data ?? EMPTY_MEMBERS` (not memoized), while a downstream `useMemo` listed `membersQuery.data` (not `members`) in its dependency array. The mix meant the downstream calculation could miss recomputes around the `undefined → []` transition. Wrap `members` in `useMemo` and point the downstream `useMemo` at `members` so the dependency is semantically explicit and consistent.

### Performance

#### Backend hot path

- 优化：`compute_correlation` 循环外预算每个资产的 returns，剔除 N² 次冗余 _returns 调用（语义略改：先 returns 后 align，更保守的 N/A 判定） / Pre-compute per-asset returns outside the N² loop, eliminating redundant _returns calls (semantic shift: returns-then-align is more conservative for N/A detection).
- 优化：migration export 一次 IN(...) 预取所有 holdings 用到的 Category 名，替代 per-holding lazy `session.get` 三连查 / Prefetch all referenced Category names in one IN(...) query during migration export, replacing the per-holding lazy `session.get` triple lookup.
- 优化：`build_daily_series` cache fingerprint 改绑 `daily_totals` 表三元组（MAX snapshot_date / COUNT / MAX generated_at），剔除 holdings SELECT；`DailyTotal.generated_at` 加 `onupdate` 让同日重算也能让 cache 失效 / Switch `build_daily_series` cache fingerprint to `daily_totals` triple (drop holdings SELECT); add `onupdate` to `DailyTotal.generated_at` so same-day recompute invalidates cache.
- 优化：HoldingItem 索引重构 — 删 `ix_holding_item_is_deleted` / `ix_holding_item_type`（selectivity 太低 planner 用不上），加 `(family_id, is_deleted, updated_at)` 与 `(family_id, member_id, is_deleted)` 复合索引匹配 list_holdings / per-member 热路径 / Refactor HoldingItem indexes — drop low-selectivity `is_deleted` / `type` singletons, add `(family_id, is_deleted, updated_at)` and `(family_id, member_id, is_deleted)` composites to cover list and per-member hot paths.
- 优化：FX `_upsert_daily_rates` 改用 SQLite ON CONFLICT DO UPDATE batch upsert，单币种 SELECT 全消除，~150ms → ~30ms / Replace per-currency SELECT-then-add with batched `INSERT ... ON CONFLICT DO UPDATE` in FX upsert (~150ms → ~30ms).
- 优化：`SnapshotDaily.payload_json` 改 deferred + `list_daily_snapshots` 不再附带 payload，单次端点 ~500ms → <50ms；新增 `get_daily_snapshot(date)` 走 undefer 单天取 payload / Mark `SnapshotDaily.payload_json` as deferred and drop payload from `list_daily_snapshots`; single-call latency ~500ms → <50ms with new `get_daily_snapshot(date)` for full payload.
- 优化：CSV 导入逐行 SELECT 改为预取字典，1k 行从 ~10s 降到 <500ms / Refactor CSV import to use prefetched dictionaries (~10s → <500ms for 1k rows).

#### Frontend render & paint

- Sankey chart label formatter 提到模块顶层 + 节点预计算 `__label` / `__displayName`：原 `buildSankeyChartOption` 在 `data.nodes.map` 内对每个节点创建 `formatter: () => getDefaultLabel(node)` 与 `formatter: () => getDisplayName(node)` 两个新闭包（节点数百时是 N×2 个 captured-this 函数 + 持有 node 引用阻碍 GC）。改为模块顶层 `sankeyLabelFormatter` / `sankeyEmphasisLabelFormatter` 共享读 `params.data.__label / __displayName`，节点 map 时直接预计算字符串字段。
- Lift the Sankey label formatters to module top-level and pre-compute `__label` / `__displayName` on each node. `buildSankeyChartOption` previously created `formatter: () => getDefaultLabel(node)` and `formatter: () => getDisplayName(node)` closures per node inside `data.nodes.map` — N×2 captured-this closures holding node references, which hurts GC at hundreds of nodes. Two top-level formatters (`sankeyLabelFormatter` / `sankeyEmphasisLabelFormatter`) now read `params.data.__label` / `__displayName` precomputed during the map.
- AppShell 移动端 sticky header 的 `backdrop-blur-md` 改为条件挂载：仅在侧边抽屉打开（mobileOpen）时挂上毛玻璃效果，抽屉关闭时回退 `bg-background/95` 不再付 GPU 合成开销。
- Gate the mobile sticky header's `backdrop-blur-md` in AppShell on the sidebar drawer state.
- 替换 `transition-all` 为命名属性 transition：`.surface-card-interactive` 改 `transition-[box-shadow,transform,background-color] duration-150`、`will-change: transform` 仅在 :hover 时挂上；AppShell 侧边栏导航按钮改 `transition-[background-color,color,box-shadow] duration-150`。
- Replace `transition-all` with explicit property lists across `.surface-card-interactive` and AppShell sidebar nav buttons.
- 三个 entry 组件 React.memo 包装并稳定父端 handler：CategoryTreePicker / EntryHoldingFormDialog / EntryTargetRatioSummary（含内部 MemberAllocationCard）均改为 `export const X = memo(XBase)`；EntryPage 端将原 inline arrow handler 替换为 useCallback 稳定 handler。
- Wrap three entry components in React.memo and stabilize their parent handlers (CategoryTreePicker, EntryHoldingFormDialog, EntryTargetRatioSummary).
- 大列表虚拟化：引入 `@tanstack/react-virtual`，在 ImportPage CSV 预检结果表和 CurrencyAnalyticsSection 币种明细表内按 `rows.length > 50` 走 `useVirtualizer`。EntryHoldingsTable 跳过（嵌套 GroupBlock 单组通常 <50 行，已有 EntryHoldingRow memo）。
- Add list virtualization via `@tanstack/react-virtual` in ImportPage and CurrencyAnalyticsSection (>50 rows). EntryHoldingsTable skipped (nested GroupBlock keeps each group below threshold).
- 在 EntryPage / MembersPage / OverviewPage / ImportPage 的 useQuery 显式设置 staleTime：holdings 60s，members / categories / importLogs 5 分钟。
- Set explicit `staleTime` on holdings / members / categories / importLogs queries.
- AnalyticsPage 合并 7 次独立 `useUIStore` selector 为单次 `useShallow` 解构。
- Replace 7 individual `useUIStore` selector calls in AnalyticsPage with a single `useShallow` destructure.
- EntryHoldingsTable 行级抽出 `EntryHoldingRow` 为独立 React.memo 组件，三个 inline handler 用 useCallback 锁定。
- Extract per-row `EntryHoldingRow` as a standalone React.memo component with `useCallback`-stable handlers.
- ECharts 按图表类型按需注册：原 `ECharts.tsx` 顶层一次性 `echarts.use` 全 5 类 chart + 通用组件改为各 chart 组件按需 use 自己用到的类型。各 chart 组件被 vite 自动拆成独立小 chunk，为后续按 tab 拆分 lazy load echarts 子集打基础。
- Register echarts types per chart instead of top-level eager use; vite now splits each chart component into its own chunk.

#### Build & CI

- `.github/workflows/release.yml` 增加 pip download cache 与 PyInstaller bytecode cache 两层缓存。原 release 流水线每次都重新 `pip install -r backend/requirements-desktop.txt`（含 PyInstaller 等大包，60-120 s），且 PyInstaller 每次冷打包都要重做完整 import-graph 分析。本次：(1) `actions/setup-python@v5` 加 `cache: pip` + `cache-dependency-path: backend/requirements-desktop.txt`（与 ci.yml backend job 同模式，setup-python 跨平台自动处理 macOS `~/Library/Caches/pip` 与 Linux `~/.cache/pip` 路径差异）；(2) 在 "Build DMG + ZIP (arm64)" 之前加 `actions/cache@v4` 缓存 `backend/.pyinstaller/`，key 由 `requirements-desktop.txt` + `build_desktop.py` 联合 hash 组成。release 流水线预估 -1 ~ -2 min。
- Add a pip download cache and a PyInstaller bytecode cache to `.github/workflows/release.yml`. Previously every release run re-installed `backend/requirements-desktop.txt` from scratch (includes large packages like PyInstaller, 60-120 s) and re-ran PyInstaller's full import-graph analysis on every cold build. This commit (1) adds `cache: pip` + `cache-dependency-path: backend/requirements-desktop.txt` to the `actions/setup-python@v5` step — same pattern already used in ci.yml's backend job, with setup-python handling the macOS `~/Library/Caches/pip` vs Linux `~/.cache/pip` path difference transparently; and (2) adds an `actions/cache@v4` step before "Build DMG + ZIP (arm64)" that caches `backend/.pyinstaller/` keyed on a combined hash of `requirements-desktop.txt` + `build_desktop.py`. Estimated release pipeline saving 1-2 min.
- `backend/build_desktop.py` PyInstaller `--exclude-module` 列表追加 9 个运行期不用的模块：`numpy`、`distutils`、`lib2to3`、`pydoc_data`、`wheel`、`pip`、`PIL.ImageTk`、`multiprocessing.tests`、`xml.dom.minidom.tests`。0.3.0 已 exclude watchfiles / tkinter / pytest 等，但 onedir `_internal` 仍带这批未引用模块。估计 DMG -8 ~ -15 MB（实际收益待 CI build 验证）。未启用 UPX：UPX 压缩与 macOS Gatekeeper / Notarize 历史上有兼容性问题，标为高风险延后。
- Append nine more runtime-unused modules to the PyInstaller `--exclude-module` list in `backend/build_desktop.py`: `numpy`, `distutils`, `lib2to3`, `pydoc_data`, `wheel`, `pip`, `PIL.ImageTk`, `multiprocessing.tests`, `xml.dom.minidom.tests`. v0.3.0 already excluded watchfiles / tkinter / pytest / setuptools, but the onedir `_internal` directory still shipped these modules that the sidecar never imports. Estimated DMG drop 8-15 MB (actual saving to be measured on the next CI build). UPX is intentionally not enabled — UPX compression has a long history of breaking macOS Gatekeeper / Notarize and is filed as a high-risk follow-up.

#### Desktop startup & UX

- 新增：桌面端记住主窗口上次关闭时的位置与尺寸，启动时还原；外接屏拔掉或落到屏幕外时回退为默认 1440x960 居中 / Remember the main window's last position and size across desktop launches, falling back to the default 1440x960 centred when the saved bounds no longer overlap any current display.
- 优化：bootstrap 阶段 prepare 与 ensureWindow 改并行，loading 页提前 20-100ms 出现 / Run prepare and ensureWindow in parallel during bootstrap so the loading page appears 20-100ms earlier.
- 优化：electron-packager 限定 electronLanguages 为 zh_CN + en，DMG 体积减少 8-12 MB / Restrict electronLanguages to zh_CN + en to shrink the DMG by 8-12 MB.
- 优化：BrowserWindow 改 show:false + ready-to-show，消除桌面端首启白闪 / Hide BrowserWindow until ready-to-show to remove desktop launch white flash.

#### Desktop runtime

- 新增：macOS 休眠唤醒后 `powerMonitor.on('resume')` 探活 sidecar，必要时重启（30 s 节流） / On macOS, probe the sidecar via `powerMonitor.on('resume')` after system wake and restart it if unhealthy (30 s throttled).
- 新增：append 模式 main.log file logger（1 s 或 200 行 flush），renderer console-message 同时落盘；错误页加「打开日志目录」按钮 / Append-mode `main.log` logger (1 s or 200-line flush); renderer console output also mirrored to disk; startup error page gains "open logs directory" action.
- 优化：renderer console-message 转发限级——打包态仅转发 warning/error，开发态仍全量；配合 file logger 不丢失 warning/error / Downgrade renderer console-message forwarding in packaged mode to `level >= 2`; combined with the file logger, packaged stdio is much quieter without losing warnings/errors.
- 优化：update state.json 改 `fs/promises.writeFile` 异步写，listener 全部 try/catch 包裹避免单个 listener 抛错阻塞广播 / Persist update state.json via `fs/promises.writeFile` and wrap each listener invocation in try/catch.
- 修复：update 下载改写 `.partial` 临时文件，SHA-256 通过后 atomic rename；避免半截 zip 触发 sanitize 重下整包 / Write update downloads to `<asset>.zip.partial` and atomically rename to the final archive only after SHA-256 passes; eliminates half-downloaded zips and forced re-downloads.

### Security

- 安全：桌面端 API token 从 process.argv 改 IPC 获取，消除 ps -ef 暴露 / Migrate desktop API token from process.argv to IPC to remove ps -ef leak.

#### Backend tail

- `backend/app/models/holding_item.py` 的 `member` relationship 由默认的 `lazy="select"` 改为 `lazy="joined"`：v0.3.0 当前 list_holdings / list_daily 等热路径不直接读 `holding.member`（前端用 `member_id` + 单独的 members 列表自己 join），所以这步是预防性 — 一旦未来某条新路径开始 `holding.member.name` 用法，避免悄无声息引入 N+1，每条 holding 多一次 SELECT。joined 加载在单条主表查询里通过 LEFT OUTER JOIN 一次性带回 member 行，不影响现有 family-scope 过滤与 `holdings.id ASC` 排序。
- Switch the `member` relationship on `HoldingItem` from the implicit `lazy="select"` to `lazy="joined"`. The v0.3.0 hot paths don't currently dereference `holding.member` — the frontend joins via the separate members list using `member_id` — so this is a preventive change: any future code path that reaches for `holding.member.name` would otherwise silently introduce an N+1 (one extra SELECT per holding). With `joined`, the member row is fetched in the same statement via LEFT OUTER JOIN, leaving the family-scope filter and `holdings.id ASC` ordering unchanged.
- `backend/app/utils/serialization.py` 扩展为 orjson 薄包装（`dumps` / `dumps_bytes` / `loads`），全 `backend/app/` 下的 `import json` + `json.dumps` / `json.loads` 统一改走 orjson：snapshot 序列化与反序列化、migration manifest / ndjson 读写。orjson 默认产 UTF-8 bytes 等价 `ensure_ascii=False`，序列化速度比标准 `json` 快数倍；1 MB snapshot payload 每次写入预计 -10 ~ -30 ms。`backend/requirements.txt` 加 `orjson==3.11.9`（lock 同步），`backend/build_desktop.py` PyInstaller 命令行加 `--hidden-import=orjson` 兜底防打包丢 native 依赖。
- Swap the backend hot path from stdlib `json` to `orjson` via a thin wrapper in `backend/app/utils/serialization.py` (`dumps` / `dumps_bytes` / `loads`). Every `import json` + `json.dumps` / `json.loads` under `backend/app/` is rewritten across snapshot serialise/deserialise and migration manifest/ndjson I/O. orjson's default byte output equals `json.dumps(..., ensure_ascii=False)` and is several times faster than stdlib; an estimated 10-30 ms saving per 1 MB snapshot write. `backend/requirements.txt` gains `orjson==3.11.9` (lock synced); `backend/build_desktop.py` adds `--hidden-import=orjson` so PyInstaller reliably bundles the native extension.
- `backend/tests/conftest.py` 改 in-memory SQLite + per-test SAVEPOINT 隔离：原跑 file-based `data/test.db` 跨 test 状态污染（family.id 漂移、import 残留 holdings、settings.fx_provider 不复位等）。新 conftest 覆写 engine 为 `sqlite:///:memory:` + StaticPool 让所有 SessionLocal 共享，跨过 alembic 用 `create_all` + `ensure_seed_data` 建一次 schema；function-scoped autouse fixture 给每个 test 包 outer transaction + nested SAVEPOINT 隔离，test 结束 rollback 抹掉本次 mutate。套件总时长 16.74s → 13.42s（-20%），同时顺手修复了 baseline 中因 fx_provider 污染失败的 `test_update_settings_without_fx_provider_succeeds_and_keeps_default_provider`（剩余 2 个 FX 网络 baseline fail 无关）。
- Move the backend test suite to in-memory SQLite with per-test SAVEPOINT isolation. The previous `backend/tests/conftest.py` ran a file-based `data/test.db` shared across all tests, leaking state (family-id drift, residual holdings from import tests, `settings.fx_provider` not reset, etc.). The new conftest overrides the engine to `sqlite:///:memory:` with `StaticPool` so every `SessionLocal()` shares the same database, bootstraps the schema once via `create_all` + `ensure_seed_data`, and wraps each test in an outer transaction + nested SAVEPOINT that rolls back at exit. Total suite time 16.74s → 13.42s (-20%); also fixes the previously-failing `test_update_settings_without_fx_provider_succeeds_and_keeps_default_provider` (baseline FX-provider pollution). The two remaining `test_import_service` failures are a pre-existing FX network issue unrelated to this change.

## [0.3.0] - 2026-05-23

### Added

- 新增 `/api/v1/snapshots/events/summary` 与 `/api/v1/snapshots/daily/summary` 两个 metadata-only 端点：原 `/events`、`/daily` list 接口会反序列化每条快照的完整 payload_json（events `limit≤500` × ~20 KB、daily `limit≤1000` × ~20 KB，最大可达几 MB），summary 端点只查关键字段（events 返 `id/family_id/trigger_type/snapshot_at`；daily 直接读 L1 引入的 `daily_totals` slim 表返 `snapshot_date/total_asset/total_liability/net_asset`），不触碰 payload_json，相同 limit 下响应体积下降 ~95%。旧端点保留不动以维持向后兼容。`SnapshotService` 同步新增 `list_event_summaries` / `list_daily_summaries` 两个方法。来源：性能计划 L5 + P1#9 + P2#13。
- Add two metadata-only endpoints `/api/v1/snapshots/events/summary` and `/api/v1/snapshots/daily/summary` alongside the existing list endpoints. The old `/events` and `/daily` list calls deserialise each snapshot's full `payload_json` (events up to 500 × ~20 KB, daily up to 1000 × ~20 KB — can be multiple MB), while the new summary variants only project key fields: the events summary returns `id / family_id / trigger_type / snapshot_at`, and the daily summary reads directly from the `daily_totals` slim table introduced in L1 to return `snapshot_date / total_asset / total_liability / net_asset`. Response body drops by ~95% at the same `limit`. The old endpoints are retained for backwards compatibility. `SnapshotService` gains matching `list_event_summaries` and `list_daily_summaries` methods. Tracks L5 + P1#9 + P2#13 of the performance plan.

### Performance

- `jobs/scheduler.py` 模块级 `BackgroundScheduler` 实例化改 lazy：原 `scheduler = BackgroundScheduler(...)` 在 import 时就会创建 scheduler 对象 + 预留 executor pool，即使 `HBS_ENABLE_SCHEDULER=false` 的场景也付这份开销。改为 `_scheduler` 私有变量 + `_get_or_create_scheduler()` 工厂函数，仅 `start_scheduler()` 真正调用时才创建。配合 Q7（daily snapshot 异步）和 M8（worker 限 1）形成 backend 冷启动综合优化。L4 计划文档原范围更激进（lazy import 非必需模块、alembic offline migration），但 Q7 已经把"启动卡 /health"主因（同步 daily snapshot）解决，剩余空间边际，本次只保守落地这一处。来源：性能计划 L4 + Electron P0#1 余量。
- Make the module-level `BackgroundScheduler` instantiation in `jobs/scheduler.py` lazy. The previous `scheduler = BackgroundScheduler(...)` ran at import time and created a scheduler object plus reserved an executor pool even when `HBS_ENABLE_SCHEDULER=false` — pure dead weight on cold start in that config. The instance is now created on first `start_scheduler()` call via a `_get_or_create_scheduler()` factory backed by a private `_scheduler` slot. This complements Q7 (async daily snapshot off the lifespan thread) and M8 (single-worker executor) for the full cold-start picture. The L4 plan also called for aggressively lazy-importing non-critical modules and switching to alembic offline migration, but Q7 already removed the dominant cause of slow `/health` (synchronous daily snapshot), so the remaining wins were marginal — this commit takes only the conservative slice. Tracks L4 of the performance plan and remaining items of Electron P0#1.

### Changed

- `holding_service._refresh_snapshots` 不再写 event snapshot：原 holding 单条 create / update / delete / bulk-update-target-ratio 路径每次都同时写 event snapshot + daily snapshot，单次 mutate = 2× JSON serialize + 2× DB INSERT。grep 全仓库 `/api/v1/snapshots/events`、`fetchSnapshotEvents`、`listEventSnapshots` 均无任何前端 / 脚本消费方（写而不读的纯历史记录）。改为只刷 daily snapshot；高价值事件（CSV import / settings.base_currency 变更）仍由 `import_service` / `settings_service` 直接调 `SnapshotService.create_event_snapshot` 显式写。`trigger_type` / `note` 参数保留（unused）以免破坏所有调用方签名。holding 编辑后端 IO ~-50%。配套更新 2 个测试断言（`test_create_holding_via_api_creates_snapshot` / `test_bulk_update_target_ratio_normalizes_member_assets`）改查 daily snapshot 而不是 event snapshot。来源：性能计划 L3 + P2#15。
- `holding_service._refresh_snapshots` stops writing event snapshots. Previously every single-row create / update / delete / bulk-update-target-ratio path wrote both an event snapshot and a daily snapshot — each mutation cost 2× JSON serialise + 2× DB INSERT for the same data. A grep across the repo for `/api/v1/snapshots/events`, `fetchSnapshotEvents` and `listEventSnapshots` found zero frontend or script consumers (it was a write-and-never-read audit log). The helper now only refreshes the daily snapshot; the genuinely high-value events (CSV import, settings.base_currency change) still call `SnapshotService.create_event_snapshot` explicitly from `import_service` / `settings_service` respectively. The `trigger_type` / `note` parameters are retained on the helper signature (unused, marked as such) so callers don't have to change. Per-mutation backend IO drops ~50%. Two tests are updated to assert against daily snapshots instead of event snapshots. Tracks L3 + P2#15 of the performance plan.

### Performance

- `backend/build_desktop.py` PyInstaller 命令行加 `--exclude-module` 排除 sidecar 运行时不用的模块：`watchfiles`（uvicorn[standard] 默认拉但只在 reload 模式用）、`tkinter`、`unittest`、`test`、`pytest` / `_pytest`、`setuptools`。bundle 大小 / 启动 import 时间下降；具体收益取决于 Python 版本与依赖图，估计 -10 ~ -30 MB（DMG 145 MB），冷启动 import -0.5 ~ -1.5s。来源：性能计划 L2 + Electron P1#4。
- Add a `--exclude-module` list to the PyInstaller invocation in `backend/build_desktop.py` to drop modules the sidecar never uses at runtime: `watchfiles` (pulled by `uvicorn[standard]` but only needed in reload mode), `tkinter`, `unittest`, `test`, `pytest` / `_pytest`, `setuptools`. Bundle size and cold-import time both shrink; the exact saving depends on the Python/dependency graph but is estimated at -10 to -30 MB off the 145 MB DMG and -0.5 to -1.5 s off the cold-start import phase. Tracks L2 of the performance plan and Electron P1#4.

### Added

- 新增 `daily_totals` 表与对应 `DailyTotal` 模型作为 `snapshot_daily.payload_json` 的 slim 副本，存 `(family_id, snapshot_date, total_asset, total_liability, net_asset, generated_at)` 五字段，给「totals-only」端点（轻量净资产趋势、未来可能新增的迷你图）一条不必反序列化 N 天 payload 的快路径。`snapshot_daily.payload_json` 仍是 holding 粒度的真理源（sankey / rebalance / currency-overview 依赖）。alembic migration `20260523_000001_daily_totals.py` 创建表 + UNIQUE(family_id, snapshot_date) + 一次性从存量 `snapshot_daily.payload_json.totals` 回填（`INSERT OR IGNORE`）。`SnapshotService.create_daily_snapshot` 在 upsert snapshot_daily 时通过 `_upsert_daily_total` helper 同步双写，写路径多一次 small upsert 但读路径将来可以省去全量反序列化。当前 trend 端点仍读 payload_json（要 per-asset 序列），未来若新增 totals-only 端点可直接读此表。来源：性能计划 L1。
- Add a `daily_totals` table (and `DailyTotal` model) as a slim companion to `snapshot_daily.payload_json`. It stores `(family_id, snapshot_date, total_asset, total_liability, net_asset, generated_at)` — five columns, no holding-grained array — so future totals-only endpoints (lightweight net-asset sparklines, etc.) can skip the deserialise-N-payloads path. `snapshot_daily.payload_json` remains the source of truth for sankey / rebalance / currency-overview, which still need per-holding detail. Alembic migration `20260523_000001_daily_totals.py` creates the table with a UNIQUE (family_id, snapshot_date) constraint and back-fills from the existing `snapshot_daily.payload_json.totals` (using `INSERT OR IGNORE`). `SnapshotService.create_daily_snapshot` now dual-writes via a new `_upsert_daily_total` helper. The current trend endpoint still reads from payload_json because it needs per-asset series; the new table is meant to back any totals-only endpoint added later. Tracks L1 of the performance plan.

### Performance

- `backend/app/jobs/scheduler.py` `BackgroundScheduler` 显式限制 default executor 为 1 worker（原默认 10）。项目实际只有 `daily_fx_fetch_job` 与 `daily_snapshot_job` 两个 job，互不并发；10 个常驻线程每个 stack ~2 MB → 单纯多扛 ~20 MB 常驻内存。改为 `executors={"default": ThreadPoolExecutor(1)}` 后 sidecar 常驻内存基线下降 ~20 MB。来源：性能计划 M8 + Electron P1#4。
- Cap `BackgroundScheduler` in `backend/app/jobs/scheduler.py` to a single-worker default executor (down from APScheduler's default of 10). The project only has two scheduled jobs (`daily_fx_fetch_job` and `daily_snapshot_job`) and they never run concurrently; the 10 idle worker threads each cost ~2 MB of stack — about ~20 MB of resident memory the sidecar process was carrying for no reason. Setting `executors={"default": ThreadPoolExecutor(1)}` drops the baseline. Tracks M8 of the performance plan and Electron P1#4.

### Performance

- 桌面 loading 页接真实 backend stage：原 `desktop/src/startup-page.ts` loading 页跑 1700 ms 周期的 fake 轮播假进度，跟实际 backend ready 进度脱钩，cold-start > 1.7s 时用户会怀疑死锁。本次 (1) loading 页 JS 暴露 `window.setStartupStage(title, body)` 全局函数，首次收到调用即停掉 fake interval、切到真实文案（fake 仍作为 fallback 兜底无推送场景）；(2) `BootstrapWindow` 接口新增 `setStartupStage` 可选方法，`bootstrap-controller` 在「showLoading 之后 + startBackend 期间」「startBackend 完成 + showApp 之前」两个关键点推送真实文案；(3) `main.ts` 实现 `setStartupStage` —— 通过 `window.webContents.executeJavaScript` 调 loading 页里的 `window.setStartupStage`，错误安静吞掉避免阻塞主流程。来源：性能计划 M7 + Electron P1#5。
- The desktop loading page now reflects real backend startup progress instead of a 1700 ms fake carousel. The fake states are now a fallback — `startup-page.ts` exposes a `window.setStartupStage(title, body)` global; the first real call stops the fake interval and switches to the real text. `BootstrapWindow` gains an optional `setStartupStage` and `bootstrap-controller` pushes two real-state updates: one after `showLoading` while waiting for backend readiness ("waiting for local service to be ready, first launch usually takes 2-5 s") and one after the backend reports ready while the SPA loads ("local service ready, finalising the workspace"). `main.ts` implements `setStartupStage` via `window.webContents.executeJavaScript`, swallowing any rejection so the main bootstrap path is never blocked. Tracks M7 of the performance plan and Electron P1#5.

### Performance

- `OverviewPage` 首页趋势图改用纯 SVG `SparklineTrend` 替代 lazy 加载的 ECharts `TrendChart`。原首屏 LCP 必须等 `echarts-core` (436 KB) + `zrender` (173 KB) + `echarts-react` (17 KB) 这条链下载完，~600 KB / ~150 KB gzip 都压在首屏关键路径上；用户冷打开应用第一眼就要等这堆下载完才看到趋势线。新组件 ~120 行纯 SVG，直接 inline 三条折线（净资产 / 总资产 / 总负债）+ 端点圆点 + 渐变填充 + 图例 + 起止日期，达到「迷你趋势」信号传达；用户想看细节去分析看板即可。首屏 LCP 路径节省 ~600 KB / ~150 KB gzip。来源：性能计划 M6 + P2#12。
- Replace ECharts `TrendChart` on `OverviewPage` with a hand-rolled SVG `SparklineTrend`. The first-paint LCP path used to drag in `echarts-core` (436 KB) + `zrender` (173 KB) + `echarts-react` (17 KB) — about 600 KB raw / 150 KB gzip — before the user could see any trend line on the home page. The new component is ~120 lines of pure SVG and draws three lines (net asset / total asset / total liability) plus endpoint dots, gradient area fills, a legend, and the start/end date range — enough to convey the "mini trend" signal; users who want detail can hop to the analytics page (which still uses ECharts). First-paint LCP path now drops the ~600 KB / ~150 KB gzip ECharts payload entirely. Tracks M6 + P2#12 of the performance plan.

### Performance

- `vite.config.ts` 补 vendor chunk 拆分：原 `manualChunks` 只切了 echarts / zrender，react / react-dom / react-router-dom / @tanstack/react-query / lucide-react 全塞进 `index.js`（227 KB）。新增 `react-vendor` 和 `icons-vendor` 两个 chunk，`index.js` 从 227 KB 缩到 37 KB（gzip 13 KB）。业务代码迭代时这些 vendor chunk 不变、用户增量下载只命中变化部分，发版后 304 命中率从 0 提升到主要内容只下载差量。来源：性能计划 M5 + P1#10。
- Add vendor chunk splitting to `vite.config.ts`: `manualChunks` previously only split out echarts / zrender, so react / react-dom / react-router-dom / @tanstack/react-query / lucide-react all rode along in `index.js` (227 KB). Two new chunks — `react-vendor` and `icons-vendor` — shrink `index.js` to ~37 KB (~13 KB gzip). On every release these vendor chunks stay unchanged, so users with cached assets only download the actual business diff instead of the entire bundle. Tracks M5 + P1#10 of the performance plan.

### Performance

- `AnalyticsPage` 5 个 date-range 分析 query 加 `placeholderData: keepPreviousData`：原 date range 一变 query key 整体替换，5 张图同时回退到 Skeleton 闪烁白屏。开启后旧数据先占位过渡，新数据到达再无缝替换。currency-overview 因为 key 不含 date range（始终查 latest），不需要这个。来源：性能计划 M4 + P1#6。
- `AnalyticsPage`'s five date-range driven queries (trend / volatility / correlation / sankey / rebalance) now use `placeholderData: keepPreviousData`. Previously when the user dragged the date axis the query key changed wholesale, all five charts fell back to Skeleton and the screen flashed. With `keepPreviousData` the previous response stays visible until the new one arrives, eliminating the flash. `currencyOverview` is unaffected because its key has no date range. Tracks M4 + P1#6 of the performance plan.

### Performance

- 后端三处小热点合并优化：(1) `services/common.get_default_family` 加 `Session.info` 级缓存——之前几乎每个 service 调用都跑一次 SELECT，每请求多 5-10 次小读；(2) `core/timezone.resolve_timezone_name` 同样加 `Session.info` 缓存（CLAUDE.md 约束 tz read-only，无需主动失效；Session close 自然丢）；(3) `api/v1/analytics.get_sankey` 的 member name 查询从 N 次 `get_scoped_member(每次跑 get_default_family + 单查)` 改为单条 `SELECT ... WHERE id IN (...) AND family_id = ?` 批查。每次分析请求往返 -30%。来源：性能计划 M3 + P1#6 + P1#8。
- Three small backend hot-path consolidations: (1) `services/common.get_default_family` now caches the family id in `Session.info` — previously almost every service call did a fresh SELECT, costing 5-10 extra small reads per request; (2) `core/timezone.resolve_timezone_name` gets the same treatment (the CLAUDE.md constraint that timezone is read-only means no proactive invalidation is needed; the cache vanishes when the session closes); (3) `api/v1/analytics.get_sankey` switches from N per-member `get_scoped_member` calls (each one running `get_default_family` + a single-row SELECT) to a single batched `SELECT ... WHERE id IN (...) AND family_id = ?`. Roughly 30% fewer round-trips per analytics request. Tracks M3 + P1#6 + P1#8 of the performance plan.

### Performance

- `/api/v1/analytics/currency-overview` 改读最新 daily snapshot：原 `analytics.py:127` 调 `SnapshotService.build_current_payload(db)`（全表 SELECT holdings + N+1 categories + JSON 重建），而 sankey / rebalance 早就是读 `get_latest_daily_snapshot` 现成 payload。统一改为读 snapshot——holdings 写路径触发 `_refresh_snapshots` 已经把最新数据落到 snapshot，两条路径数据等价但读 snapshot 省去一次重新构建。currency-overview 接口耗时大幅下降。来源：性能计划 M2 + P1#5。
- Switch `/api/v1/analytics/currency-overview` to the latest daily snapshot path: `analytics.py:127` previously called `SnapshotService.build_current_payload(db)`, which re-queries the full holdings table, hits the N+1 category lookups (Q5 already alleviated this, but the rebuild itself is still wasted work), and JSON-encodes the result. The sankey and rebalance endpoints have long read the same data via `get_latest_daily_snapshot`. Unifying currency-overview to the same path keeps data equivalent (every holdings write triggers `_refresh_snapshots` which updates the snapshot) while skipping the rebuild. Tracks M2 + P1#5 of the performance plan.

### Performance

- `analytics/series_builder.build_daily_series` 加进程级缓存：原实现 trend / volatility / correlation 三个端点各独立调一次，每次都 `json.loads` N 个 daily payloads（最长 3650 天）+ O(N×assets) 内层拼接。新增 `_cache` dict 缓存最近 32 个 `(family_id, window, start_date, end_date)` 组合的结果，版本指纹由 `(MAX(snapshot_date), COUNT(snapshot_daily), MAX(holdings.updated_at))` 三元组组成；任意条 holding 写入触发 `_refresh_snapshots` 时 `holdings.updated_at` 自动 onupdate 一变即失效；新增 `clear_daily_series_cache()` 给测试用。dashboard 同一会话内重复打开命中率近 100%，trend / volatility / correlation 三端点冷加载共享一次反序列化。来源：性能计划 M1 + P1#4。
- Process-level cache for `analytics/series_builder.build_daily_series`: the trend, volatility and correlation endpoints each call it independently and `json.loads` N daily payloads (up to 3650 days) plus an O(N×assets) inner reconcile every time. A `_cache` dict (max 32 entries, LRU on insertion order) keyed on `(family_id, window, start_date, end_date)` now stores the result, tagged with a version fingerprint of `(MAX(snapshot_date), COUNT(snapshot_daily), MAX(holdings.updated_at))`. Any holding mutation flips `holdings.updated_at` (the model has `onupdate=utc_now_naive`) and `_refresh_snapshots` writes the payload, so the fingerprint changes and the cache invalidates correctly even for same-day re-writes. A `clear_daily_series_cache()` helper is exported for tests. Same-session dashboard re-opens are near 100% cache hit, and trend / volatility / correlation share one deserialise pass per cold load. Tracks M1 + P1#4 of the performance plan.

### Performance

- 桌面更新下载进度持久化节流 250ms：原 `update-controller.ts` 下载循环每个 chunk（按 64 KB 或 5 MB 切分，100 MB 包对应 ~20-1600+ 次）都触发一次完整的 `updateState → emitState → persistState`（写 state.json fsync）+ IPC 广播给 renderer，导致更新过程渲染卡顿、SSD 写入异常。改为按 250 ms 节流：进度变更累积到 `pendingProgress` 暂存，距离上次 emit 超过 250 ms 才 flush；while 循环结束后再 flush 一次确保最终值（100% / 最终 downloadedBytes）落到 state.json 与 listeners。状态机其它变化（status / error）仍即时落地。更新期间写盘 -95%+ + UI 流畅。来源：性能计划 Q8 + Electron P0#2。
- Throttle download-progress persistence in `update-controller.ts` to ~250 ms: every chunk in the download loop used to fire a full `updateState → emitState → persistState` (fsync of `state.json`) + IPC broadcast to the renderer, which on a 100 MB package amounts to anywhere from ~20 to 1600+ writes/broadcasts depending on the chunk size negotiated by `fetch`. The loop now accumulates progress into a `pendingProgress` slot and only `updateState`'s it when ≥250 ms have elapsed since the last emit; an explicit `flushProgressNow()` after the loop guarantees the final value (100% / final `downloadedBytes`) reaches both `state.json` and listeners. Non-progress state transitions (`status` / `error`) are still emitted immediately. Eliminates the renderer jank and SSD write churn during downloads. Tracks Q8 of the performance plan and Electron P0#2.

### Performance

- 启动期 daily snapshot 改异步后台执行：原 `bootstrap_runtime.run_application_startup` 在 lifespan 中同步调 `SnapshotService.create_daily_snapshot`，`/health` 在快照写完前不返回 200，Electron 前端 loading 页要等这一步。改为 daemon `Thread` 后台启动（线程名 `boot-snapshot`），自己开 Session，异常吞掉只 warning；`_start_bootstrap_snapshot_async` 返回 Thread 引用便于测试 join。配套测试改用 `threading.enumerate()` + `t.join(timeout=2.0)` 等异步线程跑完再 assert。桌面冷启动 -1 ~ -3s（取决于 holdings 数量）。来源：性能计划 Q7 + Electron P0#1。
- Move boot-time daily snapshot off the request thread: `bootstrap_runtime.run_application_startup` used to call `SnapshotService.create_daily_snapshot` synchronously inside lifespan, so `/health` couldn't return 200 until the snapshot was written and the Electron loading page had to wait. The snapshot now runs in a daemon `Thread` (`boot-snapshot`) with its own session and swallowed exceptions; `_start_bootstrap_snapshot_async` returns the thread reference so tests can join it. The test that verifies "boot snapshot failure doesn't block startup" now enumerates threads and joins on `boot-snapshot` before asserting on side effects to avoid races. Cold-start time on the desktop drops by 1-3 s depending on holding count. Tracks Q7 of the performance plan and Electron P0#1.

### Performance

- `FXService.resolve_rate_for_pair` 不再同步阻塞 ~30s：原实现在汇率缺失时同步调 `refresh_rates()`（httpx.get 5s timeout × 3 retries × 2 providers = 最长 ~30s），首次录入新币种或 FX provider 抖动时单次 holding 写请求挂 30s，前端只能 spinner 死等。改为「exact → 历史 fallback（is_estimated=True）→ 仍缺则同步 refresh 一次」三段：常见路径下命中 fallback 即立即返回最近一次已知汇率，同时 fire-and-forget 一个 daemon 线程后台 `refresh_rates` 把当天最新值写入 DB（下次同样查询命中 exact）；只在「连历史 fallback 都没有」的真正冷启动场景才保留同步 refresh。录入新币种 P99 延迟从 30s 降到 ~100ms。来源：性能计划 Q6 + P0#2。
- `FXService.resolve_rate_for_pair` no longer blocks for up to ~30 s on the request path: the previous implementation called `refresh_rates()` synchronously when no rate was found, which goes through `httpx.get` with a 5 s timeout × 3 retries × 2 providers, so the first time a user entered a new-currency holding (or the FX provider hiccuped) the write request hung for ~30 s and the UI just spun. The lookup is now three-step: exact match → historical fallback (with `is_estimated=True`) → if both miss, only then attempt a synchronous refresh as a true cold-start fallback. When the historical fallback path fires we also kick off a daemon-thread `refresh_rates` in the background (with its own `SessionLocal()`, broad except + warning log) so the next identical query likely hits the exact row. New-currency holding P99 latency drops from ~30 s to ~100 ms. Tracks Q6 + P0#2 of the performance plan.

### Performance

- `_build_snapshot_payload` 修复 N+1：原实现对每条 holding 跑 3 次 `session.get(Category, cid)`（一级/二级/三级名），40 条 holding = 120 次单查 + 同一个 category id 在不同 holding 间重复查；改为先收集所有用到的 category id，一次 `SELECT ... WHERE id IN (...)` 预取，再用 dict 内存查表。被 trend / sankey / rebalance / currency-overview 与每次 holding write 路径调用，编辑 + 仪表盘加载的 DB 往返数 -90%+。来源：性能计划 Q5 + P0#3。
- Fix the N+1 in `_build_snapshot_payload`: the previous implementation called `session.get(Category, cid)` three times per holding (l1 / l2 / l3) — 40 holdings = 120 single-row lookups, and the same category id was re-fetched across different holdings. Replace with a one-shot `SELECT ... WHERE id IN (...)` over every category id the snapshot references, building a `dict[int, str]` for in-memory name lookup. Hit by trend / sankey / rebalance / currency-overview as well as every holding-write path, so dashboard load and per-edit DB round-trips drop ~90%. Tracks Q5 + P0#3 of the performance plan.

### Performance

- 合并 settings 缓存 key：`OverviewPage` / `AnalyticsPage` / `EntryPage` 三处 `queryKeys.settings.scope('overview' | 'analytics' | 'entry')` 统一改用 `queryKeys.settings.all()`。同一份后端数据原本被切成 3 个独立缓存，跨页切换重复 fetch；合并后共用一份。`trend.scope('overview')` / `rebalance.scope('overview')` 保留 scope，因为 overview 用 `fetchTrend(90)` / `fetchRebalance()`、analytics 用带 date range 的版本，fetch 行为不同需分缓存。来源：性能计划 Q4 + P1#7。
- Unify the `settings` cache key across pages: `OverviewPage`, `AnalyticsPage` and `EntryPage` all switch from `queryKeys.settings.scope(...)` to `queryKeys.settings.all()`. The same backend response was previously stored under three independent keys, causing the same `/api/v1/settings` call to fire on every page switch. `trend.scope('overview')` and `rebalance.scope('overview')` keep their scopes because OverviewPage calls them with hard-coded `fetchTrend(90)` / `fetchRebalance()` while AnalyticsPage uses date-range variants — the underlying responses differ and must remain in separate caches. Tracks Q4 + P1#7 of the performance plan.

### Performance

- `EntryPage` 与 `EntryHoldingsTable` 渲染优化：(1) 模块级常量 `EMPTY_HOLDINGS` / `EMPTY_MEMBERS` 替代 `holdingsQuery.data ?? []` / `membersQuery.data ?? []`——之前每次 render 产生新空数组引用会击穿下游 `memberSummaries` / `filteredHoldings` / `selectedHoldings` 等所有 `useMemo` 依赖；(2) `EntryHoldingsTable` 里 `buildGroups`（含每组 `[...rows].sort()`）改为 `useMemo` 包裹；(3) 抽 `GroupBlock` 用 `React.memo`，父表 re-render 时只有 props 真正变化的 group 才重渲染；(4) `EntryPage` 的 `toggleHoldingSelection` / `toggleSelectAllVisible` / `openEditDialog` / `handleDeleteHolding` / `handleOpenNormalize` 用 `useCallback` 锁住引用，配合 `GroupBlock` 的 memo 生效；(5) keyword 输入用 `useDeferredValue` 让 input 立即响应、过滤计算延后到下一帧。修复"keyword 每一键都全树重渲染"与"勾选 1 行触发 38 行 + 全 GroupBlock reconcile"。来源：性能计划 Q3 + P0#4 + P0#5 + P1#8 + P2#11 + P2#14。
- Render perf overhaul of `EntryPage` and `EntryHoldingsTable`: (1) module-level `EMPTY_HOLDINGS` and `EMPTY_MEMBERS` constants replace `?? []` so downstream `useMemo` chains keep a stable reference instead of being invalidated on every render; (2) `buildGroups` (which sorts each group's rows) is wrapped in `useMemo`; (3) `GroupBlock` is split out and wrapped in `React.memo` so a re-render of the table only re-renders the groups whose props actually changed; (4) `toggleHoldingSelection`, `toggleSelectAllVisible`, `openEditDialog`, `handleDeleteHolding` and `handleOpenNormalize` on `EntryPage` are now `useCallback`-stable so the memoised `GroupBlock` actually benefits; (5) `keyword` is wrapped in `useDeferredValue` so the input itself responds immediately while filtering is deferred to the next frame. Fixes "every keystroke re-renders the full tree" and "one checkbox toggles 38 rows + every GroupBlock reconciles". Tracks Q3 + P0#4 + P0#5 + P1#8 + P2#11 + P2#14 of the performance plan.

### Performance

- 单条 holding 编辑后的 React Query invalidate 范围从 8 个 key 缩到 2 个核心 key（`holdings.all()` + `analyticsDateBounds.all()`），分析端点（trend / sankey / correlation / volatility / rebalance / currency-overview）改为统一加 `staleTime: 30s`，让用户切回分析页 ≥30s 后自然 stale 重 fetch；30s 内连续切换命中缓存不重 fetch。`invalidateHoldingRelatedQueries` 行为收紧；新增 `invalidateAllHoldingDependentQueries` 给真正需要全失效的"大批量、整表换骨"场景（CSV import、批量删除）。EntryPage 单条 mutation 走轻量失效，bulkDelete 走全失效；ImportPage commit 走全失效。修复"编辑一条 holding 触发后端 6+ 重端点并发雪崩"。来源：性能计划 Q2。
- Shrink the React Query invalidate set after a single holding mutation from 8 keys down to 2 core keys (`holdings.all()` + `analyticsDateBounds.all()`); analytics endpoints (trend / sankey / correlation / volatility / rebalance / currency-overview) now share `staleTime: 30s` so they re-fetch naturally on next analytics-page mount ≥30 s after a mutation and hit the cache within that window. `invalidateHoldingRelatedQueries` is now the lightweight path; a new `invalidateAllHoldingDependentQueries` covers the genuinely-wholesale cases (CSV import, bulk delete, member-scoped delete). On EntryPage, single create / update / delete / normalize use the lightweight invalidate, bulkDelete uses the full one; ImportPage commit uses the full one. Eliminates the "edit one holding → 6+ backend endpoints fire in parallel" stampede. Tracks Q2 of the performance plan.

- 前端图表性能修复：`ECharts.tsx` 去掉 `notMerge: true`（之前每次 option 引用变化都强制重建实例），改走 echarts 默认 diff `setOption`；`ResizeObserver` 加 `requestAnimationFrame` 合批避免多图同屏时多次串联 resize 抖动；6 个 chart 组件（`TrendChart` / `SankeyChart` / `CorrelationHeatmap` / `VolatilityChart` / `CurrencyBreakdownChart` / `CurrencyExposureChart`）中漏 `useMemo` 包 `buildXxxOption` 的 4 个补齐。修复后切换 analytics 日期范围 / 滚动 / 勾选 / 输入不再触发图表抖动。来源：性能计划 Q1 + P1#9。
- Frontend chart performance fix: drop `notMerge: true` from `ECharts.tsx` (which forced a fresh ECharts instance whenever the `option` reference changed) so echarts can diff via `setOption`; add `requestAnimationFrame` batching to the ResizeObserver to avoid serialised resize jitter when several charts share the viewport; add the missing `useMemo` wrapper around `buildXxxOption` in the four chart components that didn't have it (`TrendChart`, `CorrelationHeatmap`, `VolatilityChart`, `CurrencyBreakdownChart`, `CurrencyExposureChart`; `SankeyChart` was already memoised). Result: switching analytics date ranges, scrolling, toggling checkboxes and typing no longer cause chart redraw jitter. Tracks Q1 + P1#9 of the performance plan.

## [0.2.0] - 2026-05-22

### Fixed

- `CategoryTreePicker` 的下拉面板不再被 dialog / viewport 边界裁剪。原实现把面板做成 `absolute` 定位（先 `top-full` 向下展开、后改为按 viewport 余量自动 `top` / `bottom` 切换向上向下），但 dialog 在屏幕中下方时无论向哪展开都会撞上 viewport 边界，且向上展开还会让面板"飘"到 trigger 上方、与 trigger 视觉脱钩。本次改成两件事：(1) 面板去 `absolute`，作为 in-flow `<div>` inline 占用真实空间——把下方字段（币种 / 金额 / 期望占比）自然推下去，面板永远在 trigger 正下方，关联感最强；(2) `Dialog` 整体改成 `flex max-h-[85vh] flex-col` + 中段 body `flex-1 overflow-y-auto` + footer 固定底部（之前是 `p-5` 一锅渲染，长内容会顶破 viewport），dialog 自身在内容超出时可滚动，footer「取消 / 创建条目」始终可见。`CategoryTreePicker` 同时新增 `onOpenChange` 回调；`EntryHoldingFormDialog` 在「分类」字段最外层挂 ref，open=true 时 `requestAnimationFrame` 后调用 `scrollIntoView({ behavior: 'smooth', block: 'start' })`，把「分类」label 平滑滚到 dialog body 顶部紧贴「保存后将自动触发事件快照记录」一行，让 trigger + tab + 面包屑 + 搜索 + 一级列表 一次性最大化展示。
- The `CategoryTreePicker` popover no longer gets clipped by the dialog or the viewport. Previously the panel was an `absolute`-positioned dropdown (first `top-full` only, then an automatic top/bottom flip based on available viewport space), but with the dialog sitting in the middle-lower part of the screen the panel hit a viewport edge whichever way it expanded, and flipping upward also detached the panel visually from its trigger. Two changes land together: (1) the panel drops `absolute` positioning and becomes an in-flow `<div>` that occupies real space — the fields below it (currency, amount, target ratio) get pushed down naturally, the panel always sits directly under the trigger, and visual coupling is the strongest possible; (2) `Dialog` is restructured to `flex max-h-[85vh] flex-col` with a `flex-1 overflow-y-auto` body and a sticky footer (previously the whole dialog was a single `p-5` block that could blow past the viewport on tall content), so the dialog scrolls internally when content exceeds the cap and the "Cancel / Create" footer stays visible. `CategoryTreePicker` also gains an `onOpenChange` callback; `EntryHoldingFormDialog` ties a ref onto the outer wrapper of the category field and, on `open=true`, calls `scrollIntoView({ behavior: 'smooth', block: 'start' })` inside a `requestAnimationFrame` so the "分类" label glides up against the dialog header text, maximising how much of trigger + tab + breadcrumb + search + L1 list fits in the viewport at once.

### Changed

- 资产负债录入对话框（`EntryHoldingFormDialog`）的「类型 + 三级分类路径」两个字段重构为一个新的 `CategoryTreePicker` 控件。原实现把方案 D 落地后的全部 122 个 "L1 / L2 / L3" 路径平铺塞进一个 `SearchableSelect`，截图反馈显得非常拥挤、难选——所有条目都以少量前缀（如「现金存款类 /」「权益与另类 /」）开头，视觉噪音大；并且「类型（资产/负债）」其实被所选分类根唯一决定，单独留个 Select 既冗余又要在前端做切类型清空分类的联动。新控件 dialog 里只占一行，点开 popover 后含：顶部「资产 (10) / 负债 (6)」tab、面包屑「全部 › L1 › L2 ›」(每段可点回退)、搜索框（输入即跳出面包屑模式，匹配 L1/L2/L3 任一段命中，按完整路径列出）、主列表（每次只面对 ≤10 项）。选 L2 时若该 L2 只有 1 个 L3 会自动穿透到 L3，少一击；切 tab 时如果原 value 类型不同会显示一行提示「切换类型后，选定一项才会替换原来的分类」。详见设计文档 `docs/plans/2026-05-22-category-tree-picker-design.md`。
- Replace the dialog's "type + three-level category path" pair on the entry form (`EntryHoldingFormDialog`) with a new `CategoryTreePicker` control. The previous implementation flattened all 122 "L1 / L2 / L3" paths produced by Scheme D into a single `SearchableSelect`, which screenshots showed as visually crowded and slow to scan — every row repeats one of a few prefixes ("现金存款类 /", "权益与另类 /", …) and creates noise; the standalone "type (asset/liability)" field is also redundant because the type is uniquely determined by the chosen category root and forced extra coupling ("change type → clear category"). The new control occupies one row in the dialog; opening the popover reveals an "Asset (10) / Liability (6)" tab strip at the top, a clickable breadcrumb (`全部 › L1 › L2 ›`, each segment can re-pick), a search box (typing leaves breadcrumb mode and lists every L1/L2/L3 match as a full path), and a main list that always shows ≤10 items. Picking an L2 with exactly one L3 child auto-penetrates and finalizes the value in one extra click less; switching the tab while a value of a different type already exists surfaces an inline notice ("切换类型后，选定一项才会替换原来的分类"). Detailed design lives in `docs/plans/2026-05-22-category-tree-picker-design.md`.

### Fixed

- 修复弹窗（`Dialog` 组件）遮罩没覆盖整屏的视觉 bug：原 `Dialog` 用 `fixed inset-0 z-50` 渲染在组件树内，但 `AppShell` 主内容区内层 `<div className="... animate-fade-in">` 的 `fade-in` keyframe 含 `transform: translateY(...)`，浏览器借此创建 stacking context；Dialog 的 `fixed inset-0` 因此相对那个 stacking context 而非 viewport 定位，遮罩只盖到 `max-w-[1500px] + py-8` 的范围，桌面侧边栏与主内容顶部的 padding 区漏出灰白底。改用 `react-dom` 的 `createPortal` 把整个 dialog 渲染到 `document.body`，彻底脱离主内容区的 stacking context；加 SSR 守卫（`typeof document === 'undefined'` 时 `return null`）。其余结构/className/行为不变，全部 6 处 `<Dialog>` 调用（`EntryHoldingFormDialog` / `EntryBulkDeleteDialogs` ×2 / `EntryNormalizeDialog` / Settings 等）自动获得整屏覆盖的遮罩，无 API 变化。
- Fix the dialog overlay clipping that left the desktop sidebar and the main content's top padding strip unmasked when any `<Dialog>` opened. The `fade-in` keyframe applied to `<main>`'s inner wrapper in `AppShell` sets `transform: translateY(...)`, which spins up a new stacking context; the previous `<Dialog>` rendered inside that subtree with `fixed inset-0 z-50`, so its backdrop anchored to that stacking context instead of the viewport and only covered the `max-w-[1500px] + py-8` box. The dialog now renders through `react-dom`'s `createPortal` to `document.body`, escaping the stacking context entirely. An SSR guard (`return null` when `document` is undefined) is added. Structure, classNames, and behavior are unchanged; all six `<Dialog>` call sites (`EntryHoldingFormDialog`, `EntryBulkDeleteDialogs` ×2, `EntryNormalizeDialog`, Settings, etc.) automatically pick up the full-viewport backdrop with no API change.

### Changed

- 统一全系统下拉框（`Select` 组件）的右侧下拉箭头位置与样式：原 `frontend/src/components/ui/select.tsx` 是裸 `<select>`，箭头由浏览器默认渲染——Chrome/Safari 各自把箭头紧贴控件右边缘，且尺寸/颜色风格与本项目设计系统（lucide 图标 + `text-muted-foreground`）不一致。本次给 `<select>` 加 `appearance-none` 隐藏原生箭头，外层包 `<div class="relative">`，在里面用 `lucide-react` 的 `ChevronDown`（`h-4 w-4 text-muted-foreground`）做绝对定位（`right-3 top-1/2 -translate-y-1/2`），并给 `<select>` 加 `pr-9` 留出箭头空间；位置与 `searchable-select` 的 `ChevronDown` 视觉对齐。同时新增 `wrapperClassName` prop 用于布局类（宽度/外边距），与控件视觉类（`h-`/`border`/`bg`/`shadow`/`rounded`）拆开——`AnalyticsPage.tsx` 中「筛选币种」下拉框的 `sm:ml-auto sm:w-[220px]` 已从 `className` 拆到 `wrapperClassName`，其它 6 处调用（`EntryHoldingFormDialog` / `EntryBulkDeleteDialogs` / `EntryFiltersBar` / `SettingsPage`）未传 `className`，行为不变、自动获得统一箭头。
- Unify the right-side dropdown caret of every `Select` across the app. `frontend/src/components/ui/select.tsx` previously rendered a bare `<select>` whose caret was drawn by the browser — Chrome and Safari each glue it to the very right edge with sizes/colors that don't match the project's design system (lucide icons + `text-muted-foreground`). The element now sets `appearance-none` to hide the native caret, wraps the control in a `<div class="relative">`, and absolutely positions a `lucide-react` `ChevronDown` (`h-4 w-4 text-muted-foreground`, `right-3 top-1/2 -translate-y-1/2`); the `<select>` also gains `pr-9` to reserve room for the caret. The caret position matches the `searchable-select` chevron. A new `wrapperClassName` prop lets callers pass layout classes (width / margin) separately from control-visual classes (`h-` / `border` / `bg` / `shadow` / `rounded`). `AnalyticsPage`'s "filter currency" dropdown has `sm:ml-auto sm:w-[220px]` moved from `className` to `wrapperClassName`; the other six call sites (`EntryHoldingFormDialog`, `EntryBulkDeleteDialogs`, `EntryFiltersBar`, `SettingsPage`) pass no `className` and pick up the unified caret automatically with no behavioral change.

- 家庭资产负债分类体系整体替换为方案 D（10 资产 + 6 负债，三层扁平结构）。资产一级从原 7 大类（现金与存款 / 稳健投资 / 权益投资 / 保障与储备 / 不动产 / 实物资产 / 经营与往来）重组为 10 大类：现金存款类 / 固定收益类 / 权益与另类 / 数字资产 / 退休与长期账户 / 保险账户 / 不动产 / 车辆 / 其他实物 / 经营资产；负债一级从原 6 大类（房屋相关负债 / 消费负债 / 车辆及耐用品负债 / 经营负债 / 投资杠杆负债 / 往来及其他负债）重组为 6 大类：住房负债 / 经营负债 / 消费负债 / 车辆与耐用品负债 / 投资杠杆负债 / 亲友借款。设计哲学：扁平、无金融/非金融顶层壳；新增「数字资产」「退休与长期账户」「保险账户」三大类独立成顶级（原来分别埋在「权益投资」「保障与储备」内或完全缺失）；删除会计余孽「应收资产」（原资产侧）与「其他应付款」（原负债侧）；黄金账户型走「权益与另类 / 另类投资 / 贵金属账户」、金条实物走「其他实物 / 贵金属与珠宝 / 黄金实物」。`backend/app/services/bootstrap.py` 中 `ASSET_CATEGORY_TREE` / `LIABILITY_CATEGORY_TREE` 整树替换；测试 fixture 与断言（`backend/tests/test_bootstrap_categories.py` / `test_categories_api.py` / `test_import_service.py` / `test_analytics.py` / `test_holdings_api.py`、`frontend/tests/entryPage.test.ts` / `entryPageController.test.ts`）同步替换为方案 D 路径；`scripts/dev_seed_mock.py` 的 `HOLDING_BLUEPRINT` 改写为覆盖全部 10 资产 + 6 负债一级的 38 条 mock holdings。开发期升级路径：删 `backend/data/app.db` 后首次启动让 `bootstrap` 重新写入方案 D 树（无生产数据，未引入旧→新的迁移逻辑）。
- Replace the household asset/liability taxonomy with Scheme D (10 asset roots + 6 liability roots, fully flat three-level structure). The asset side regroups from the previous 7 roots (cash & deposits / stable investments / equity investments / insurance & reserves / real estate / physical assets / business & receivables) into 10 roots: cash deposits / fixed income / equity & alternatives / digital assets / retirement & long-term accounts / insurance accounts / real estate / vehicles / other physical / business assets. The liability side regroups from 6 roots (housing-related / consumer / vehicle & durables / business / investment leverage / other payables) into 6 roots: housing / business / consumer / vehicle & durables / investment leverage / personal loans from friends and family. Design intent: flat hierarchy with no financial/non-financial top-level wrapper; "digital assets", "retirement & long-term accounts" and "insurance accounts" are promoted to first-class roots (previously buried inside other roots or absent); the accounting-flavoured "receivables" (asset side) and "other payables" (liability side) are removed; account-type gold lives under "equity & alternatives / alternatives / precious-metal accounts" while physical bullion lives under "other physical / precious metals & jewelry / physical gold". `ASSET_CATEGORY_TREE` and `LIABILITY_CATEGORY_TREE` in `backend/app/services/bootstrap.py` are swapped wholesale; fixtures and assertions in `backend/tests/test_bootstrap_categories.py`, `test_categories_api.py`, `test_import_service.py`, `test_analytics.py`, `test_holdings_api.py`, `frontend/tests/entryPage.test.ts`, `entryPageController.test.ts` are migrated to Scheme D paths; `scripts/dev_seed_mock.py`'s `HOLDING_BLUEPRINT` is rewritten as 38 mock holdings covering all 10 asset roots + 6 liability roots. Dev upgrade path: drop `backend/data/app.db` and let `bootstrap` reseed the Scheme D tree on next startup (no production data exists, so no legacy-to-new migration logic was introduced).

- 进一步收紧分析看板「资产波动率」与「相关性矩阵」两张图表卡片内 ECharts grid 的内边距，让绘图区更靠近卡片边框、减少四周肉眼可见的留白：波动率柱图 `VOLATILITY_CHART_GRID` 从 `{ left: 80, right: 24, top: 16, bottom: 60 }` 收到 `{ left: 64, right: 16, top: 8, bottom: 44 }`，`VOLATILITY_Y_AXIS_NAME_GAP` 从 56 同步收到 44（yAxis name `年化波动率(%)` 仍能完整显示，旋转后的 X 轴 label 也未被截断）；相关性矩阵 `buildCorrelationHeatmapOption` 内部 grid 从 `{ left: 112, right: 24, top: 20, bottom: 104 }` 收到 `{ left: 88, right: 16, top: 8, bottom: 92 }`（bottom 因为底部还要给 visualMap 留出 ~70-80 px 空间，所以仅从 104 → 92），同时 `CORRELATION_HEATMAP_Y_AXIS_LABEL.width` 从 112 → 88。每个图表的实际绘图区在两个方向上各释放出 ~20-30 px。`chartOptions.test.ts` 的 grid / heatmap label width / nameGap 断言用例同步更新。
- Tighten the ECharts grid paddings inside the "Asset Volatility" and "Correlation Matrix" cards on the analytics dashboard so the plotting area sits closer to the card edges and the visible whitespace shrinks. `VOLATILITY_CHART_GRID` moves from `{ left: 80, right: 24, top: 16, bottom: 60 }` to `{ left: 64, right: 16, top: 8, bottom: 44 }`, with `VOLATILITY_Y_AXIS_NAME_GAP` also dropping from 56 to 44 (the `年化波动率(%)` yAxis name and the rotated X-axis labels both still render in full). The correlation heatmap's grid moves from `{ left: 112, right: 24, top: 20, bottom: 104 }` to `{ left: 88, right: 16, top: 8, bottom: 92 }` — the bottom only goes from 104 to 92 because the visualMap component still reserves ~70-80 px below the grid — and `CORRELATION_HEATMAP_Y_AXIS_LABEL.width` shrinks from 112 to 88. Each chart's actual drawing area gains roughly 20-30 px in both directions. The corresponding `chartOptions.test.ts` assertions on grid / heatmap label width / nameGap are updated accordingly.
- 分析看板「风险与配置」tab 三个卡片改为各自独占一行，并给相关性矩阵加方阵守卫：上一次重排把 `资产波动率` 与 `相关性矩阵` 放在同一 `xl:grid-cols-2` 行，但 `getCorrelationHeatmapHeight` 会按资产数把热力图自适应到 420-820 px，22 资产场景下热力图 ~684 px、左侧波动率柱图（~320-420 px）又被 `align: stretch` 强制拉成同样高度，下方再次出现灰白留白。本次直接把 grid 拆开，三张卡片均独占整行——波动率、相关性矩阵、再平衡提醒互不影响，各自由内容决定高度。同时给 `CorrelationHeatmap` 内层加 `max-width = height + 160` 与 `mx-auto` 居中：N×N 方阵的单元格在两个方向都接近正方形（22 资产时 cell ≈ 28×22 ≈ 1.3:1，5 资产时 ≈ 82×32 ≈ 2.6:1），不再因卡片全宽而被横向拉成长道；卡片边框仍全宽对齐其他两张，仅图表内容居中、左右留白由父容器自然吸收。
- Stack the three cards on the "Risk & Allocation" analytics tab so each owns a full row, plus add a square-aspect guard to the correlation matrix: the previous rearrangement still paired `资产波动率` with `相关性矩阵` inside an `xl:grid-cols-2` row, but `getCorrelationHeatmapHeight` scales the heatmap to 420-820 px by asset count — at 22 holdings the heatmap reaches ~684 px and `align: stretch` once again drags the bar chart (naturally ~320-420 px) to match, recreating the same grey void below the bars. The grid is now removed entirely — each of the three cards (volatility, correlation matrix, rebalance) sits on its own row and grows to whatever height its own content needs, with no neighbor to pull or be pulled. To keep the heatmap readable when its card spans the full ~1170 px width, `CorrelationHeatmap` also wraps the chart in a `max-width = height + 160` + `mx-auto` container so the N×N cells stay close to square in both directions (~1.3:1 at 22 assets, ~2.6:1 at 5 assets — versus 2:1 / 6:1 if the chart filled the full card width). Card borders still align flush across all three rows; only the chart contents within the matrix card center themselves and let the parent absorb the horizontal slack.
- 分析看板「风险与配置」tab 三个卡片的布局重排，解决长列表卡片把固定高度图表卡片拖长的问题：原来 `资产波动率` 与 `再平衡提醒` 同处 `xl:grid-cols-2` 一行，再平衡表格行数随资产规模线性增长（每行 ~60 px，20+ 项即可超过 1200 px），CSS Grid 的 `align: stretch` 把左侧波动率图也强制拉到同样高度，导致柱图右下出现大段灰白留白；相关性矩阵反倒独占下排。本次把 `相关性矩阵` 上提到与 `资产波动率` 同处一行（两者高度都有上限：柱图 ~320-420 px、热力图 ~420-820 px，互相对齐自然），把 `再平衡提醒` 下放到独占下排全宽位置——表格从 ~570 px 半宽扩到 ~1170 px 全宽，5 列（资产/目标占比/当前占比/偏离/状态）有充足横向空间，资产名不再换行；同时上排两个图表的高度由各自内容决定，告别"被表格行数牵着走"的视觉浪费。
- Rearrange the three cards on the "Risk & Allocation" analytics tab to stop the unbounded-row table from stretching the bounded-height chart next to it. Previously `资产波动率` and `再平衡提醒` shared the same `xl:grid-cols-2` row; the rebalance table grows linearly with the asset count (~60 px per row, easily 1200+ px past 20 holdings) and CSS Grid's default `align: stretch` dragged the left bar chart to match, leaving a wide grey void below the bars. The correlation matrix occupied the next row alone. The new layout puts `相关性矩阵` next to `资产波动率` on the upper row (both bounded — bar chart ~320-420 px, heatmap ~420-820 px — they align naturally) and moves `再平衡提醒` to a full-width row underneath. The rebalance table now spans ~1170 px instead of ~570 px, giving its five columns (asset / target / current / deviation / status) room to breathe so long asset names no longer wrap, while the two upper charts size themselves to their own content rather than being whipped around by the table's row count.
- 收紧分析看板各图表的内边距，消除"卡片左侧 / 底部 / 桑基图两侧"的大块留白。原配置把 ECharts `grid.left/right/bottom/top` 与 `containLabel: true` 一起使用，造成"axis label 自适应预留"和"grid 显式预留"双重 padding 叠加，肉眼上像是一段空白。现在折线图与币种柱图的 grid 改为 `left:8 / right:16 / top:36 / bottom:8`，波动率柱图收到 `left:80 / right:24 / top:16 / bottom:60` 同时 `nameGap` 从 72 收到 56（仍能完整显示 yAxis 名「年化波动率(%)」与旋转标签），桑基图 `series.left/right` 从 `9%` 收到 `4%`。覆盖 `chartOptions.test.ts` 的 grid/frame 断言用例。
- Tighten the chart paddings on the analytics dashboard to remove the visibly empty bands on the left, bottom, and the two sides of the sankey diagram. The previous values overlapped ECharts's `grid.left/right/bottom/top` with `containLabel: true`, producing a double padding (axis label auto-reserve plus the explicit grid reserve). The trend and currency-exposure grids are now `left:8 / right:16 / top:36 / bottom:8`; the volatility grid moves to `left:80 / right:24 / top:16 / bottom:60` with `nameGap` shrunk from 72 to 56 (still enough room for the yAxis name "年化波动率(%)" and the rotated tick labels); the sankey `series.left/right` shrinks from `9%` to `4%`. The `chartOptions.test.ts` grid/frame assertions are updated accordingly.

### Added

- 资产负债录入页新增"按成员的目标占比配平"工作流：顶部用每位成员一张迷你卡片展示该成员资产 `target_ratio` 合计、状态徽章（已达标/未达标/已超出）、距离 100% 的差值与进度条；点击卡片可聚焦并把表格筛选到该成员；表格本身改为按成员分组渲染，每组组首显示合计/状态/折叠按钮，组内 `target_ratio` 列在超配时按贡献度染色。新增"一键归一化" Dialog：以现有比例为权重等比例缩放至合计 100%（全 0 时退化为 1/N 平均），逐条预览 `当前% → 建议%` 与变化量，确认后通过新接口 `POST /api/v1/holdings/bulk-update-target-ratio` 原子批量更新并刷新快照。配套 `entryPageLogic` 新增 `buildMemberAllocationSummaries` / `summarizeMemberAllocations` / `buildNormalizationPlan` 纯函数，单测扩到 8 例。
- Add a per-member target-ratio rebalancing workflow on the entry page: the overview replaces the family-wide single card with one mini card per member showing that member's asset `target_ratio` sum, status badge (balanced/under/over), distance from 100% and a progress bar. Clicking a card focuses the page and filters the table to that member. The holdings table now groups by member: each group header shows the running total, status badge, normalize action and collapse toggle, and the `target_ratio` column gets contribution-tinted in over-allocated groups. A new "one-click normalize" dialog scales every asset proportionally so the member's total becomes exactly 100% (degrading to 1/N when all current ratios are 0), previews `current% → proposed%` per row, and on confirm calls the new atomic backend endpoint `POST /api/v1/holdings/bulk-update-target-ratio` which validates 0–100 range, rejects non-asset rows, and triggers a snapshot refresh. Logic extracted into pure helpers in `entryPageLogic` (`buildMemberAllocationSummaries` / `summarizeMemberAllocations` / `buildNormalizationPlan`) covered by four new unit tests.
- 新增项目级 Claude Code subagent：`security-reviewer`（安全审查专员，覆盖鉴权/CORS/上传解析/Electron webPreferences/桌面更新链路等敏感面）与 `migration-guard`（迁移与数据生命周期守门人，覆盖 alembic 链路、模型/迁移一致性、导入导出回滚、桌面 DB 路径漂移）。位于 `.claude/agents/`。
- Add project-scoped Claude Code subagents `security-reviewer` and `migration-guard` under `.claude/agents/` to guard security-sensitive surfaces and database migration / data-lifecycle changes.
- 新增 `backend/requirements.lock`：完整 transitive 依赖锁定文件，与 `requirements.txt` 配套，保证可复现构建。
- Add `backend/requirements.lock` capturing the full transitive dependency lock alongside the human-edited `requirements.txt` for reproducible builds.
- 新增 `.github/workflows/ci.yml`：在 push/PR 上跑 backend pytest、frontend typecheck+build+`node --test`、desktop typecheck+`node --test` 三个 job，作为最低门禁。
- Add `.github/workflows/ci.yml` to run backend pytest, frontend typecheck/build/`node --test`, and desktop typecheck/`node --test` as the minimum gate on every push and pull request.

### Changed

- 资产负债录入页「成员目标占比配平」概览改为按需折叠的紧凑信号面板：全部成员达标的稳态下整块 0 高度（标题、说明、状态徽章、4 张迷你卡片均不渲染），出现 未达标 / 已超出 时才整块自动展开作为提醒；展开后单卡瘦身——去掉装饰性的大号 `100.0%` 主数字与 `已达 100.0%` 副标，改为状态徽章直接承载偏差量（达标显示 `已达标`，未达标 `-3.5%`，超出 `+5.2%`），按钮缩小为 h-6 inline 尺寸，进度条变薄为 h-1，单卡高度从 ~120 px 降到 ~62 px；网格响应式列数从固定 `sm:grid-cols-2 xl:grid-cols-3` 改成 `grid-cols-2 / md:3 / lg:4 / xl:5`，宽屏下一排可塞下更多成员。`entryPageLogic` 新增两个纯函数 `hasMemberAllocationImbalance(overview)` 与 `formatAllocationDeviation(delta)`，组件直接消费它们，并新增 2 例 `entryPage.test.ts` 单测覆盖（达标稳态返回 false / 偏差正负号格式化）。修复"4 张达标卡片占据约半屏高度，挤压表格可视行数"的视觉浪费。
- Restyle the per-member target-ratio overview on the entry page into a need-based, compact signal panel: when every member is balanced the whole section now collapses to zero height (title, description, status badges and the four mini cards are all suppressed), and it auto-expands only when at least one member is `underAllocated` / `overAllocated`. The expanded card is also slimmed down — the decorative oversized `100.0%` number and the `已达 100.0%` subtitle are removed, the status badge instead carries the deviation (`已达标`, `-3.5%`, `+5.2%`), the action button shrinks to an `h-6` inline size, the progress bar thins to `h-1`, dropping each card from ~120 px to ~62 px tall. The responsive grid widens from a fixed `sm:grid-cols-2 xl:grid-cols-3` to `grid-cols-2 / md:3 / lg:4 / xl:5`, fitting more members per row on wide screens. `entryPageLogic` exposes two new pure helpers — `hasMemberAllocationImbalance(overview)` and `formatAllocationDeviation(delta)` — consumed directly by the component and covered by two new `entryPage.test.ts` cases (balanced-steady-state returns false / signed deviation formatting). Resolves the "four balanced-status cards eating roughly half a screen and squeezing the visible holdings rows" wasted-space issue.
- 桌面自动更新链路改为「后台静默下载 + 用户单次确认升级」体验：检测到 GitHub Releases 新版本（`api.github.com/repos/NotWizard/HouseholdBalanceSheet/releases`，修正自此前错配的 `HomeAssetManagement`）后，`update-controller.ts` 在 `checkForUpdates` 内自动 fire-and-forget 调用 `downloadUpdate`，用户在 `available`/`downloading` 阶段完全无感；左下角入口仅在 `downloaded`/`preparing`/`installing`/`error` 状态出现（`shouldShowDesktopUpdateEntry` 收紧）；`DesktopUpdateNotice` 移除原有「是否下载」对话框，并去掉 `useEffect(status==='downloaded' ⇒ 自动弹窗)` 自动弹出逻辑，改为用户主动点击通知后才弹出「确认升级到 v X.Y.Z」对话框、点确认即触发应用退出 + 重新打开新版本。`buildDetachedInstallScript` 在 `ditto` 与 `osascript` 提权 fallback 之后都新增 `xattr -dr com.apple.quarantine`，递归剥离新 `.app` 上的 macOS 隔离标记，使没签名的发布包升级后不会触发 Gatekeeper "无法验证开发者…" 拦截、用户无需任何二次授权；本地 SQLite 与 userData 目录跟 `bundleId` 绑定（`~/Library/Application Support/com.householdbalancesheet.desktop/data/app.db`），`.app` 替换不影响数据，alembic 启动迁移负责 schema 兼容衔接。新增 2 个 desktop 测试覆盖「检测到候选包后自动触发后台下载」与「安装脚本含 quarantine 剥离」，并刷新前端 `desktopUpdateNotice.test.ts` 以匹配新的入口可见性矩阵与点击动作。
- Reshape the desktop auto-update flow into a "silent background download + single user-confirmed upgrade" experience: after detecting a new GitHub Release (`api.github.com/repos/NotWizard/HouseholdBalanceSheet/releases`, corrected from the previously misconfigured `HomeAssetManagement`), `update-controller.ts` now fire-and-forgets `downloadUpdate` from inside `checkForUpdates` so the `available`/`downloading` window is completely invisible to the user. The bottom-left entry in `DesktopUpdateNotice` only surfaces in `downloaded`/`preparing`/`installing`/`error` states (`shouldShowDesktopUpdateEntry` tightened), and the previous "do you want to download?" dialog plus the `useEffect(status==='downloaded' ⇒ auto-open)` are removed — the install confirmation dialog now opens only when the user actively clicks the notice and reads "Upgrade to v X.Y.Z?", with confirmation triggering the app quit + relaunch sequence. `buildDetachedInstallScript` runs `xattr -dr com.apple.quarantine` after both the `ditto` swap and the `osascript` admin fallback, recursively stripping the macOS quarantine flag from the freshly installed `.app`, so unsigned release builds skip Gatekeeper's "developer cannot be verified…" prompt and users never see a re-authorization dialog after upgrading. Local SQLite + userData live under the `bundleId`-bound directory (`~/Library/Application Support/com.householdbalancesheet.desktop/data/app.db`) and survive the `.app` swap; alembic startup migrations keep the schema compatible across versions. Two new desktop tests cover "candidate detection auto-triggers a background download" and "install script strips quarantine", and the frontend `desktopUpdateNotice.test.ts` is updated to match the new entry-visibility matrix and click-action map.
- 桌面 macOS DMG 打包链路改造：移除 `@electron-forge/maker-dmg`（依赖 `electron-installer-dmg → appdmg → macos-alias` 这条原生编译链，在较新 Node 上会因 `nan`/V8 ABI 失配在 `node-gyp rebuild` 阶段直接挂掉，使 `make:dmg` 失败），dmg 这一步改由新的 `desktop/scripts/build-dmg.mjs` 通过 macOS 自带的 `hdiutil` + `osascript` 自制：包含 `/Applications` 软链、品牌背景图、卷名 `家庭资产负债表`、Finder 窗口图标位置与大小、ULFO 压缩。`forge.config.ts` 现在只挂 `maker-zip`，并新增导出 `dmgVisualConfig` 作为 dmg 视觉真理源；`make-macos-release.mjs` 在 forge 完成后调用 `buildDmgArtifact`，端到端 `npm --prefix desktop run make:dmg:arm64` 已恢复可用。新增 4 例 `build-dmg.test.ts` 单测覆盖路径解析、暂存目录命名与 AppleScript 字符串构造；改写 4 例 `forge-config.test.ts` 同步新结构。
- Rework the macOS DMG packaging pipeline: drop `@electron-forge/maker-dmg` (which transitively depends on `electron-installer-dmg → appdmg → macos-alias`, a native module that fails `node-gyp rebuild` against newer Node versions due to `nan`/V8 ABI drift, breaking `make:dmg`). The dmg step is now produced by a new `desktop/scripts/build-dmg.mjs` that drives macOS's own `hdiutil` + `osascript`: it stages the `.app` with an `/Applications` symlink, lays in the branded background image, sets the volume name (`家庭资产负债表`), arranges the Finder icon positions/size, and compresses with ULFO. `forge.config.ts` only registers `maker-zip` now and exports a new `dmgVisualConfig` as the visual source of truth; `make-macos-release.mjs` calls `buildDmgArtifact` after Forge finishes. End-to-end `npm --prefix desktop run make:dmg:arm64` is green again. Covered by four new `build-dmg.test.ts` cases (path resolution, staging directory naming, AppleScript construction) and four reworked `forge-config.test.ts` cases.
- 应用图标整体重做为新设计的「双蓝 H」品牌标志：替换 `desktop/assets/icon.icns`、`desktop/assets/icon.svg`、`frontend/public/favicon.svg`，以及 `AppShell` 侧栏左上角原本占位的 lucide `WalletCards` 图标（同时移除该 import）。主图标 SVG 严格遵循 Apple HIG（macOS Sequoia/Tahoe）模板：1024×1024 画布，824×824 squircle 内容区居中，连续曲率半径 184（≈22.4%），白底配极轻 rim 高光与 H 标志的柔阴影；`icon.icns` 通过 `iconutil` 从完整 `desktop/assets/icon.iconset/` 重新打包，覆盖 16/32/128/256/512 五个逻辑尺寸的 1×/@2× 共 10 个 PNG。
- Rebrand the app icon to the newly designed dual-blue H mark across `desktop/assets/icon.icns`, `desktop/assets/icon.svg`, `frontend/public/favicon.svg`, and the placeholder `WalletCards` lucide icon in the `AppShell` sidebar (the now-unused import is dropped as well). The master SVG follows the Apple HIG template for macOS Sequoia/Tahoe — 1024×1024 canvas, 824×824 squircle content area centered with a continuous-curvature radius of 184 (~22.4%), pure white fill with a faint rim highlight and a soft drop shadow under the mark. `icon.icns` is regenerated with `iconutil` from a full `desktop/assets/icon.iconset/` covering all ten Apple-required PNGs (1×/@2× across 16/32/128/256/512).
- `backend/requirements.txt` 与 `backend/requirements-desktop.txt` 全部依赖改为精确版本 pin（`fastapi==0.136.1`、`sqlalchemy==2.0.49`、`pyinstaller==6.20.0` 等），消除"任意一次重装都可能拉到含 CVE / 破坏性更新版本"的风险。
- Pin every dependency in `backend/requirements.txt` and `backend/requirements-desktop.txt` to exact versions so reinstalls cannot silently pull a vulnerable or breaking release.
- 分析看板的相关性矩阵与资产波动率柱图改为按数据规模自适应：相关性矩阵的高度按资产数量动态计算（最低 420，最高 820），坐标轴字号、X 轴旋转角度随资产数收紧；当资产数 > 12 时关闭单元格内数值标签（数值仍保留在 tooltip 中）。波动率柱图按数据条目数动态调整高度（320/380/420）、X 轴标签字号与旋转角度。修复在 23+ 资产场景下两图标签严重重叠、单元格被压扁不可读的问题。
- Make the correlation heatmap and volatility bar chart on the analytics dashboard scale with the data set: heatmap height is now derived from the asset count (clamped between 420 and 820), axis label font size and X-axis rotation tighten as the count grows, and the in-cell numeric labels are hidden once asset count exceeds 12 (precise values remain in the tooltip). The volatility chart adopts the same approach for height and X-axis labels. Resolves the unreadable axis-label collision and squashed-cell rendering observed once the household held 20+ assets.
- 共用 `ECharts` 包装组件追加 `ResizeObserver`：父容器因 tab 切换、卡片折叠或窗口尺寸变化而 reflow 时，图表会自动调用 `resize()`，避免延用旧画布导致绘制区域被截断。
- The shared `ECharts` wrapper now installs a `ResizeObserver` on its host element so charts call `resize()` whenever the parent reflows (tab switches, card collapsing, viewport changes), preventing the previously observed clipped drawing region after layout updates.

### Removed

- 删除 `AppShell` 顶部条上未接通后端的占位组件：搜索框（无 `value/onChange`、`⌘K` 也未绑快捷键）、通知按钮（无 `onClick`、红点是写死 div）、用户身份卡（"HB / 本机用户"硬编码字符串）。本地优先 + 单用户定位下不会做登录与全局搜索，这些占位反而误导。桌面端整条 header 改为隐藏，主内容直接顶到顶端；移动端保留汉堡菜单 + 当前页名，作为唯一一处顶栏。
- Remove the unwired placeholder widgets from the top bar of `AppShell`: the search input (no `value/onChange`, no `⌘K` binding), the notification bell (no `onClick`, the red dot was a hard-coded div), and the user identity chip (`"HB / 本机用户"` hard-coded). Under the local-first single-user positioning we will not be adding login or global search, so these placeholders were misleading rather than helpful. The desktop header is now hidden entirely so page content reaches the top edge; mobile keeps a slim header with hamburger menu and current page name.

### Fixed

- 后端 `/{full_path:path}` catch-all 不再吞掉 `/api/*`、`/docs`、`/openapi.json`、`/redoc`、`/health` 等保留前缀；拼写错误的 API 路径会返回 404 而不是静默回 200 + 前端 index。新增 `test_unmatched_api_paths_do_not_fall_through_to_frontend` 回归用例。
- Backend `/{full_path:path}` catch-all no longer swallows `/api/*`, `/docs`, `/openapi.json`, `/redoc`, or `/health`; mistyped API paths now correctly return 404 instead of silently 200 with the frontend index. Covered by a new regression test `test_unmatched_api_paths_do_not_fall_through_to_frontend`.
- 后端 lifespan 启动副作用拆事务：`ensure_seed_data` 与 `create_daily_snapshot` 各自独立 session/事务；boot snapshot 与 scheduler 启动改为 best-effort，失败仅 `logger.warning` 记录，不再阻断整个应用上线。新增 `test_boot_snapshot_failure_is_swallowed_and_does_not_block_startup` 与 `test_scheduler_failure_does_not_block_startup`。
- Backend lifespan side effects now run in independent transactions: `ensure_seed_data` and `create_daily_snapshot` no longer share a session, and the boot snapshot / scheduler start are best-effort — failures log a warning instead of aborting application startup. Covered by two new tests.
- 前端波动率图修复 N/A 一致性：`volatility==null`（样本不足）保持为 `null`，ECharts 留空不画柱体，tooltip 提示"样本不足"；不再强转为 `0`，避免与"真零波动"在 UI 上无法区分。逻辑抽到 `volatilityValues.ts`，新增 `buildVolatilityValues` 与 `formatVolatilityTooltip`，并加单测覆盖。
- Frontend volatility chart now keeps `volatility==null` (insufficient sample) as `null` — ECharts skips the bar and the tooltip shows "样本不足" — instead of coercing to `0`, which previously made "true zero volatility" indistinguishable from "no data". Logic extracted to `volatilityValues.ts` and covered by a unit test.
- 前端 `apiClient` 加固：每个请求挂 `AbortController` + 默认 30s 超时（可配置 `timeoutMs`）；外部传入 `signal` 能与超时合并，超时以 `ApiTimeoutError` 抛出便于上层区分；非 JSON 响应（如反向代理 502 HTML）不再让 `response.json()` 抛 `SyntaxError`，而是统一封装为 `ApiError`（带 `status`/`code`/`message`/响应片段）。新增 `apiTransport.ts` 抽离纯网络底层，`apiClient.ts` 仅做组装；新增 5 个单测覆盖超时、外部取消、非 JSON、合法 JSON、空响应。
- Frontend `apiClient` hardened: every request now sets up an `AbortController` and a default 30 s timeout (overridable via `timeoutMs`); external signals are merged so user cancellation propagates, while timeouts surface as a distinguishable `ApiTimeoutError`. Non-JSON responses (e.g. a 502 HTML page from an upstream proxy) no longer throw `SyntaxError` — they're wrapped as `ApiError` carrying status / code / message / a snippet. The pure transport primitives are split into a new `apiTransport.ts` and covered by five new unit tests.
- 新增前端全局 `AppErrorBoundary`，分别包在 `AppShell` 外层与内部路由 `Suspense` 外层。任何 `React.lazy` chunk 加载失败、渲染期间未捕获异常都会被转为带"重试 / 重新加载"按钮的友好错误页，避免桌面 hash 路由整页白屏不可恢复。
- Add a global `AppErrorBoundary` wrapping both `AppShell` and the inner route `Suspense`. Any `React.lazy` chunk failure or uncaught render-time error now degrades to a friendly error page with retry / reload buttons, instead of leaving the desktop hash router stuck on a blank screen.

### Security

- 后端 CORS 收紧：`allow_methods` 与 `allow_headers` 改为显式白名单（GET/POST/PUT/PATCH/DELETE/OPTIONS；Accept/Authorization/Content-Type/X-Request-Id），不再使用 `*`+`allow_credentials=True` 反模式。允许的源通过 `HBS_CORS_ORIGINS`（逗号分隔）覆盖；空字符串则不挂载 CORS（适配桌面同源场景）。新增 `test_cors_policy.py` 4 个用例锁定行为。
- Backend CORS hardened: replace the `allow_methods=["*"]+allow_credentials=True` anti-pattern with explicit allow-lists for both methods and headers. Allowed origins are now overridable via `HBS_CORS_ORIGINS` (comma-separated); an empty value disables CORS entirely for the desktop same-origin packaging case. Covered by four new tests in `test_cors_policy.py`.
- 后端引入本机 API Token 鉴权：`Settings.require_auth=true` 时所有 `/api/v1/*` 端点必须携带 `X-HBS-Token` 头，使用 `hmac.compare_digest` 防时序攻击；`/health` 公开。桌面打包模式自动启用：Electron 主进程启动时随机生成 32 字节 token，通过环境变量注入 sidecar，并通过 preload 桥接的 `additionalArguments` 透给渲染端，每次后端调用自动附加。新增 `test_api_token_auth.py` 5 个用例与桌面 `preload-bridge` / `config` 共 4 个新用例。
- Add a local API token authentication layer: when `Settings.require_auth=true`, every `/api/v1/*` endpoint requires an `X-HBS-Token` header matched via `hmac.compare_digest`; `/health` stays public. Desktop packaging enables it automatically — Electron main generates a per-process 32-byte token, injects it into the sidecar env, and passes it through preload `additionalArguments` so the renderer sends `X-HBS-Token` on every backend call. Covered by five new backend tests and four new desktop tests.
- Electron 主窗口安全加固：`webPreferences` 显式启用 `sandbox: true`、`webSecurity: true`、`allowRunningInsecureContent: false`；新增 `wireNavigationGuards` 拦截 `web-contents-created`/`will-navigate`/`setWindowOpenHandler`，所有非 `file://` 与非 127.0.0.1 的导航被阻止，外链统一交 `shell.openExternal`；新增 `wireContentSecurityPolicy` 在 default session 注入显式 CSP（`default-src 'self'`、`connect-src 'self' http://127.0.0.1:* http://localhost:*`、禁用内联 script 与 object）。
- Hardened the Electron main window: `webPreferences` now explicitly enables `sandbox: true`, `webSecurity: true`, and `allowRunningInsecureContent: false`. New navigation guards (`web-contents-created` + `will-navigate` + `setWindowOpenHandler`) block any navigation outside `file://` or 127.0.0.1, redirecting external HTTP(S) URLs through `shell.openExternal`. A strict Content-Security-Policy is injected on the default session: `default-src 'self'`, `connect-src` limited to localhost sidecar, inline scripts and `object-src` denied.
- 桌面更新链路引入 SHA-256 完整性校验：每个 release 必须配套 `<assetName>.sha256` 文件；`pickUpdateCandidate` 解析后写入 `state.sha256AssetUrl`；下载阶段先取期望摘要，再用 `crypto.createHash('sha256')` 在流式写入磁盘的同时计算实际摘要，校验失败立刻删掉下载包并报错；缺少 `.sha256` 资产时直接拒绝下载（hard gate，防 MITM 注入恶意更新包）。新增 `parseSha256File`、`verifySha256`、`findSha256AssetUrl` 三个工具函数与 4 个单测。
- Add SHA-256 integrity verification to the desktop auto-update flow: every release must publish `<assetName>.sha256`; `pickUpdateCandidate` surfaces the URL on `state.sha256AssetUrl`. Downloads now stream-hash with `crypto.createHash('sha256')`, fetch the expected digest, and discard the file on mismatch. Releases without an `.sha256` companion are refused outright (hard gate against MITM-injected installers). Three new utilities (`parseSha256File`, `verifySha256`, `findSha256AssetUrl`) covered by four new tests.
- 桌面更新安装阶段改为 backup→swap→cleanup：旧 app 不再 `rm -rf` 后再 ditto，而是先 `mv` 到 `userData/updates/backup/previous-*.app`；新 app `ditto` 成功后才删备份；`ditto` 失败立刻从备份还原；只有常规路径完全失败才走 `osascript do shell script with administrator privileges` fallback。同时 `buildDetachedInstallScript` 接口新增必填 `backupPath`，新增回滚路径回归测试。
- The desktop installer no longer `rm -rf`s the old app before `ditto`. It now `mv`s the previous app into `userData/updates/backup/previous-*.app`, runs `ditto` to swap in the new build, and only deletes the backup on success. Any failure restores the previous app from backup; the admin-privileged fallback is reserved for the worst case. `buildDetachedInstallScript` now requires `backupPath` and is covered by a new rollback regression test.
- 后端 migration 导入新增 SQLite 文件级备份：在 `_restore_package` 删除并重建数据之前，先把当前 SQLite 数据库 best-effort 拷贝到 `Settings.storage_dir/backups/migration-<UTC>.db`，作为最后一道安全网；备份失败仅 `logger.warning`，不会阻塞导入主流程。新增 `_create_sqlite_backup_before_import` 工具与 2 个单测覆盖 db 存在 / db 不存在两种情况。
- Backend migration import now creates a file-level SQLite backup before tearing down and restoring data. The current database is best-effort copied to `Settings.storage_dir/backups/migration-<UTC>.db`; failures only log a warning and never block the import. Two new unit tests cover both the "db file exists" and "db file missing" paths.
- 后端 SQLite pragma 加固：连接时新增 `busy_timeout=5000`、`synchronous=NORMAL`，缓解 scheduler + http 并发写造成的 `SQLITE_BUSY`，并在 WAL 模式下保留崩溃安全的同时减少 fsync 频次。
- Harden the SQLite connection PRAGMAs: enable `busy_timeout=5000` and `synchronous=NORMAL` on top of `journal_mode=WAL` to reduce `SQLITE_BUSY` under concurrent scheduler + HTTP writes while keeping crash safety.
- 后端 APScheduler 配置：cron 作业增加 `misfire_grace_time=3600`、`coalesce=True`、`max_instances=1`，进程被休眠或断电后能至多补跑一次，且不会因为多次错过而雪崩重入；`stop_scheduler` 改为 `shutdown(wait=True)`，避免与 `SessionLocal` 关闭顺序竞态。
- Backend APScheduler hardening: cron jobs now declare `misfire_grace_time=3600`, `coalesce=True`, `max_instances=1` so a sleeping or powered-off machine catches up at most once without re-entrant flooding. `stop_scheduler` now uses `shutdown(wait=True)` to let in-flight jobs settle before the session is closed.
- 后端导入加固：CSV 解码改用 `_decode_csv_bytes` 兜底链（utf-8-sig → gb18030 → gbk → latin-1），Excel 中文导出不再 500；`/api/v1/imports/preview`、`/imports/commit`、`/migration/import` 的上传读取改为分块累加并加上限（CSV 32 MB / 迁移包 256 MB），超过即返回结构化错误。`migration_service._load_package` 新增 zip-bomb 防御：单条目解压上限 256 MB、压缩比上限 200x、整包总解压上限 512 MB；`manifest.json` 单独 1 MB 上限。新增 2 个解码兜底回归测试。
- Hardened backend imports: CSV decoding now falls back through `utf-8-sig → gb18030 → gbk → latin-1` so Excel-exported Chinese files no longer 500. The CSV and migration upload endpoints now stream into memory with hard size limits (32 MB / 256 MB) and reject anything larger with a structured error. `migration_service._load_package` enforces zip-bomb defenses: per-entry decompressed cap (256 MB), compression-ratio cap (200×), total uncompressed cap (512 MB), and a tighter 1 MB cap for `manifest.json`. Two new decoder fallback tests are included.
- 后端 FX 调用增加重试与细粒度超时：`httpx.Timeout(connect=5, read=5, write=5, pool=5)` 替代原来一刀切的 10 s；新增 `_fetch_with_retry` 包装器，最多 2 次退避重试（0.5 s → 1.0 s），失败抛最后一次异常给调用方累计判定降级。
- Backend FX calls now have per-phase timeouts (`connect/read/write/pool=5s`) and a small retry envelope (`_fetch_with_retry`) with two backoff attempts (0.5s → 1.0s) before bubbling the final error up to the caller for graceful degradation.
- `SettingsService.get_settings` 隐式创建路径加并发安全：`session.add + flush` 失败抛 `IntegrityError` 时回滚并重新 `SELECT`，避免两个请求同时落到该路径时撞 UNIQUE 约束或双写。
- `SettingsService.get_settings` now handles concurrent first-time creates safely: an `IntegrityError` triggers a rollback and a re-`SELECT` rather than failing or double-inserting.
- `CategoryService.resolve_path_by_name` 在每个层级 SELECT 上显式 `order_by(Category.id.asc()).limit(1)`，行为不再依赖 SQL 引擎隐式顺序。
- Make `CategoryService.resolve_path_by_name` deterministic by adding explicit `order_by(Category.id.asc()).limit(1)` to each level lookup.
- `app/core/logging.py` 改造：日志 root logger 仅初始化一次（`_logging_initialized` 守护），日志级别支持通过 `HBS_LOG_LEVEL` 环境变量覆盖（默认 `INFO`），不再每次 `get_logger` 调用 `basicConfig` 造成语义混乱。
- Refactor `app/core/logging.py`: initialize the root logger exactly once, honor the `HBS_LOG_LEVEL` env var (default `INFO`), and stop calling `basicConfig` from every `get_logger` invocation.
- 前端 `OverviewPage.holdingsQuery` 改用 `holdings.all()`，与 `EntryPage` 共用缓存，避免页面切换时各自重复请求；新增 `LIGHT_SETTINGS_QUERY_KEYS` / `invalidateLightSettingsQueries`，`SettingsPage` 在 `base_currency` 未变化（仅修改阈值）时使用轻量 invalidate，避免连带刷新 trend / volatility / correlation 等重端点。
- Frontend `OverviewPage.holdingsQuery` now uses the shared `holdings.all()` cache, eliminating duplicate fetches between Overview and Entry. Added `LIGHT_SETTINGS_QUERY_KEYS` and `invalidateLightSettingsQueries`; `SettingsPage` now invalidates only the settings cache when `base_currency` is unchanged so threshold-only edits no longer cascade into trend / volatility / correlation refetches.
- 前端新增 `validateDesktopBridgeShape`，在使用 `__HBS_DESKTOP__` 之前显式校验 `api.json/binary/form` 各方法是否可调用；preload 部分实现时调用方降级到 web fetch 路径，不再直接 TypeError。
- Add `validateDesktopBridgeShape` to runtime.ts; `__HBS_DESKTOP__` is rejected unless `api.json/binary/form` are fully callable, so a partial preload implementation degrades gracefully to the web fetch path instead of throwing TypeError.
- 抽出共享 `frontend/src/utils/formatError.ts`；`ImportPage` 把 `setError(String(e))` 替换为 `setError(formatError(e))`，错误提示不再带 `Error: ` 前缀。
- Add a shared `frontend/src/utils/formatError.ts`. `ImportPage` now formats mutation errors via `formatError(e)` instead of `String(e)`, removing the user-unfriendly `Error: ` prefix.
- 桌面端启动鲁棒性增强：`BACKEND_READY_TIMEOUT_MS` 由 15 s 调到 45 s（适配冷启动慢盘 + PyInstaller 解压）；sidecar 启动期 exit 通过 `rejectStartup` 立即上报真实退出码/信号，不再被 health 轮询超时吞掉；`backend-controller.stop` 在 SIGTERM 之外加 4 s 后 SIGKILL fallback，避免 PyInstaller 二进制忽略信号变僵尸。
- Desktop startup robustness: `BACKEND_READY_TIMEOUT_MS` raised from 15 s to 45 s for cold-disk + PyInstaller boot; sidecar exits during startup now bubble the real code/signal through `rejectStartup` instead of being swallowed by the health poll timeout; `backend-controller.stop` now schedules a SIGKILL fallback 4 s after SIGTERM so a stubborn PyInstaller binary cannot leak as a zombie.
- 桌面端启动期清理：`UpdateController.start` 现在删除 `userData/updates/` 下超过 7 天的 `install-update-*.sh` 临时脚本与 `backup/previous-*.app` 备份，长期使用不再无限堆积。
- Desktop startup cleanup: `UpdateController.start` now deletes `install-update-*.sh` scripts and `backup/previous-*.app` directories older than 7 days under `userData/updates/`, preventing unbounded accumulation over time.
- 后端 `Settings.app_version` 与 `/health` 暴露版本：`/health` 响应除 `status` 外现在还返回 `app_name / app_version / app_env`，便于桌面更新链路与运维做版本自检；`alembic env.py` 强制读 `Settings.database_url`，不再受 `alembic.ini` 中硬编码相对路径影响。
- Backend now exposes the application version through `/health` (`app_name / app_version / app_env`) and forces Alembic's `env.py` to use `Settings.database_url` instead of the hard-coded relative path in `alembic.ini`. Smoke / static-hosting / auth tests updated accordingly.
- 文档修正：`AGENTS.md` 删除了对不存在模型 `gpt-5.4` 的硬编码引用，改为遵循 harness/CLI 默认。
- Docs: remove the bogus `gpt-5.4` model pin from `AGENTS.md`; subagent model selection now follows the harness/CLI default.
- 杂项清理：`backend/app/api/v1/categories.py` 删除被 `Query.pattern` 已覆盖的死代码二次校验；`frontend/src/components/charts/ECharts.tsx` 默认开启 `notMerge` + `lazyUpdate`，分析筛选切换时不再残留旧 series；`.gitignore` 补全 `.venv-x64/`、`.coverage`、`htmlcov/`、`*.egg-info/`；`backend/pytest.ini` 加 `--strict-markers`、`testpaths=tests` 与 `-ra`，过滤无关 DeprecationWarning。
- Misc cleanup: drop unreachable second-pass validation in `categories.py` (already gated by `Query.pattern`); enable `notMerge` + `lazyUpdate` by default in the shared `ECharts` wrapper so analytics filter switches don't leave stale series; broaden `.gitignore` (`.venv-x64/`, `.coverage`, `htmlcov/`, `*.egg-info/`); expand `backend/pytest.ini` with `--strict-markers`, `testpaths=tests`, `-ra`, and a clean `filterwarnings`.
- 前端整体 UI/UX 重构（参考 OutcomeIQ 风格 dashboard 设计）：重写设计 tokens（浅冷灰背景、纯白卡片、柔和阴影、克制色彩、Inter 字体），扩展 Tailwind theme（`surface.subtle/strong`、`chart.1~6`、`shadow.card/elevated/ring`、新 keyframes）；`Card` 默认 `rounded-2xl` + 极浅边线 + `shadow-card`，`Button` 圆角 xl + focus ring 阴影 + 新增 subtle variant，`Input` focus 浅蓝阴影 ring，`Badge` 增加 `outline/warning` 等更现代的色卡。`AppShell` 重写为白色侧栏 + 主导航/系统分组 + 选中态浅蓝高亮 + 顶部搜索框（含 `⌘K` 提示）+ 通知按钮 + 用户身份 chip；新增 `PageHeader` 组件统一 6 个页面的标题区（eyebrow + 标题 + 描述 + actions），`OverviewPage` 的 `MetricCard` 改为大数字 + 颜色 chip 趋势 + accent 图标方块，再平衡预警 grid 改为悬浮抬升的 surface 卡。
- Major frontend UI/UX refresh (OutcomeIQ-style dashboard direction): rewrite design tokens (cool light-gray surface, pure white cards, soft shadows, restrained palette, Inter typeface) and extend the Tailwind theme (`surface.subtle/strong`, `chart.1~6`, `shadow.card/elevated/ring`, new keyframes). `Card` now defaults to `rounded-2xl` with a hairline border and `shadow-card`; `Button` gains focus-ring box-shadow and a subtle variant; `Input` shows a soft blue shadow on focus; `Badge` gets new `outline / warning` shapes. `AppShell` is rebuilt into a white sidebar with grouped Main / System nav, accent-blue active state, plus a top search bar (with `⌘K`), notification button, and an identity chip. A new `PageHeader` component unifies the title block (eyebrow + title + description + actions) across all six pages, and the Overview `MetricCard` is upgraded with large tabular numerals, colored delta chips, and an accent icon tile; rebalance alerts grid uses hoverable surface cards.

### Removed

### Deprecated

### Security

## [0.1.3] - 2026-04-01

### Added

- 桌面端：完整收口自动更新链路与候选下载流程。
- Desktop: finalize the auto-update workflow including release candidate download flow.
- 后端：快照 payload schema 引入版本号字段，便于后续兼容性识别。
- Backend: add a `schema_version` field to snapshot payload for forward-compatible parsing.

### Changed

- 后端：拆分启动副作用阶段（schema 初始化 / 默认数据 / 首日快照 / 调度器），各阶段独立可观察。
- Backend: split startup side effects (schema init, seed data, daily snapshot, scheduler) into independently observable stages.
- 后端：引入独立的 schema migration 体系（`backend/db_migrations/`）并拆分服务编排。
- Backend: introduce a dedicated schema migration framework under `backend/db_migrations/` and refactor service orchestration.
- 前端：统一查询键命名与缓存失效策略；拆分录入页与分析页主要展示区块。
- Frontend: unify React Query keys and invalidation strategy; split entry / analytics page sections.
- 桌面：收窄 preload bridge 暴露面，仅保留必要 API；细化健康检查超时与失败分类。
- Desktop: narrow the preload bridge surface to a minimal API and refine the health-check timeout / failure taxonomy.
- 测试：用行为测试替代部分脆弱的源码字符串断言。
- Tests: replace brittle source-string assertions with behavior-level tests.

### Fixed

- 桌面：更新候选逻辑边界与失败状态恢复。
- Desktop: tighten update-candidate boundary handling and recover from failed update states.
- 后端：收紧家庭范围过滤（family scope），补跨家庭隔离回归测试。
- Backend: tighten family-scope filtering and add cross-family isolation regression tests.
- 后端：拆解 CSV 导入错误报告与持仓重估值流程，避免一处失败连带回滚。
- Backend: split CSV import error reporting and holding revaluation flows so one failure no longer cascades.
- 时区：统一只读时区语义，避免 UI/调度/业务日期之间漂移。
- Timezone: unify the read-only timezone semantics across UI, scheduler, and business-date paths.

## [0.1.2] - 2026-03-22

### Added

- 录入页：压缩"目标占比摘要"区域并补完汇总展示。
- Entry page: compact the target-ratio summary area and complete the rollup view.
- 分析看板：完善时间快捷区间，新增"全时段"默认行为。
- Analytics dashboard: enrich quick date-range presets and default to a full-range view.

### Fixed

- 修正目标占比摘要的加载态与精度判断。
- Fix loading state and precision logic for the target-ratio summary.
- 修复分析看板日期选择器样式与交互。
- Fix layout and interaction of the analytics date picker.
- 修复分析看板默认全时段文案与边界逻辑。
- Fix copy and edge-case logic for the analytics default-full-range mode.
- 修复网页分析看板与桌面运行时模式下的若干差异问题。
- Fix various behavioral differences between web analytics and the desktop runtime.

### Changed

- README 更新桌面客户端优先使用说明。
- README: clarify the desktop-first end-user workflow.

## [0.1.1] - 2026-03-21

### Added

- 桌面端：新增 GitHub Release 更新检测与安装提醒。
- Desktop: add update detection through GitHub Releases with install prompts.
- 桌面端：完成 macOS DMG 发布链路与桌面桥接边界收敛。
- Desktop: finalize the macOS DMG release pipeline and tighten the desktop bridge boundary.

### Changed

- 统一"家庭资产负债表"产品命名并加固本地体验。
- Align the "Household Balance Sheet" naming and harden the local-first experience.
- 文档：更新 worktree 开发约束。
- Docs: update worktree workflow guidance.

## [0.1.0] - 2026-03-15

### Added

- 首个发版：本地优先的家庭资产负债管理系统（FastAPI + React + Electron）。
- First release: a local-first household balance-sheet management system (FastAPI + React + Electron).
- 录入：资产/负债录入流程、目标占比、目标偏差提示。
- Entry: asset / liability entry flow with target-ratio and deviation hints.
- 分析：总览、趋势、波动率、相关性矩阵、桑基图、币种概览。
- Analytics: overview, trend, volatility, correlation matrix, Sankey, and currency overview.
- 导入导出：CSV 导入与迁移包导入导出工作流。
- Import / export: CSV import and full migration-package import/export workflow.
- 数据：精选资产/负债类目树，支持时区只读、币种与汇率（frankfurter）。
- Data: curated asset / liability category tree, read-only timezone, currency and FX (frankfurter).
- 桌面：Electron 壳层，PyInstaller 打包后端 sidecar，启动加载页/错误页。
- Desktop: Electron shell with PyInstaller backend sidecar, startup loading and error pages.

### Fixed

- 修复成员删除与桑基图标签问题。
- Fix member deletion and Sankey label issues.
- 清理 UTC 处理与构建告警。
- Clean up UTC handling and build warnings.

### Changed

- 完成设置约束、时区统一与界面交互升级。
- Complete settings constraints, timezone unification, and UI/UX upgrades.
- 用 Tailwind + shadcn 风格重构前端 UI/UX。
- Rebuild frontend UI/UX in Tailwind + shadcn style.

[Unreleased]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.6.1...HEAD
[0.6.1]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.4.0...v0.4.1
[0.1.3]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/NotWizard/HouseholdBalanceSheet/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/NotWizard/HouseholdBalanceSheet/releases/tag/v0.1.0
