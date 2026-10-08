# 家底儿 HomeFolio：现金流与 AI 导入交付方案

设计日期：2026-10-07。实施验收：2026-10-08。状态：业务功能已实现，本地验证与交付范围见第15节及验收记录。

配套交互原型：`docs/design/2026-10-07-homefolio-upgrade-preview.html`，包含现金流录入、现金流分析、AI/CSV导入与差异预检、Provider设置四个页面。全部数据为人工演示，不调用模型、不读写真实账本，不能代替功能验收。

## 1. 产品定位与交付范围

家底儿 HomeFolio 是一个开源财务记录、可视化管理与数据跟踪工具。用户记录个人资产负债，以及工资、房租、保险、奖金等大项的周期收支估算，按成员查看或汇总。它不是逐笔记账APP。成员是财务归属维度，可代表个人、家庭成员或组织内的参与者；产品文案不强制使用家庭叙事。

本轮升级交付四项能力：

1. 对外品牌改为「家底儿 / HomeFolio」，保证原有账本和自动更新兼容。
2. 新增独立现金流页面，管理收入/支出大项的名称、类型、估算金额、币种与频率，不增加实际流水记录。
3. 分析看板新增现金流视图，支持单成员、多成员汇总、月均/周均和收支结构流向。
4. CSV 导入升级为数据导入中心，接入 DeepSeek、OpenAI、Gemini、Anthropic 和自定义兼容接口；批量图片与说明生成可编辑草稿，预检明确显示原值、新值、新增项和待确认项，再由用户提交。

一期不引入逐笔记账、计划到账确认、周期发生调度、银行直连、支付交易执行、企业复式记账、自动报税、完整利润表或机器人自动覆盖账本。现金流估算不会自动修改资产余额。此边界已由用户在本轮交流中明确确认。

## 2. 当前代码事实

核查基线：本地 main 指向 cf8a28a，远端 main/标签 v0.6.0 指向 6e57904；本地已有未推送的项目截图导入技能提交。本方案不修改或自动发布这个已有提交。

| 现状 | 代码位置 | 对方案的影响 |
|---|---|---|
| React 18 + TypeScript、React Query、Zustand、Tailwind、ECharts | frontend/package.json | 沿用现有路由、表单、Card、Dialog、Select、图表与虚拟表格，不另建 UI 框架 |
| FastAPI + SQLAlchemy + SQLite + Alembic + httpx | backend/app、backend/requirements.txt | 独立加现金流领域；Provider 采用小型 HTTP 适配，不需要 Agent 框架 |
| HoldingItem 仅有 asset/liability，source 仅允许 manual/csv | backend/app/models/holding_item.py | 收支不能塞进现有资产表；AI 来源若用 ai 必须同步迁移校验约束 |
| 资产金额必须大于零；资产导入必须提供 target_ratio | backend/app/services/holding_service.py、import_service.py | AI 不得将清仓写成 0，也不得清空已有期望占比 |
| CSV 通过 type + name + member_id + category_l3_id 匹配 | backend/app/services/import_service.py | 改名或分类不一致会新增而非更新，必须补稳定 ID 和人工确认 |
| CSV 文件内部已有同业务键去重 | import_service.py:_parse_csv | 保留此规则；另外识别跨截图重复与总览/明细重复 |
| 预检只返回 row/name/action/error | import_service.py:_to_preview、frontend/src/services/imports.ts | 增加 before/after/金额差异/来源证据/冲突信息 |
| commit 重新上传并重新解析 CSV，按行允许部分成功 | backend/app/api/v1/imports.py、import_service.py | 新版提交绑定已确认批次；所选有效行采用完整事务，避免预检与落库不一致 |
| 导入后创建事件与日快照 | import_service.py:_record_import_snapshots | 资产批量更新继续复用；收支估算不混入资产日快照 |
| 分析分为整体概览、风险与配置、币种总览 | frontend/src/pages/AnalyticsPage.tsx | 增加第四个「现金流」视图，使用独立成员与时间筛选 |
| 当前 settings 接口严格禁止额外字段 | backend/app/schemas/settings.py | Provider 配置使用独立 API，不向财务设置 payload 随意塞字段 |
| 迁移包 schema_version=1，仅包含 family/settings/members/holdings/daily_snapshots | backend/app/services/migration_service.py | 新格式支持现金流，并兼容读取旧格式；API Key 不进入迁移包 |
| 已有外置截图→对比→CSV→预检流程 | .agents/skills/asset-snapshot-import/ | 复用业务约束与已有预检服务，不依赖 Codex 才能运行内置功能 |
| 旧产品名出现在打包、安装目标、更新包名与 GitHub URL | desktop/forge.config.ts、desktop/src/update-controller.ts、update-workflow.ts | 改名必须区分展示品牌与兼容标识，不能全局字符串替换 |

