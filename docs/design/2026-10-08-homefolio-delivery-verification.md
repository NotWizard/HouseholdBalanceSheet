# HomeFolio 本地交付验收

验收日期：2026-10-08，2026-10-09完成最终收尾。当前 checkout 实现，无新 worktree、无子代理。真实用户账本未读取或修改；所有业务验收使用临时 SQLite 和模拟资料。

## 实现与验收

- 品牌：家底儿 / HomeFolio；保留 bundle ID、旧账本路径、.app 文件名与更新资产身份。
- 现金流：大项估算 CRUD、分类管理、频率/有效期/状态、成员过滤、单次项目单列。固定365天/52周/12月估算，不增加实际流水。
- 分析：月均/周均、收入/支出/结余、分类贡献、成员比较、完整项目明细与守恒流向；超过12个收入源明确合并为“其他”，明细仍完整。缺失汇率不按零处理，折算与资产模块一致为原币金额除以汇率。
- 导入：CSV、图片与文案共用持久草稿，before/after/差额、候选目标、币种/口径确认、逐行编辑与勾选、选中 CSV 导出、一次事务写入、幂等与409并发冲突、逐行审计。未出现/未选的旧行不变，AI不直接改账。
- AI：5类 provider / 4类 HTTP 协议，模型发现，非敏感图片验证，来源证据，模型与 token 用量；不猜费用。图片类型/大小/像素数实际校验，响应容量及耗时有界，来源图片可选择保留并清除。
- 密钥：OS安全存储加密；不支持安全存储时会话内存回退。Web只留会话内存；服务地址/协议绑定，环境密钥只发往对应地址。Renderer没有明文回读接口，API校验响应不含敏感输入。
- 迁移：v2包含现金流、草稿和审计，可选非敏感AI配置；无原图/Key，恢复生成新账本实例UUID。v1兼容。非法新域在覆盖写入前校验。

## 可重复检查

```sh
.venv/bin/python -m pytest backend/tests -q
cd frontend
PATH=/opt/homebrew/opt/node@22/bin:$PATH node --test --test-reporter=spec tests/*.test.ts
PATH=/opt/homebrew/opt/node@22/bin:$PATH npm run build
cd ..
PATH=/opt/homebrew/opt/node@22/bin:$PATH node --test --test-reporter=spec desktop/tests/*.test.ts
PATH=/opt/homebrew/opt/node@22/bin:$PATH npm --prefix desktop run build
desktop/node_modules/.bin/electron desktop/tests/ai-key-vault.native-smoke.cjs
```

本机 Node22 路径仅用于记录验证环境，不写入产品构建配置。CI已使用Node22 LTS。Python为本机3.14；CI的Python3.12本轮未远程运行。

- 后端：150项通过（含迁移、汇率方向、目标占比保留、选择性提交、幂等、冲突/回滚、供应商协议、凭据绑定、接收方配置检查、异常响应、超时和HTTP识别闭环）。
- 前端：110项通过，TypeScript/Vite生产构建通过；导入授权随服务、模型、领域或成员范围变化失效。
- 桌面：145项通过，TypeScript实际emit构建通过；CSP仅增加本地blob图像，不开放blob脚本。
- 原生加密冒烟：Electron safeStorage 返回 `encrypted`，测试Key可解密、地址变化不可回读，文件不含测试Key明文。测试使用独立临时userData，不修改真实密钥。
- PyInstaller arm64 构建及独立临时数据库启动成功；HTTP `/health`、现金流新端点可用。
- Electron Forge arm64 应用包使用Node22构建；Node26下曾在解压阶段提前退出且未生成包，不能把该次exit0当作成功。
- 应用包复用现有发布脚本做本地ad-hoc签名，`codesign`验证及framework相对symlink检查通过。包内CFBundleDisplayName/Executable为「家底儿 HomeFolio」，bundle ID仍为`com.householdbalancesheet.desktop`。独立临时userData启动后端，health正常、schema到新head、16个收支分类、0条真实持仓。

## 界面路径与证据

隔离账本 `/tmp/homefolio-delivery-20261007/app.db`，服务 `127.0.0.1:49765`；模拟服务 `127.0.0.1:49766`。测试配置与资料均标识“测试/模拟”，不调用第三方。

1. 界面创建“测试成员”，CSV上传3项后预检并提交：月均收入20,000、支出6,500、结余13,500；年度保险6,000均摊为月500。
2. 界面新增12,000/每3月的季度奖金，周均收入5,538.46、支出1,500、结余4,038.46；月均收入24,000。
3. 配置本机模拟服务、发现模型、保存、验证测试图，上传非敏感PNG生成资产草稿；识别金额18,000人工改为18,500，设置目标占比50%并确认提交。保留原图能在重启后从记录恢复核对。
4. 375px窄屏检查现金流、分析与抽屉：无页面横向溢出；流向图/导入表格使用容器内横向滚动。Escape关闭后焦点回到“新增项目”。
5. 生产截图在 [screenshots/production](screenshots/production/)，原型HTML及旧演示截图仍作为此前设计材料保留，不替代真实业务验收。

## 明确限制

未提供真实供应商Key，本轮不代表真实模型准确率、账号图片权限或额度验证。未跑远程CI、Intel包、Developer ID签名/公证、自动更新安装或完整屏幕阅读器验收；本地ad-hoc arm64包不是正式release。最后一次桌面GUI复核因Mac锁屏未完成，不尝试自动绕过解锁。浏览器实际界面与原生启动/密钥检查分别记录，不混同为全部原生界面验收。构建保留既有ECharts大chunk与Browserslist过期警告，不趁本功能更换依赖或重构图表。

一个本机识别任务同时运行；取消保证草稿不入账，但已发出的请求可能等待超时才释放通道。草稿有效期7天，CSV单批5000行，模型输出最多1000候选；导入日志页面明确显示最近100批次。原图保留为私有本地文件，不是端到端加密附件；敏感资料不需要后续核对时建议使用默认“不保留”。

变更未发布。正常下一版只递增为0.6.1；push、tag和release不在本轮执行范围。
