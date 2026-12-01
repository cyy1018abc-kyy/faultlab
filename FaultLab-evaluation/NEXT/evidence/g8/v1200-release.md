# v1.20.0 发布验收记录（G7→G8 — 2026-12-01，CHG-20261201-01）

> **门禁**：G2b（`TL001_V2_G2B_SPEC_APPROVED` v1.0，CHG-20261130-01）→ 第二批执行设计 v1（CHG-20261130-02）→
> 证据包导入修复（CHG-20261130-03）→ 实现符合性审查（`evidence/g2b/TLV2_IMPL_CONFORMANCE.md`）→ G7 → G8。
> **性质**：内部一致性与可复核性证据；**不是模型验证**；TL-001 droop 轨声明：行为与数值集总参数演示模型（未经实验/硬件验证）。
> **验收环境**：Linux x86_64 云端开发容器（GCC 13.3.0 / glibc 2.39 / Node v22.23.5 / Python 3.13.18）。
> **验收日期**：2026-12-01 · 记录人：Lead Agent（云端会话 claude/stoic-hamilton-bd09x8）。

## 1. 门禁全表

| # | 检查项 | 结果 |
|---|---|---|
| 1 | `python tools/build.py` ×2 幂等 | **exit 0 ×2**——FaultLab.html **1876.8 KiB**（css=10 js=38；两次 sha256 同 `9ad385cc…`） |
| 2 | `node tools/run-g2.mjs` ×2 独立 | **均 40/40 PASS exit 0**（107,832 / 108,470 ms）——第 38 步 engine-tl（v1 + v2 判据）、第 40 步 gt_tl_joint parity（v1 + v2 判据）实跑 PASS |
| 2b | e2e / file-smoke（run-g2 内）/ ui-walkthrough（发布轮单独执行） | e2e **96/0**；file-smoke **100/0**（含 E-19 教学页 9 路径）；ui-walkthrough **74/74**（Chrome 158） |
| 3 | gt_tl_joint parity（linux64） | **v1 0.0**（8 Run × 29 列 139,432 值逐位相同）+ **v2 droop 0.0**（9 Run × 29 列 156,861 值逐位相同）；门均 1e-9；FMU 包不重钉 |
| 4 | verify_golden 逐模型 ×16 + 默认十一 | **17 次调用全 exit 0**（`gt_tl_joint_droop` 50/50） |
| 5 | v2 oracle 自检 | GLJ-1…12 **12/12 pass**（GLJ-6 状态通道 2.38e-3 / 门 0.05；指令域 0.103 / 门 1.5——R-C-01 后） |
| 6 | copy-guard | **PASS 43 patterns 0 命中** |
| 7 | I-11 发布门（legacy / gt 对 v1.17.0 `5545892` 现行基线；tl 对第二批前 `b2f5dc4` 基线） | **legacy 12/12 · 36/36、gt 46/46 · 138/138、tl 9/9 · 27/27** 逐位一致——本版零既有 Run 哈希扰动 |
| 8 | 单元测试 25 文件 | 全部通过（engine-tl 1107、bundle 501、scenario 500、teaching 311、schema 333、core 11368 …） |
| 9 | 既有 17 golden 字节冻结 | **零触碰**（`git status data/golden/` 仅新增 `gt_tl_joint_v2.json` + 侧车） |
| 10 | 符合性审查 | 独立子 agent **PASS-WITH-CONDITIONS(3)**（BLOCKER 0 / MAJOR 0）——条件 R-C-01/02/03 已处置（§2 项 7） |

## 2. 交付清单（v1.20.0）

1. **C-4 下垂调速器轨**：TL-001 轨键 `governor_model ∈ {integral（缺省）, droop}`；droop = 下垂 + 一阶滞后
   （K_D 7.5 kW_eq/Hz、T_g 0.5 s、u_ref 25）；integral 路径逐字不变；条件投影（仅 TL ∧ droop 入 config_hash）、默认不盖章、
   非 TL 不新增拒收；场景 EVENT_KEYS +1（显式键条件式）；证据包 tracks 往返；compareRuns additive `governor-model` 检查。