现有截图流程中的平台口径不能直接当成金融规则硬编码。例如「可用现金」与「可取现金」可能重叠，不能直接相加；净资产、总资产、持仓市值也不是同一字段。

## 3. 信息架构与品牌改名

主导航：总览 → 分析看板 → 资产负债 → 现金流 → 成员 → 数据导入；系统导航：设置。

新路由使用 /cashflow，原 /entry、/import 保持兼容。分析视图新增 cashflow。总览保持资产概览，并新增简短现金流摘要及跳转；完整分析在分析看板中展示。

### 3.1 首次改名的安全边界

- 修改侧边栏、HTML 标题、桌面窗口/菜单/启动页、关于页、README、安装器展示文案为家底儿 / HomeFolio。
- 一期保留现有 bundle ID、真实 userData 路径、数据库路径、HBS_* 兼容配置、API 路径和旧迁移包类型。启动需核对实际 app.getPath('userData')，不要依据旧脚本路径猜测。
- 后端 app_name 和桌面健康探测的预期值必须同步修改或保留同一个内部标识。
- 旧版更新器按 HouseholdBalanceSheet-<version>-macos-<arch>.zip 精确查找，首次品牌版本继续发布这个 ZIP 文件名和对应 .sha256，不能只发布 HomeFolio 命名。
- 首次品牌版本保留可被旧安装脚本替换的 .app 名称，修改 CFBundleDisplayName 和窗口展示品牌；后续改真实 .app 路径须做单独安装迁移。
- GitHub 远端仓库更名不纳入本地文字替换。当前 Releases API URL 保持可用；以后迁仓需单独验证重定向、下载与更新链路。
- 不删除旧安装数据、不建立空的新账本、不重放 baseline migration。

版本政策按用户指令：默认仅递增 PATCH。当前基线 0.6.0，下一次发布默认 0.6.1；实施时重读版本，若已变化则以最新版本补丁递增。功能规模不作为擅自递增 MINOR 的理由。

## 4. 现金流业务口径（已按用户反馈简化）

### 4.1 大项估算，而不是逐笔账本

资产负债记录时点存量；本模块记录大项收入/支出的金额与频率，用于理解长期收支能力。金额既可以比较固定，也可以是用户给出的合理估算；例如每月生活费估算3,500、每年旅游预算12,000、每季度副业收入估算5,000。

不要求用户把每笔消费记进来。不提供实际流水子页、到账确认、计划发生调度、交易配对或账户余额联动。所有指标明确标为「预计月均/周均」，不宣称已到账或已支出。证券涨跌和资产余额变化不能被AI推断成收入。

用户录入预计还贷可作为周期支出；本金借入、本人的账户间转账、成员间转账不当成经常性收入。收支估算不是利润表，也不把投资资产买卖、融资及日常收支硬拆成一套企业现金流会计系统。

### 4.2 项目字段

| 字段 | 规则 |
|---|---|
| direction | income / expense，金额严格大于零，方向独立 |
| name | 必填，稳定ID与名称分离，改名不创建新项目 |
| member_id | 当前成员ID，继续受当前账本范围约束 |
| category_id | 收入或支出分类；不复用资产三级树硬凑工资/餐饮分类 |
| amount_original | 每个周期的估算原币金额，Decimal，沿用六位数据库精度，展示通常两位 |
| currency | 沿用当前币种选择和汇率服务 |
| frequency_unit / interval | once/day/week/month/year与正整数间隔；每季度=每3月、每半年=每6月、每两周=每2周 |
| effective_from / effective_to | 可选生效区间，默认当前生效、无限期；不要求输入精确的到账日 |
| one_off_date | 只有单次项目需要，区别于长期周期项目 |
| status | active/paused/ended，暂停与结束不参与当前常态估算 |
| note | 可选，说明估算依据、浮动情况或不确定性 |

收入分类初始建议：工资、奖金、劳务/副业、经营收入、租金、利息/分红、其他。支出分类：居住、餐饮日用、交通、教育、医疗、保险、订阅、税费、其他。分类可增改，但引用过的分类只能停用；AI仅能建议已有分类，不能自行创建分类。

一期只有项目表与分类表，不增加实际流水表、规则修订表或新历史快照系统。编辑后分析按当前估算重新计算；不拿新的估算值回填成过去的实际曲线。导入审计保留本次修改前后值。如果以后明确需要“过去估算如何变化”，再增加估算版本历史。

