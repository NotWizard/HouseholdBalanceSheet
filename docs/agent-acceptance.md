# 本机 Agent 验收（2026-12-03）

这是开发版的实测记录，不是 v0.6.2 正式版说明。验收不读取用户正式账本，不复用桌面密钥或默认 Web 数据目录，不需要修改宿主全局 MCP 配置。

## 用真实模型跑一次，而不只是测协议

使用已登录的 **Codex CLI 0.172.0**、生产构建的网页、临时本地 Web 账本及浏览器，在同一真实 Agent 对话内完成两轮调用：

| 时点 | 观察到的证据 |
| --- | --- |
| 授权与首次查询 | App 创建“读取并提议草稿”连接；宿主使用设置页生成的配置。Agent 实际调用 status、summary、holdings、catalog，在测试成员“小林”下查到储备金 800 CNY。 |
| 提议后，尚未确认 | Agent 调用 create_draft 后再次调用 holdings。App 独立读取仍为 800；仅有一个 Agent 批次，预检显示 800 → 950，目标占比 20%。 |
| 人的确认界面 | 独立浏览器测试角色打开批次，核对原值、新值、分类、来源和覆盖范围；在家底儿内选择一行、确认提交。**自动验收由浏览器驱动这一侧，不是模型代为批准，也不声称有人手工点过。** |
| 确认后回读 | 恢复同一 Codex 对话，实际调用 draft_status、holdings、summary；得到 committed 回执和 950 CNY。独立核对：更新 1 项、审计 1 行、目标占比仍为 20%，未产生第二份草稿。 |

仅有模型回答“操作成功”不算通过。脚本检查 Codex 输出中的真实 MCP 调用事件、两轮会话 ID、预检内容、正式查询与审计结果。病例中的数字和姓名完全是合成的。模型调用会使用运行者的 Codex 账户配额。

随后对**从本地 Web ZIP 解压的程序及随包连接器**重复同一真实模型闭环，同样得到 800 → 950、1 项更新、1 行审计。[该次脱敏工具调用记录](verification/agent-session.json)由验收脚本输出，而非手写对话。

### 复现

准备 Python 3.12 项目依赖、Node、已登录的 Codex CLI、本地 Chromium 或 Chrome。以下命令从仓库根目录运行：

```sh
npm --prefix frontend ci
VITE_API_BASE_URL=/api/v1 npm --prefix frontend run build
HBS_TEST_PYTHON=/absolute/path/to/venv/bin/python HBS_TEST_BROWSER_CHANNEL=chrome \
  node frontend/scripts/check-real-agent.mjs --run-real-agent --approve-fixture
```

去掉 `--approve-fixture` 会打开**独立可见浏览器**，让验收人员亲自在 App 核对及确认，不是生产账本。也可指定 `HBS_TEST_LAUNCHER` 使用解压后的本地 Web 启动器代替 Python 源码后台；`HBS_AGENT_REPORT` 指定保存脱敏的 JSON 汇总文件。该脚本不在普通 CI 自动调用模型。无已登录宿主、网络或配额时应明确记录未通过，不用测试替身冒充。

## 分层核验

- 后端：`python -m pytest backend/tests`。覆盖配对和撤销、只读范围、错账本、同一请求重复或变更、不可注入审批字段、跨连接私有草稿、迁移授权隔离、重复持仓、负数、价格错位、余额覆盖、预检后修改及未来生效收支的分段更新。
- 连接器：独立 Python MCP SDK 1.30.0 经 stdio 协商并调用了 summary；隔离配置的真实 Codex 宿主发现 7 个工具。协议测试不等于上面的真实模型验收。macOS 路径由宿主按参数项传递，不要拼接 shell 命令。
- 浏览器：`npm --prefix frontend run test:e2e`。独立带鉴权的界面回归覆盖创建配对、CLI 查询、待确认列表/深链、修改余额、显式确认、回读、撤销，以及原 CSV/AI 入口。设置与审批页检查窄屏和桌面屏。控件沿用 FRONTEND.md 及 Modern Web Guidance 1.0.1 的原生选择框与 dialog 指南。
- 打包：Mac 使用 `npm --prefix desktop run make:dmg:arm64` 与 `node frontend/scripts/check-packaged-desktop.mjs "/absolute/path/to/HouseholdBalanceSheet.app/Contents/MacOS/家底儿 HomeFolio"`；它指定临时 userData，实际从包内启动连接器（无 PATH），授权后重启应用并撤销授权。本地 Web 的 `python backend/build_local_web.py` 会先产出 ZIP，再解压到空目录测试服务器与包内连接器的配对、重启持久性与撤销，不是只检验 ZIP 文件存在。

范围：Codex 是本次进行真实模型闭环的宿主。其他宿主的接入示例不代表逐版本实测。没有开放远程 MCP，没有发布新 Release，也不会替换用户的正式账本。

本机交付检查：179 项后端、128 项前端源级、145 项桌面源级回归通过；生产界面覆盖 23 项浏览器用例。已挂载开发版 Apple Silicon DMG，从中将 App 复制至含中文的独立目录，通过签名完整性检查，并验证无 PATH 的随包 CLI 在重启后仍能查同一测试账本。Mac 的本地 Web ZIP 亦已解压实测。Windows 不受官方支持，不要求 Windows 原生 ZIP 或验收记录。

解压烟测还通过该包实际提供的可执行文件启动 `mcp`，检查 stdout 的初始化响应、只读连接的工具列表，以及 `tools/call status` 返回的账本身份。这一检查已在 Mac 解压包执行通过。