2. **C-5 `line_trip`**：双回线单回无故障永久跳闸（p_elec_scale = 1/2）——零参数族、仅 droop 轨、排在 line_fault 后、拒收 t_clear_s。
3. **golden `gt_tl_joint_v2`**（droop 轨 9 Run × 30 列；独立 oracle `tools/oracle/gt_tl_joint_v2_oracle.py`；verify `gt_tl_joint_droop`；
   supersedes 字串指 v1——v1 继续为 integral 轨参照）；FMU host 壳 `--governor droop` + parity v2；run-g2 第 38 / 40 步判据扩展（步数 40 不变）。
4. **C-3 TL droop 轨升 approved**：scope `approved_tl`（droop ∧ 六族 × 两模式 ∧ 负载 20 / 30 kW ∧ SOC 60 ∧ 无噪声——R-B2-07 用户确认）；
   UI 起手配置 `presetConfig`（TL 显式 droop；defaultConfig 零改）；首页徽章「已验收（droop 轨）」；按轨 UI 文本（level / summary / tagline /
   questions / 故障 / 信号公式 / 部件 / 模型抽屉 / 因果卡）；场景页调速器轨编辑器 + TL 样例。
5. **S-3 教学路径 `path-tl-001`**（droop 主线五步；第⑤步 3 事件全显式 droop、全 approved_tl；积分轨 F-1 仅旁注）。
6. **证据包导入修复 D-1…D-7**（CHG-20261130-03；DATA_CONTRACT_SPEC 附录 B）：七系统全族往返 68/68；第三方校验器 PV / WT 误报修复。
7. **符合性审查处置**：R-C-01（GLJ-6 eta 归指令域，golden 重 emit——序列不变）、R-C-02（droop 因果 / 模型文本按轨替换）、
   R-C-03（R-B2-07 裁定行）、R-C-04（UI 基准复用比对轨键）、R-C-05（推断不了的轨键写警告）、R-C-07（line_trip 拒收 t_clear_s）、
   R-C-10（GLJ-12 角点门 1.2 Hz）；R-C-06 → ROADMAP C-9。
8. **文档**：FAULT_CATALOG v1.10（§9 line_trip 行 + droop 注记，既有行不改）；V1_FACES §24 v1.20.0 行；V312 §13（parity v2 + manifest
   文字局限）/ §14（golden 6）；ROADMAP §1/§2（C-3/C-4/C-5 完成，C-8/C-9 候选）；README 当前版本段；APP_VERSION **1.20.0**。

## 3. 未随本版发布（显式登记）

| 项 | 处置 |
|---|---|
| TL 联合包 win64 dll（C-1） | 维持待用户 Windows 工具链；Windows 上 run-g2 第 40 步记 SKIP（v1 / v2 判据同） |
| TL 跨轨教学路径 integral vs droop（C-8） | ROADMAP 候选（Q-B2-6(b) 未采纳） |
| 导入侧 config_hash 一致性复核（C-9） | ROADMAP 候选（符合性审查 R-C-06） |
| 场景层 TL actuator t_clear_s（R-C-11） | 既有行为，未触及 |
| droop 包内 model_manifest 文本描述 integral 轨 | 已知局限（manifest 只取 model 九字段——electrochem 先例；规格 §5） |

## 4. additive 三不承诺兑现

五类哈希既有输入零变化（I-11 三套全等，含缺省 ≡ 显式 integral 孪生）；既有 17 golden 字节零触碰；既有 40 步判据零翻转
（第 38 / 40 步为判据扩展：v1 判据保留 + v2 判据新增）。版本判定 **MINOR**（新键 + 新族 + 新 golden——V1_FACES §3.1）。

## 5. 发布定位

FaultLab v1.20.0 = additive minor——TL-001 下垂调速器轨（F-1 在 droop 轨消除）+ 单回跳闸新族 + droop 轨升 approved + TL 教学路径
+ 证据包导入往返修复；产品面 = 18 golden + 16 verify_golden 注册行 + run-g2 40 步 + 43 patterns / 1876.8 KiB；FMU 包 4 个（不变）。

**文件结束**（2026-12-01）。