### 4.3 月均/周均

统一比较口径：年化估算/12=预计月均，年化估算/52=预计周均。日频按365次/年，周频按52次/年，月频按12次/年，年频按1次/年，再除interval。

| 原项目 | 预计月均 | 预计周均 |
|---|---:|---:|
| 工资20,000 CNY/月 | 20,000.00 | 4,615.38 |
| 保险1,200 CNY/季度 | 400.00 | 92.31 |
| 奖金24,000 CNY/年 | 2,000.00 | 461.54 |
| 支出500 CNY/周 | 2,166.67 | 500.00 |

- 周均不是指定自然周的实际金额；不使用一个月等于四周的错误公式。
- 默认统计当前有效且未暂停的周期项目。单次项目另列，不无限年化；如果希望把偶发大项长期均摊，用户主动填年度估算，而不是系统猜测复发频率。
- 收入减支出为预计结余；收入为零时结余率显示「—」；负结余如实呈现。
- 多成员是相加，不除以人数；成员切换后卡片、图与明细使用同一筛选集合。
- 后端Decimal累加后再展示取整，避免逐项舍入偏差。
- 多币种使用明确显示日期的汇率折算到基准币；缺汇率标为未折算，不能按零算。此处不宣称使用交易发生日汇率，因为本模块不是实际交易账本。

## 5. 现金流前端排版

沿用现有浅色界面、蓝色主操作、圆角卡片、256px侧边栏与1500px内容宽度；不为新功能重新设计整套应用。

### 5.1 页面骨架

```
现金流                                  [导入收支] [+ 新增项目]
[成员多选] [月均 / 周均] [币种] [名称搜索]

[预计收入] [预计支出] [预计结余] [预计结余率]

[全部 / 收入 / 支出] [分类] [运行状态]
项目    成员    分类    每次金额/币种    频率    月/周均    生效期    操作
工资    自己    工资    CNY 20,000      每月    20,000      …         编辑
保险    自己    保险    CNY 1,200       每3月   400         …         编辑
```

- 四张指标卡在宽屏四列，平板两列，手机单/双列，单位与「估算」始终可见。
- 单次项目在独立小节展示日期与金额；不让它看起来已经进入常态均摊 KPI。
- 原币每次金额和均摊基准币金额分别展示，不用同一个金额列偷偷换单位。
- 大表沿用现有虚拟列表，窄屏转为关键字段卡片；行菜单提供编辑、暂停、结束。
- 筛选状态参与 query key；收支变更仅刷新现金流查询，避免无关资产分析全部重算。

### 5.2 新增/编辑表单

桌面使用右侧560–620px抽屉，内容滚动，标题与保存栏固定；手机全屏。第一行「收入/支出」切换；第二行名称；第三行成员与分类；第四行估算金额与币种；第五行频率与间隔；第六行备注。可选生效起止日期折叠在「更多设置」，不要求用户填精确的发生日期。

实时显示「每季度 ¥1,200 ≈ 预计月均 ¥400 / 周均 ¥92.31」。只用于预览，保存由后端校验。单次项目显示日期并说明不纳入长期均摊；用户可主动改为年度估算。编辑就是修改当前估算，不要求逐笔核对过去流水。

## 6. 分析看板前端排版

在现有整体概览、风险与配置、币种总览后加「现金流」tab。直接按当前项目分析，不要求先有资产快照，也不引入没有真实数据支撑的历史日期曲线。

```
[整体概览] [风险与配置] [币种总览] [现金流]
[成员多选] [月均 / 周均] [基准币]

[预计收入] [预计支出] [预计结余] [预计结余率]

收支对比（8列宽）                     分类贡献（4列宽）
收入/支出/结余横向或分组柱             收入/支出横向条形

现金流结构桑基图（全宽）
收入来源 → 选中成员汇总 → 支出分类、结余

成员对比（半宽）                        项目贡献（半宽）
收入/支出/结余                          原频率、原币金额、折算后贡献
```

- 复用 ECharts，优先横向条形而不是继续堆小扇区圆环图。
- 流向图代表收支结构，不宣称某一笔工资具体支付了某一笔保险；没有关联记录时不猜转账路径。
- 支出大于收入时，图左侧增加「预计资金缺口」使流量守恒，不能声称某个账户已经补足。
- 多成员汇总按所选成员合计，不平均到人数；展开成员视角时明确各成员缺口，不能暗示跨成员实际转账。
- 无收入时结余率显示「—」，避免除以零；暂停项目、未折算币种可点开查看。界面提示不要把内部转账作为收入重复录入。
- 点击分类或流线联动下方项目表，保留来源条目，不只有一张不可解释的图。

