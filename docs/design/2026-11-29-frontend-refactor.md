# 家底儿 · 前端重构与验收

依据：根目录 `FRONTEND.md` 1.2.0。目标宿主是 Mac Electron 与本机 Web，保留中文品牌、七个业务路由、已有账本格式、货币精度和估算口径。此次不增加云端服务、遥测或对外字体请求。

## 选型与实际改动

| 维度 | 决定及原因 |
| --- | --- |
| 框架与路由 | 继续使用严格 TypeScript、Vite、React、React Router；业务数据由 FastAPI/SQLite 写入，账本不需要 SSR 或搜索收录。Electron 使用 hash，Web 使用 history。主导航使用真实链接，分析视图、区间与币种支持 URL、刷新和回退。 |
| 组件与视觉 | 使用现有 Tailwind、Lucide 和项目控件，不并装第二套组件库。两种宿主共用表单尺寸、原生选择/日期输入、原生模态弹窗、浮层、状态色和业务分域文案；小屏导航独立管理焦点。保留资产蓝、负债红、净资产绿。设置内可选跟随系统、浅色或深色，使用系统字体，主题引导脚本符合桌面 CSP。 |
| 图表与动效 | 单一 ECharts core + SVG，按需注册图形；移除重复的 React 图表封装。环形、趋势、波动、相关性、币种对比和桑基图保留可读数值表。图形加载失败不影响读数或导航。CSS 只为交互状态提供反馈，减少动态偏好也影响图表引擎。 |
| 数据及写入 | 保留 TanStack Query 和本机数据层。接口入口检查关键账本/导入/分析结构；区分零、未加载、失败和无样本。写入失败保留草稿，处理重复提交、迟到的预检或更新状态。修正手工资产表单和 API 对空目标的分歧，不调整再平衡公式。 |
| 测试工具 | 保留现有 Node 单测，新增 Oxlint 与 Playwright 开发依赖。此前没有 lint 命令，多数交互验证仅匹配源代码；现在让实际构建的浏览器和隔离 SQLite 验证交互。CI 使用同一命令。 |

未引入拖拽、三维、媒体管线或商业素材。没有复制外部组件/字体。实现前检阅了本机 Google Modern Web Guidance 1.0.1 的适用全文（另用 1.0.2 CLI 检索导航条目）：`navigation-drawer`、`dialog`、`platform-controls-dismiss-dialog`、`prevent-page-scroll-under-modal-dialog`、`light-dismiss-a-dialog`、`interest-triggered-tooltips`、`position-aware-tooltips`、`ime-safe-enter-submit`、`required-field-feedback`、`brand-consistent-forms`、`branded-select-styling`、`select-menu-interaction`、`responsive-table`、`accordion`、`responsive-design`、`motion`、`dark-mode`、`dark-mode-toggle`。选用与本地宿主匹配的行为，没有照搬示例代码。

## 如何复验

在仓库根目录安装 README 规定的后端依赖和前端依赖。前端用 Node 22，Node 单测依赖当前目录为 `frontend`。

```sh
cd frontend
npm ci
npm run typecheck
npm run lint
node --test tests/*.test.ts
npm run build
npx playwright install chromium
HBS_TEST_PYTHON=../.venv/bin/python npm run test:e2e
```

Playwright 在独立端口启动生产网页和临时后端，不复用已有服务。已安装 Chrome 的机器也可以设置 `HBS_TEST_BROWSER_CHANNEL=chrome`。并发验收选不同的 `HBS_E2E_PORT`。图表 fixtures 用于可复现的异常与边界场景，写入流程另走真实 API。结果与失败 trace 在前端的 `test-results` 下。

- `shell.spec.ts`：七个路由、320/768/1440px、浏览器直访、键盘跳转、移动菜单 Escape/回焦、主题硬刷新与系统切换、路由资源加载失败后切换页面。
- `primitives.spec.ts`：资产录入弹窗、币种键盘/IME、hover/焦点说明、右抽屉边界、日期快捷与非法区间。
- `charts.spec.ts`：减少动态偏好、表格和图形读数、空样本与负净资产、筛选分享、后退、资源失败、无效数列及真实账本数据。
- `forms.spec.ts`：成员写入与失败重试、资产分类与空目标、现金流写入与刷新、设置、CSV 切换与真实提交。
- `desktop-updates.spec.ts`：受控更新通知、失败和再次点击；测试不调用真实安装。
- 打包桌面：构建当前版本的 `.app` 后，从仓库根目录运行 `node frontend/scripts/check-packaged-desktop.mjs "<.app 内的可执行文件路径>"`。它验证独立 userData、真实 IPC 写入、关闭重开、主题、hash 子页面刷新，不接触已安装应用账本。
- 本地 Web：`python backend/build_local_web.py` 会构建独立包并测试解压后的静态资源、授权、重启及持久化。该过程会重建 `frontend/dist`；之后若需打桌面包，应按桌面构建脚本重新构建前端。

## 验收口径

2026-11-29，最终合并工作区（本地 main、未发布）：

| 检查 | 结果 |
| --- | --- |
| 前端类型检查、Oxlint、生产构建、Node 单测 | 均通过，126 项单测通过。原始基线为 121 项，原工程无 lint 脚本。 |
| 生产浏览器 | 21/21，通过同一套构建、隔离后端与真实 Chrome。含新 CSV 从上传、预检、勾选、提交到现金流刷新回读。 |
| 后端 / 桌面单测 | 分别 153/153、145/145。 |
| Mac arm64 打包实测 | 独立打包 Electron 完成两次启动、真实成员写入、重启后回读、深色偏好与 hash 刷新。 |
| 本地 Web 独立包 | 解压运行通过资源/授权/防重复启动/退出/重启检查；另用同一浏览器、不同回环端口启动两次，两次均回读模拟总资产 4,736,000 CNY，第二次保留深色。此次首次可读约 6.08 秒、紧接的第二次约 0.86 秒，包含本地进程启动，不是线上 p75。 |

真实渲染复核使用历史模拟账本的独立副本（2 人、22 项资产负债、20 项收支），没有修改真实账本。复核并修复了空目标无法保存、两种抽屉选择器冲突、负债桑基图边方向误校验，以及 320px 指标值的小数被折行等问题。[1440px 币种总览](screenshots/2026-11-29/currency.png) · [320px 深色现金流](screenshots/2026-11-29/flow.png)。

不把少量浏览器测量当作全量用户性能指标。基线与重构后用同一台 Mac、同一 Vite 构建方式比较：ECharts 核心块约 829 → 436 KB；zrender 约 225 → 180 KB（均为未压缩体积，不等同加载耗时）。移动端为浏览器窄视口验收，不是物理手机；Windows 原生启动器、真实联网模型、签名更新和生产用户性能分布不属于本机已验证结果。
