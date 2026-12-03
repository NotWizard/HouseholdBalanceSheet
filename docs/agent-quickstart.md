# 用自己的 Agent 操作家底儿

**先查账，再试一次需要确认的更新。** 你需要装有「设置 → 连接 Agent」的家底儿，以及能启动本机 stdio MCP 程序的 Agent。整个过程不需要家底儿账号、模型 API Key、Python 或 Node。**已发布的 v0.6.2 不含此入口**；开发版试用请从本源码构建，正式分发以包含此功能的安装包为准。

## 1. 为这个宿主建立连接

打开实际使用的 **Mac 客户端**或 **Mac 上的本地 Web 启动器**，确认是自己的目标账本。进入「设置 → 连接 Agent」，输入能认出的名称（例如“工作电脑的 Codex”），选择：

- **只读**：查询成员、分类、资产负债和预计收支。
- **读取并提议草稿**：再允许这个宿主提交待你审阅的候选记录。它没有提交按钮，也不能替你批准。

每个宿主单独创建，随时可撤销。连接允许该宿主读取这个账本；对查询加成员筛选不是访问控制。复制界面给出的客户端配置，**不要打开或发送连接文件的内容**。连接文件路径可以出现在宿主的本机设置里，但不要把个人配置提交到共享仓库。本地存储不等于云模型不看数据：图片交给谁、查询结果发给谁，取决于你使用的 Agent。只授权你信任的宿主。

## 2. 选择一个入口，不必三个都装

**使用 MCP（推荐）。** 在支持本机 stdio 的宿主中添加一个名为 `homefolio` 的 MCP 服务。命令是界面显示的可执行文件绝对路径；每个参数都是单独一项。先把 Mac App 放入「应用程序」；如用本地 Web 预览包，先将它完整解压到固定目录。不要让宿主启动 DMG、浏览器 URL 或双击用的 Web 启动器。

若用 **Codex CLI**，可照下式在自己的终端注册。把两个引号内的路径替换为设置页实际值，保留空格两侧的引号。重新打开宿主会话，再让 Agent 查账。

```sh
codex mcp add homefolio -- "/path/to/homefolio" --profile "/path/to/connection.json" mcp
codex mcp list
```

**Claude Code** 同类配置示例（项目本地作用域，不写共享配置）：

```sh
claude mcp add --transport stdio --scope local homefolio -- "/path/to/homefolio" --profile "/path/to/connection.json" mcp
```

**支持 JSON 配置的本地宿主**：使用设置页的 JSON，按该宿主要求放进它的 MCP 配置。源代码开发环境的命令前缀可能包含 Python 和脚本路径，必须保留界面给出的完整参数。纯云端、不能启动本机程序的聊天网页不适用；不要为此将端口转发至公网。

**只用 CLI**：若宿主只会调用命令，使用同一个可执行文件即可。例如在 macOS 终端运行：

```sh
"/path/to/homefolio" --profile "/path/to/connection.json" doctor
"/path/to/homefolio" --profile "/path/to/connection.json" summary
"/path/to/homefolio" --profile "/path/to/connection.json" cashflows --grain week
```

结构化输入用 `create-draft --stdin` 读取 JSON，成功结果在标准输出，失败检查退出码。不要把私密记录直接写进命令历史。

**安装官方 Skill（可选）**：把随包连接器旁边的 `skills/homefolio/` **整个目录**复制到宿主的技能目录，或从仓库取同版本的 [homefolio Skill](../skills/homefolio/SKILL.md)。例如 Codex 可放在当前项目的 `.agents/skills/homefolio/`，Claude Code 可放在该项目的 `.claude/skills/homefolio/`。开启新会话后请它“用 homefolio 查账”。Skill 提供业务操作指南，不授予任何权限，也不是第二个 MCP 服务。

## 3. 在 Agent 中完成一次核对

建议先用测试账本练习。如果只有正式账本，用真实、有证据的金额，**不要把教程数字写进正式库**。

1. **连接**：「请用 HomeFolio 工具告诉我，当前是哪本账、基准币是什么、你有没有提议草稿权限？」确认结论符合 App 的设置。
2. **查账**：「按原币列出资产和负债。另列这个月预计收入、支出和结余，别把它们当成实际流水。」先用服务端汇总；需要追查时再看 `holdings`、`cashflows`。
3. **建草稿**：「测试账本里，成员小林的‘日常储备金’完整余额由 800 元变成 950 元；依据是本次余额通知。生成草稿，不改账，也不要改目标占比。」Agent 应先取真实成员和分类 ID；用十进制金额字符串和简短证据提议一次，返回批次 ID 和审核入口。**这时再查，仍应是 800 元。**
4. **人确认**：在家底儿的数据导入页查看待确认变更；核对旧值、新值、币种、目标、证据。若是汇总余额，按界面提示核对覆盖范围；勾选本次要写的行再确认。页面里的路径属于家底儿，不是要发给外部网站的 URL。
5. **回读**：「用刚才的批次 ID 查回执，再读日常储备金的余额。」应看到一次更新、950 元，其他项目不变。未批准、已撤销或已冲突的草稿，不得报告为成功。

同一任务因网络中断重试，保留原来的 request_id、参数和批次编号，不要每次创建一个新草稿。支持的操作以连接器的工具 schema 和 `--help` 为准。

只用 CLI 时也走同一流程。先运行 `catalog`、`holdings` 查自己的测试成员和三级分类；以下 **1 和 3 只是示例 ID**。将修正后的请求保存为本机的 `demo-draft.json`：

```json
{
  "domain": "assets",
  "request_id": "tutorial-reserve-001",
  "records": [{
    "member_id": 1, "type": "asset", "category_l3_id": 3,
    "name": "日常储备金", "currency": "CNY", "amount_original": "950",
    "evidence_text": "测试余额通知：此条目全部账户的新余额为 950 元。"
  }]
}
```

macOS：`"/path/to/homefolio" --profile "/path/to/connection.json" create-draft --stdin < demo-draft.json`。得到 batch_id 后，去家底儿审核；再运行 `homefolio --profile "连接文件的绝对路径" draft-status 批次ID`，不要将 JSON 凭据当作批次 ID。

## 如果没有按预期工作

| 现象 | 先检查什么 |
| --- | --- |
| 看不到服务器/没有工具 | 宿主是否支持本地 stdio？命令与参数是否按项填写？移动过 App 或 ZIP 解压目录时重新复制配置，重启宿主会话。 |
| 已配置，但不能查账 | 打开创建该连接的那个 App/启动器；用相同路径运行 `doctor`。不要指定另一本账、浏览器 Cookie 或桌面令牌来“修复”。 |
| 能读不能生成草稿 | 检查 scope。需要写草稿时，由人创建新授权，撤销不再用的旧连接。不能用 CLI 的隐藏参数提权。 |
| 同名、缺分类、负市值或覆盖不清 | 先问用户，核对原币和证据；用当前分类，不猜贷款子类、不自动清零、不叠加账户总额和明细。 |
| 审核时提示数据变动 | 回到 App 重新预检和勾选，不覆盖其他人在草稿生成后做的修改。 |
| 要停止使用 | 在家底儿设置里撤销该连接，再从宿主移除配置；仅卸载 Skill 不等于撤销账本授权。 |

## 已验证的范围

当前版本的实测环境、Agent 宿主与已知限制记录在仓库的设计与验收文档中。不同宿主的配置示例不是兼容性认证。原有 CSV 和内置 AI 导入仍可用；迁移账本后需在目标实例重新授权，不拷贝连接凭据。