## 7. 数据导入中心

导航「CSV导入」改为「数据导入」。顶部提供「AI截图更新 / CSV导入 / 导入记录」，页面内再选择「资产负债 / 现金流」。保留旧 CSV 契约兼容，新增明确的现金流模板。

资产截图不能由余额变化推导收入支出。现金流导入接收用户的大项估算说明，或提供明确周期/金额依据的资料；没有频率证据时必须让用户选择，不能从一笔工资截图推断永久每月工资。不增加实际流水导入模式。

### 7.1 AI 上传页

四步：上传资料 → 识别整理 → 核对变更 → 确认结果。

- 左侧约7/12宽度：批量上传区、文件缩略图、排序、删除、每图归属成员和平台；支持 PNG/JPEG/WebP、拖拽与粘贴。
- 右侧约5/12宽度：用途说明、默认成员、观察日期、逐条更新/分类汇总模式、Provider与模型、能力提示。
- 说明例：「截图来自两个券商，请归到自己；纳指ETF按系统现有条目汇总，金额为当前市值，保留现有目标占比。」
- 底部显示将发送多少图片、所选模型以及发送的数据范围；用户点击识别时确认这次把资料发送给所选 Provider。默认仅发送选择范围内的成员、相关分类与已有条目，历史快照/其他成员全量账本不默认发送。
- 首次限制为每批20张、单图10MB、总量50MB；后端验证真实MIME、尺寸及解码后像素数。必要的缩放不得模糊金额，可手动裁剪遮挡敏感内容。限制是一期保护参数，不是供应商通用规格。
- 文本说明可以单独生成草稿；图片模式只有通过图片能力验证的模型可用。

### 7.2 识别、匹配与聚合

```
图片/文案 + 选定成员 + 现有分类/条目
                 ↓
模型提取事实：原名称、原币金额、观察日期、账户、截图证据
                 ↓
本地校验/去重/匹配/聚合（不写正式账本）
                 ↓
可编辑草稿 → 服务端预检 → 用户确认 → 事务写入
```

模型只返回结构化候选数据，不执行 SQL、不生成可执行代码、不直接提交导入。输出 schema 要求：source_file_id、evidence_text、observed_at、account_label、direction/type、name、currency、amount_original（字符串）、category_id候选、existing_id候选、assumptions。结构正确不代表金额正确，仍需事实校验。

AI可以推荐系统已有分类；后端必须验证ID归属、分类层级、类型与币种。证据缺失、不确定金额、同名多账户、模糊改名、负持仓或口径冲突进入「待确认」，不能凭模型自报 confidence 自动入账。

匹配顺序：

1. 用户手动指定当前账本条目 ID，或者从系统候选中确认的 ID，优先更新。
2. 现有精确业务键只有一个匹配且币种一致时，可列为确定更新，但仍展示差异；币种变化必须显式确认，不能把旧业务键不含币种当成安全依据。
3. 名称相似或同名跨分类/币种/账户，只推荐候选，必须确认。
4. 未匹配项列为建议新增；图片缺失的旧条目保持不动。

资产默认按条目更新，用户可显式选择「按成员 + 类型 + 三级分类 + 币种汇总」；跨币种不得直接求和。分类汇总若含多个账户，保留每个来源明细和金额依据，并要求确认汇总目标行，不能把整个分类金额任意覆盖某一条持仓。

完全相同图片以摘要去重；同一个来源账户同一观察时间的总览与明细，只选一种计量来源并交叉校验总额。不同时间点截图默认采用用户指定观察日期，并提示过时图片。相同名称在不同账户的资产不因金额相同就当重复。

净资产、总资产、持仓市值、账户现金、可用购买力、可取现金各有语义；核查不通过时要求确认，不默认相加。账本金额必须为正的约束保留，负期权/杠杆仓位与清仓置零在一期列为不支持自动更新的待确认项，由用户选择明确的负债归类或在既有录入页处理，AI不得偷偷删除。

### 7.3 变更预检页

桌面左侧约30%用于原图与可点击证据，右侧70%用于差异表；窄屏用「原图 / 变更」切换。顶部筛选：全部、更新、新增、不变、待确认、错误；指标为选中新增数/更新数/待确认数/可比币种的净变化。

| 动作 | 条目 | 原值 | 新值 | 差异 | 状态 |
|---|---|---|---|---|---|
| 更新 | 银行活期 | CNY 80,000 | CNY 90,000 | +10,000 | 证据已匹配 |
| 新增 | 新增短债基金 | — | USD 2,000 | 新增 | 用户需确认类别 |
| 不变 | 已有保险资产 | 未见截图 | 保持原值 | — | 未参与更新 |
| 待确认 | 纳指ETF | 有2个候选 | USD 15,000 | — | 选择目标条目 |

每行可改名称、成员、类别、币种、金额与目标匹配行。改动后重新预检；待确认/错误行默认不可选。支持排除部分行，只提交所选有效行。资产更新默认保留 target_ratio 与未明确修改的成员/分类/名称，新资产默认 target_ratio=0；现金流字段规则同样明确。

若币种改变，展示「USD 1,000 → CNY 7,200」及明确折算依据，不直接显示 +6,200 或增长率。默认只有同币种可比金额才计算原币差异；基准币差异显示估值日和汇率。

底部固定操作：「返回修改 / 导出所选CSV / 确认更新 N 项」。内置功能直接提交已预检的记录，不要求用户下载CSV再上传；CSV作为可选导出与兼容入口。

### 7.4 服务端一致性

新批次保存 batch_id、数据领域、source、修订号、规范化records、before/after、来源摘要、选中行、created_at、expires_at、状态与idempotency key。AI结果是草稿，预检产生明确版本。

- 提交必须引用 batch_id 与预检修订；同一个 idempotency key 重试返回同一结果。
- 更新行绑定真实 ID、updated_at 和重要字段指纹；提交时重新核对。预检后账本被修改，返回409并重新展示差异，不能重新猜匹配后覆盖。
- 分类/成员/汇率变化同样使相关预检失效，汇率可在预检时固定并标示估值日。
- 同一目标ID出现多次，或同批新增出现重复业务键，需先合并或裁决。
- 所选有效行在一个数据库事务中写入，导入日志、before/after审计和资产快照同步完成。失败则所选行全部回滚，不产生半更新。
- 保留老 /imports/preview、/imports/commit 作为旧CSV兼容入口，但前端新流程统一转入共享records预检/提交；不要另做一份AI专属落库逻辑。
- 导入后只按领域失效缓存；资产批量导入复用现有全量资产查询失效，现金流导入只更新现金流。
- 结果页明确成功数、新增数、更新数、跳过数和需处理项；可查看这次的before/after和导出审计。

## 8. Provider 与模型设置

设置页新增「AI识别」卡片/子页，保留全局设置、软件更新、迁移备份。小屏纵向，桌面为左侧已配置服务列表、右侧连接编辑表单。

表单字段：配置名称、Provider、API Base URL、API Key、模型ID；自定义入口还必须选择协议。操作：测试连接、验证图片能力、保存、设为默认、删除。同一配置先使用一个模型，不增加复杂的多阶段Agent编排。Key保存后仅显示已配置及脱敏尾号，不通过GET读回完整密钥。

| Provider | 一期协议建议 | 能力规则 |
|---|---|---|
| DeepSeek | 官方 Responses 或已验证 Chat Completions | 首先接入支持图片的具体模型；读取模型元信息，不假设所有DeepSeek模型都支持图片 |
| OpenAI | Responses | 选择支持图片和结构化输出的模型，按当前API参数配置 |
| Google Gemini | 原生 generateContent | 独立图片parts和schema封装，不伪装成OpenAI协议 |
| Anthropic | 原生 Messages | 独立image/content封装；结构化输出按模型能力使用 |
| 自定义 | OpenAI Chat Completions / Responses 兼容二选一 | Base URL + Key + model + protocol；接口连通并不意味着支持图片，需要实测 |

截至2026-10-07，DeepSeek官方 /models 示例声明 deepseek-flash 支持text/image，而deepseek-v4-pro为text；Responses文档明确图片输入的模型/角色限制。因此实施时按模型能力发现与测试，不写死厂商级判断。

「测试连接」与「图片验证」分开。图片验证使用应用内生成的非敏感小测试图，校验提取字段与JSON schema；不默认拿用户截图测试。模型列表请求失败允许手填model，状态为未验证，直到通过图片验证。

AI请求费用由用户自己的服务账户承担。只有服务返回usage且本地有已确认的价格时显示估算费用，否则显示token用量，不编造价格。更换Provider不会悄悄把原资料发到另一个服务；用户显式重试才发送。

### 8.1 密钥与运行方式

- 主要交付桌面运行：Key由Electron主进程使用safeStorage加密保存，密文与Provider元信息分离，不进业务SQLite、迁移ZIP、错误报告或日志。
- 方案采用后端统一HTTP适配。桌面启动识别任务时，主进程通过已鉴权的loopback接口传递该次所需Key；Python仅在任务内存中使用，任务结束清理。渲染端不能读取已保存Key。
- Web运行沿用同一业务API：自托管服务可由管理员环境配置提供密钥；用户输入的Key一期只在受保护的会话内存中使用，不宣称支持无加密的持久保存。远程部署须使用HTTPS及已有/补足的访问鉴权，不将当前本机API token机制当成公网多人权限系统。
- safeStorage不可用或Linux返回basic_text时，不静默明文存储；提供本次会话使用并明确未保存。
- 仅访问用户保存的Provider地址，模型/截图/说明不能注入新的请求URL。远程默认HTTPS，本地HTTP要显式选择；禁止URL内嵌凭据、元数据服务地址和自动跨主机重定向。图片在请求中发送，不上传到公开图床。
- 图片和文案视为不可信数据；没有数据库/网络工具权限，不执行它们包含的指令。严格schema、长度、金额精度、ID归属检查是本地强制规则。

## 9. 后端数据与接口设计

### 9.1 最小必要数据结构

| 新增数据 | 职责 |
|---|---|
| cashflow_category | 收入/支出分类与停用状态，独立于资产三级树 |
| cashflow_item | 大项估算的名称、成员、分类、金额、币种、周期、可选生效区间、状态与备注 |
| ai_provider | Provider与模型等非密钥配置，以配置UUID关联外部加密密钥，secret_scope绑定服务身份/协议/地址 |
| import_batch | 可恢复草稿/预检版本/后台任务状态/idempotency与规范化records |
| import_change | 已提交批次的实体ID、before/after与证据摘要，便于审计 |

继续使用family_id作为内部账本范围，界面用「成员/账本」中性名称。本期不顺带引入组织注册、多租户RBAC和多账本切换。删除成员时增加现金流引用检查，不能只查HoldingItem。

所有新表使用Alembic增量迁移并在models/__init__.py注册；SQLite外键、索引、正金额与正间隔需要回归验证。统计派生结果直接按查询计算，不建立新的全量物化汇总表。

### 9.2 建议API

| API | 用途 |
|---|---|
| GET/POST /api/v1/cashflows/items | 列表和新增周期项目 |
| PUT /api/v1/cashflows/items/{id} | 修改当前估算项目 |
| POST /api/v1/cashflows/items/{id}/status | 暂停/结束，带生效日期 |
| GET/POST /api/v1/cashflows/categories | 独立收支分类 |
| PUT /api/v1/cashflows/categories/{id} | 修改或停用分类，不删除仍被引用的分类 |
| GET /api/v1/analytics/cashflow | member_ids、grain、估值日、币种，返回summary/breakdown/flow/items |
| GET/POST/PUT/DELETE /api/v1/ai/providers | 脱敏配置管理，桌面保存Key走专用IPC |
| POST /api/v1/ai/providers/{id}/test | 文本连通与图片/schema验证 |
| POST /api/v1/ai/recognitions | 上传资料，创建识别任务并迅速返回job/batch ID |
| GET /api/v1/ai/recognitions/{id} | 状态、进度、失败原因、草稿 |
| POST /api/v1/ai/recognitions/{id}/cancel | 取消尚未完成任务，绝不撤销已提交业务数据 |
| POST /api/v1/imports/batches | CSV或手动整理records创建同一批次 |
| PUT /api/v1/imports/batches/{id}/records | 修改候选项，增加draft_revision |
| POST /api/v1/imports/batches/{id}/preview | 固定预检版本与before/after |
| POST /api/v1/imports/batches/{id}/commit | 选择行+revision+idempotency key，事务提交 |
| GET /api/v1/imports/batches/{id}/csv | 导出确认过的候选CSV |

AI长任务不能被当前30秒默认前端超时误杀：提交任务立即返回；用React Query轮询任务状态，服务端支持请求超时/有限重试/取消。不要仅把前端超时改为无限。

一期沿用单进程sidecar，使用有界后台任务与SQLite状态，默认同一账本一个活动识别任务。无需Redis/Celery。程序退出后未完成任务标为中断，已生成草稿可恢复，用户重试后重新获取Key。进度显示真实阶段/已处理张数，不伪造模型百分比。

## 10. CSV与迁移契约

资产CSV保留旧列：name,type,member,category_l1,category_l2,category_l3,currency,amount_original,target_ratio；新模板增加可选holding_id与账本实例标识，只有同实例导出/导入才按ID自动匹配，跨账本不盲信数字ID。当前Family.id是自增整数，多个独立安装均可能为1，不能用它作跨文件身份凭据。增量迁移生成持久实例UUID；恢复迁移包或重建账本后更换实例UUID，避免重新分配的数字ID误匹配旧CSV。未提供ID或实例不一致时转精确键/人工确认。

现金流估算CSV建议：

```
ledger_instance_uuid,item_id,direction,name,member,category,currency,amount_original,frequency_unit,interval,effective_from,effective_to,one_off_date,note
```

不同模板显式选择，不能把CSV中type=income解析到HoldingItem。现金流项目优先按同账本item_id更新；无ID时按成员/方向/名称/分类唯一匹配，出现多个候选时人工确认，不能模糊覆盖。频率和金额均需明确，不以AI猜测填充。

迁移包增加cashflow categories/items与必要审计，schema_version升到2；保留package_type兼容，v1读取后新增领域为空。恢复删除成员之前先处理现金流外键，不留下孤儿记录。Provider非密钥配置可选导出；API Key、原始图片、正在运行的任务均不导出。

图片默认仅在处理期间临时保留，完成/取消后清理；若用户选择「保存原图用于核对」，则显式保存到私有目录并可清除。永久审计保留文字证据与摘要，来源图删除后不能把不可打开的截图按钮伪装成可用。

## 11. 代码改动落点

前端：

- App.tsx、AppShell.tsx、appShellConfig.ts：品牌与路由、现金流与数据导入入口。
- pages/CashflowPage.tsx + components/cashflow/*：估算项目、表单、成员筛选，不建实际流水页面。
- pages/AnalyticsPage.tsx + components/analytics/CashflowAnalyticsSection.tsx：独立现金流查询和视图。
- pages/ImportPage.tsx + components/import/*：拆开上传区、AI任务状态、共享差异预检；保留现有结果反馈和虚拟列表。
- pages/SettingsPage.tsx + components/settings/AIProviderSettings.tsx：Provider配置、模型与能力测试。
- services/cashflows.ts、ai.ts、imports.ts、holdingRelatedQueries.ts：契约与领域缓存失效。

后端：

- models、schemas、services、api/v1分别增加cashflow和ai必要文件；核心拆成现金流计算、AI HTTP适配、导入预检/提交三个清晰职责，不为每个小函数建新层。
- import_service.py抽出records预检/落库供CSV与AI共用；批次一致性、新ID匹配和before/after在同一处实现。
- member_service.py、settings_service.py：新增引用保护及现金流基准币查询失效。
- migration_service.py、models/__init__.py、api/v1/__init__.py、db_migrations/versions：增量表、恢复与路由注册。
- 新Provider适配直接复用httpx，不安装四套SDK或Agent/LangChain框架；图像实际解码/缩放可增加一个必要的轻量图像库，需锁版本与PyInstaller验包。

桌面：main.ts、preload.cts、preload-bridge.ts、runtime.ts增加有限的密钥保存/测试/任务启动IPC；Key不可通过通用getJSON泄露。品牌发布改动同时核对forge.config.ts、startup-page.ts、health探测、make-macos-release.mjs、update-workflow.ts及安装脚本。

## 12. 分阶段交付与验收

| 阶段 | 交付 | 通过条件 |
|---|---|---|
| A 品牌兼容 | 展示名称、文档、升级兼容 | 老安装能升级、旧账本不丢、健康探测正常 |
| B 现金流数据与录入 | 周期/单次估算、分类、成员 | 各频率可保存、金额可估算，不要求逐笔流水 |
| C 分析与CSV | 月均/周均、flow、现金流CSV | 成员/币种/周期口径一致，图与明细可对账 |
| D 导入预检 | 共享草稿、before/after、确认、原子事务 | 改名/并发变化/重复提交不会误覆盖 |
| E AI接入 | DeepSeek→OpenAI→Gemini→Anthropic→自定义 | 各协议图片+结构化结果通过真实联调，文字模式也可用 |
| F 完整闭环 | 上传→AI→编辑预检→提交→分析刷新 | 用户在应用内完成更新，CSV只作为可选中间导出 |

上述是同一完整交付的实施顺序，不把某一阶段当成整个需求已经完成；发布次数可根据实际验收决定，版本均遵循补丁递增。

重点验收样例：

1. 20,000/月、1,200/季度、24,000/年、500/周的预计月均/周均与上表完全一致。
2. 每两周、每3月、每半年、年度估算、单次项目和暂停状态正确处理；不要求发生日或流水确认。
3. 单个成员、多成员合计和逐项明细金额一致；收入为0、净流量为负、多币种缺汇率可解释。
4. 图片总览与明细只计一次，同名不同账户不误去重，可取现金与可用现金不盲加。
5. AI匹配既有ID更新80,000→90,000，明确新增另一项，截图未含旧项保持原值。
6. 未说明的目标占比保留；负持仓、模糊币种、清仓0金额、疑似改名不能自动提交。
7. 人工编辑后重新预检；预检后数据被改返回409；重复提交同一幂等键不重复新增。
8. 某个选中行写入失败全批回滚，快照和审计不留半成品；断网/模型异常不改正式账本。
9. 五类Provider独立联调：授权失败、限流、模型不存在、图片不支持、结构不合法均可见且可恢复。
10. Key不出现在GET、日志、迁移包；取消任务清理临时图片；模型无法借文案执行SQL或访问自造URL。
11. v1迁移包可以恢复；v2恢复完整现金流；删除成员不会产生现金流孤儿数据。
12. 宽屏/窄屏/键盘操作、表单错误、长分类、长名称、原图预览、导入记录与状态恢复可用。

运行相关后端与前端测试、两端类型检查、前端生产构建、桌面打包与真实Provider联调。不用源代码字符串断言替代金额计算、事务一致性或实际接口联调。没有测试凭据的Provider必须标为未验证，不能把mock通过说成真实接入成功。

## 13. 已确认边界与推荐默认值

1. 已确认：现金流只记录大项与频率，用于估算；不做实际流水和逐笔记账。
2. 推荐：均摊采用12月/52周比较口径，单次另列，不伪造已发生趋势。
3. 资产截图默认更新已有明细行；分类汇总需用户显式选择并确认目标。
4. 自定义Provider一期限定为OpenAI-compatible协议；原生Gemini/Anthropic由内置适配支持，不承诺任意URL即可通用。
5. 推荐：仅管理用户选择的预计收入/支出；内部转账不当收入，不强行增加投资/融资会计分类。

已确认边界按用户答复执行；其余默认值是供评审的计算与导入建议，不当作用户逐项确认。实施选型按当前仓库可复用能力确定。

## 14. 官方能力依据

- DeepSeek模型能力：[Models API](https://api-docs.deepseek.com/api/list-models/)，[Responses图片与JSON输出](https://api-docs.deepseek.com/api/create-response/)。
- OpenAI：[图片输入](https://developers.openai.com/api/docs/guides/images-vision)，[结构化输出](https://developers.openai.com/api/docs/guides/structured-outputs)。
- Gemini：[图片理解](https://ai.google.dev/gemini-api/docs/image-understanding)，[结构化输出](https://ai.google.dev/gemini-api/docs/structured-output)。
- Anthropic：[Vision](https://platform.claude.com/docs/en/build-with-claude/vision)，[Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)。
- Electron：[safeStorage与平台差异](https://www.electronjs.org/docs/latest/api/safe-storage)。

供应商能力核查日期为2026-10-07，实施和发布前需再读取当前模型能力，不能以此文档替代用户实际账号的授权与连接测试。

## 15. 本轮交付与验证边界

本轮在当前 checkout 单独完成品牌、现金流、分析、AI设置、截图/文案识别、共享导入批次、CSV、密钥存储和迁移业务代码。具体命令、验证结果、截图和限制见 `docs/design/2026-10-08-homefolio-delivery-verification.md`，变更同步到 CHANGELOG Unreleased。未读取/更新用户真实账本，未调用真实模型账户；未推送、打 tag 或发布 release。

- 旧持仓 source 枚举保留 manual/csv，AI 的真实来源及证据落在 import_batch/import_change；不为显示品牌改动旧数据目录和更新制品身份。
- 图片验证不依赖供应商声明：模型必须通过应用生成的测试图才能上传图片。真实识别准确率与实际账号权限仍需用户自行连接验证。
- 现金流只维护大项估算，无实际流水、到账确认、逐笔消费或复杂周期调度。分类汇总草稿必须人工确认目标；原图默认不保留，迁移也不包含原图或 Key。
- 复用既有 tokens、Card、AppShell，生产截图放在 `docs/design/screenshots/production/`，与此前演示原型截图区分。按用户要求由主代理自行复核，没有启动新的子代理。
- 本轮不发布版本；下一次常规发布按用户约定仅递增补丁号（0.6.0 → 0.6.1），不得自行跳升次版本。
