# V1200_WAVE_DESIGN — v1.20 波设计（v1 批准——TL 联合轨 v2 规格 + C-6 参考 agent；两批）

> **性质**：阶段设计文档（Lead 起草，2026-11-28）——v1.19.x 治理波收口（d1fbeb1）后首波。
> **状态**：**v1 批准（CHG-20261128-03）**——用户 2026-11-28 指令「以文档为准，我想将候选项中的产品线 C-3 到 C-6 作为下一次任务的实施对象」→
> 「采纳 S-1 到 S-3，拆分成两波两批次；进入方案设计」→ 第一轮「1.同意；2.同意；3.同意；4.同意使用；5.同意」。
> **输入**：`NEXT/ROADMAP.md` §2（C-3…C-6）｜ TL001_FMU_G2B_SPEC_APPROVED v1.0 ｜ CHG-20261125-02 / 20261126-01（F-1）｜
> eval-session-003 归档。

---

## 0. 范围裁定（2026-11-28）

| # | 项 | 裁定 |
|---|---|---|
| R0-1 | 实施对象 | ROADMAP §2 **C-3**（TL-001 升 approved）/ **C-4**（联合模式下垂调速器）/ **C-5**（线路故障新族）/ **C-6**（GT 参考 agent + 新盲包内部场次）——C-6 按 ROADMAP 属运营线 |
| R0-2 | 补充项 | **S-1** C-4 + C-5 合为一份 G2b 规格（「TL 联合轨 v2」——一轮评审/批准、一次 golden 换代）；**S-2** C-5 先定义（推荐「双回线单回跳闸」，列 Q 点）；**S-3** TL-001 教学路径（随 C-3）。S-4（TL 入 L2 盲测池）不采纳 |
| R0-3 | 批次 | **两波两批**：第一批 = v2 联合规格（C-4+C-5）草案 → 评审 → 批准 + C-6；第二批 = v2 规格实现 + C-3 升 approved + S-3 教学路径 |
| R0-4 | 依赖序 | C-4 → C-5 → C-3（升 approved 前先消除 F-1 并定下族集）；C-6 独立 |

## 1. 第一轮裁定（2026-11-28）——v2 联合规格技术方向（规格草案按此起草，参数值留批准轮）

**实读依据**：v1 golden `joint_sensor_drift` u_end 1.205 / P_gen_end −5.123 kW（F-1）；其余 Run governor 终值 ≈25；
`joint_line_fault` 末 10 s δ 峰峰 0.0000——电池下垂 P_bat = 5 − 24·(f−50) 已为转子提供阻尼（无需 D 项）；
规格恒等式 u_end = 25 − (δ_end−δ₀)/π ⇒ 积分调速器在联合模式下等价于功角反馈（F-1 成因）。

| # | 裁定点 | 裁定 |
|---|---|---|
| R1-1 | C-4 调速器形态 | **(a) 按线路状态切换**：线路接通 ⇒ 纯下垂 `u = clamp(u_ref − K_d·(f_gov − 50), 0, 40)`（瞬时，与电池下垂建模口径一致）；`line_open` ⇒ 保留积分（等时孤网——GLJ-5 standalone ≡ gt001_v3 守卫不变）。推荐参数 R = 5%、K_d = 25/(0.05×50) = 10 kW/Hz（批准轮定值）。governor 归 host ⇒ **C 内核 / FMU 包零改动** |
| R1-2 | C-5 新族定义 | **双回线单回跳闸**（族 `line_trip`）：X_line = 3.2 Ω 重新解释为两回 6.4 Ω 并联等值（数值不变，规格登记）；t = 20 s 一回永久跳开 ⇒ `p_elec_scale = 0.5`（现有输入——**内核零改动**）；**1 个 Run** `joint_line_trip`（出口基线 demand = 20：P_max 50→25 kW，δ 11.5°→≈23.6°） |
| R1-3 | golden / oracle / 已发布面 | 新 golden **`gt_tl_joint_v2`**（supersedes v1；9 Run = v1 八局按新调速器重出 + joint_line_trip）；**新 oracle 文件**（v1 oracle 受 V-03 源哈希锚定，零改动）；v1 golden / oracle / verify 注册冻结保留（mg001_v1→v2 先例）；第二批切换引擎 / engine-tl.test / host 壳 / parity 参照至 v2；**FMU 不重钉** |
| R1-4 | 双路评审 | **(a) 两个独立子 agent**（A 线物理/架构、B 线治理/八面——互不可见）；Lead 逐条处置；用户明确同意使用子 agent |
| R1-5 | C-6 与版本 | `tools/arena-ref-agent.mjs`（内部参考 agent）：幅值通道入切片 + 兜底、actuator 须正证据（valve_meas 与 valve_cmd 背离）；新 GT 盲包内部场次 `eval-session-004-internal`；session-003 原样保留。**第一批不切产品版本**（规格文档 + tools/ 开发工具，不进 FaultLab.html）；**第二批发布 v1.20.0（MINOR）** |

## 2. 第一批执行规格（串行，各段独立提交）

```text
B1-1 规格草案 NEXT/TL001_V2_G2B_SPEC_DRAFT.md v0.1（体例同 TL001_FMU_G2B_SPEC_APPROVED：§0 边界 / §1 调速器
     切换形态与参数表 / §2 line_trip 族与 Run 矩阵（9 Run）/ §3 锚点与包络（oracle 预演实测值，非预填）/
     §4 golden 计划（v2 新 id + 新 oracle 文件 + v1 冻结）/ §5 八面影响 / §6 排期 / §7 红线自查 / Q 点全候选 /
     用户裁定留白章）——**起草时以临时脚本预演关键 Run（scratchpad，不入库）给出实测锚点**
B1-2 双路独立评审：子 agent A（物理/架构）+ 子 agent B（治理/八面），互不可见；评审记录入
     NEXT/evidence/g2b/TLV2_G2B_REVIEW_A.md / _B.md；Lead 逐条处置 → v0.2（必要时再审一轮）
B1-3 用户批准轮：提交 Q 点清单与评审结论 → 用户裁定 → 规格更名 APPROVED v1.0（第一批终点；第二批据此实现）
B1-4 C-6：arena-ref-agent.mjs（**先提交冻结 agent 代码，再生成新盲包**——见纪律）→ eval-session-004-internal
     （GT-001 L2，新种子）→ 评分 + score_hash 双次重放 → 归档 evidence/g10/eval-session-004-internal/
B1-5 收口：ROADMAP §2 更新 + 短 CHG
```

**C-6 评测纪律**（防自我拟合）：agent 改动以 session-003 已公开的失效模式为依据；**agent 代码先提交冻结（记提交
哈希），之后才生成新盲包**；新盲包 reveal 在评分前不读取；结果如实登记，标注「内部参考 agent，非第三方」。

**第一批门禁**：规格与评审为文档面；C-6 = arena 协议机检全过（L2 verify / score_hash 双次一致）+ copy-guard +
run-g2 全量（确认 tools/ 新文件零回归）。零产品代码、零 golden。

## 3. 第二批概要（规格批准后另行开工——届时以 APPROVED 规格为准细化）

v2 新 oracle + `gt_tl_joint_v2` emit + verify 注册 → 引擎 simulateTL001 调速器切换 + `line_trip` 族（SystemDef /
FAULT_CATALOG）→ host 壳 + parity 切 v2（FMU 不重钉，期望仍逐位一致）→ C-3 TL-001 升 approved（scope additive +
验收轮）→ S-3 TL 教学路径 → 门禁 + v1.20.0 发布（按 ROADMAP §4 四处同步）。

## 4. 第一批收口（2026-11-30，CHG-20261130-01）

| 项 | 结果 |
|---|---|
| B1-1/B1-2 规格 | `TL001_V2_G2B_SPEC_APPROVED.md` v1.0（v0.1→v0.3；双路独立子 agent 评审两轮：R1 A=PWC(3)/B=FAIL → R2 A=PWC(1)/B=PWC(2)，条件落正文） |
| B1-3 批准 | 用户 2026-11-30：规格获批；Q1–Q19 按推荐；**Q13 / Q17 统一确认** |
| B1-4 C-6 | `tools/arena-ref-agent.mjs` @5de8a72 + eval-session-004-internal 92.7407 |
| **对 §1 的改向（Q13 确认）** | **R1-1**：「瞬时」下垂 → **一阶滞后 T_g = 0.5 s**，K_D 10 → **7.5**（输出功率 5%）；**R1-3**：golden「切换」→「**增轨**」——新增轨键 `governor_model`（缺省 integral = v1 逐位不变；droop = 新轨），v1 golden 保留为 integral 轨参照，引擎 / 测试 / 壳 / parity 均为 additive 增轨（R-B-01：直接切换 = 既有输入哈希变化 = V1_FACES §3.2 breaking） |
| **Q17** | UI 预设显式 droop；C-3 approved 判定以 governor_model = droop 为条件；integral 轨维持 extension_preview（F-1 角点保留） |

**第二批**：以 APPROVED v1.0 §4 项 7 / §5 / §6 + 评审 B 第二轮「第二批改动清单」为实施清单；开工另行指令。

## 5. 第二批执行设计 v1（定稿——两轮讨论裁定，CHG-20261130-02，2026-11-30；收口 CHG-20261201-01，2026-12-01）

> 用户 2026-11-30 指令「进入第二批次的方案设计，和我进行多轮讨论」→ 第一轮「全部采用同意」→ 第二轮「全部采用同意」。**已定事项不再讨论**：APPROVED v1.0 的 Q1–Q19
> （增轨 `governor_model`、K_D 7.5 / T_g 0.5 s、line_trip 零参数族仅 droop 轨、v2 golden 9 Run + 独立 oracle、FMU 不重钉、
> 既有 TL 输入零哈希变化、Q17 UI 预设 droop / C-3 以 droop 为条件）。本节只处理**落地形态与执行序**。

### 5.1 执行序（草案，串行，各段独立提交）

```text
B2-0 基线先行（先于任何产品代码提交——R-B2-07 / R-B-04 流程）：tools/verify-i11-bitidentity.mjs 增 --suite tl
     （引擎 7 局 + 缺省 + 显式 integral 孪生）→ 在 b2f5dc4（main：v1.19.x + 第一批，零产品代码改动）detached worktree
     生成 TL 基线并归档；同一 HEAD 导出 v1 TL 证据包夹具（sensor_drift + line_fault）入 tests/
B2-0c 证据包导入修复（§5.6——R-B2-04 并入；导入侧 + config.json additive 字段，零哈希变化）
B2-1 oracle + golden：tools/oracle/gt_tl_joint_v2_oracle.py（全量独立）→ emit data/golden/gt_tl_joint_v2.json（9 Run × 30 列）
     → verify_golden MODELS gt_tl_joint_droop + DEFAULT_MODELS 尾追加；GLJ-1…12 全过；§3 原型锚点复算比对（Q-B2-7）
B2-2 引擎 C-4/C-5：engine（validateConfig 四约束 / 族白名单 / simulateTL001 分派 / buildEvents 零参数 / 因果模板按轨 /
     compareRuns governor-model）+ schema 条件投影 + scenario EVENT_KEYS + bundle 还原 + systems governor_droop 子对象
     + line_trip 条目；engine-tl.test 只追加；bundle.test 两夹具；I-11 legacy / gt / tl 三套全等
B2-3 FMU 壳 + parity：fmu_runner 轨参数 + TL_RUNS_DROOP 9 局；gt_tl_joint_parity 增 v2 判据（linux64 实测后写门值）；
     run-g2 第 38 / 40 步判据扩展（步数 40 不变）
B2-4 C-3 + UI：scope approved_tl（Q-B2-3）；UI 预设 droop（Q-B2-1）；场景页轨编辑器（Q-B2-2）；首页徽章 / 文案（Q-B2-5）
B2-5 S-3：TL 教学路径（Q-B2-6）
B2-6 验收（Q-B2-4）→ 文档（FAULT_CATALOG / V1_FACES §24 / V312 §13–§14 / ROADMAP）→ 门禁 → v1.20.0 发布（ROADMAP §4 四处同步）
```

### 5.2 讨论点（第一轮）

| # | 问题 | 候选 | Lead 推荐 |
|---|---|---|---|
| Q-B2-1 | **UI 预设 droop 的落点**（Q17 要求 UI 预设显式 droop，而 §5① / R-B2-01③ 禁止在 `defaults` 盖章、引擎不写默认值） | (a) SystemDef 增不入哈希的 `presets` 字段 + core 新函数 `presetConfig(id)` = defaultConfig + 预设覆盖；store.systemDraft 改调它；`defaultConfig` 零改（I-11 默认配置仍为 integral）；(b) 仅在 store.js 对 TL 硬编码注入；(c) 改 defaultConfig——违反 §5①，排除 | **(a)**（node 可测、单一事实源） |
| Q-B2-2 | **integral 轨在 UI 的可达性**（预设改 droop 后 F-1 角点如何到达） | (a) 场景页 governor_model 事件卡编辑器（electrochem 先例）+ Run 行只读轨 chip；系统声明判据改用 `model.governor_droop` 存在（`defaults` 无此键）；(b) 另在系统页加开关；(c) UI 不提供，仅场景 JSON / 包导入 | **(a)** |
| Q-B2-3 | **approved_tl 判定口径**（scope.js classify 新分支） | (a) FC 式：TL-001 ∧ gt.sync.tl.l0 / 1.0.0 ∧ governor_model = droop ∧ 默认时长 / 步长 / 初值 ∧ 无噪声 ∧ 族 ∈ 六族（none / sensor_drift / load_step / actuator_fault / line_fault / line_trip）∧ 两模式，幅值时刻不钉；(b) FL 式：再把幅值与时刻钉到 golden 锚点；(c) (a) 但 line_fault 幅值设上限（R-5：1.0 s 越 1 Hz 域） | **(a)**（R-5 维持登记局限） |
| Q-B2-4 | **C-3 验收轮形态** | (a) 证据清单验收（Lead 执行：engine↔v2 golden 逐点 + verify + parity v2 + I-11 零变化 + GLJ-8…12）→ 用户签；(b) (a) + **一个独立子 agent 做实现↔规格符合性审查**（逐条对照 §4 / §5 约束与评审 B 改动清单核 diff），Lead 处置后用户签 | **(b)**（约 15 个文件；R-B2-01 四约束易被无意破坏） |
| Q-B2-5 | **首页徽章 / 系统介绍文案** | (a) TL 卡徽章「已验收（droop 轨）」warm 色（FC 同款）；shell 介绍文案去「扩展预览」改为 droop 轨已验收；integral Run 的 Run 级 scope 仍显示扩展预览；(b) 卡片维持「扩展预览」，只在 Run 级 scope 显示 approved | **(a)** |
| Q-B2-6 | **S-3 教学路径形态**（五步骨架：系统页 → 信号页 → 仅监测对照 → 因果页 → 场景页） | (a) 一条 droop 主线 `path-tl-001`：① 线路 / 调速器注入点 ② line_fault 功角摇摆与电池下垂阻尼 ③ sensor_drift 闭环 vs 仅监测（模板语义不变）④ tl-line-trip 因果（功角 11.5° → 23.6° 重定位）⑤ 场景 3 事件（line_fault / line_trip / sensor_drift，全 droop）；F-1 只作 aside 文案；(b) (a) + 第二条跨轨路径 `path-tl-001-governor`（integral vs droop，GT cross-depth 先例）；(c) 单路径，③ 改为 integral vs droop | **(a)**（S-3 最小形态；(b) 可入候选） |
| Q-B2-7 | **emit 复算与 §3 原型锚点偏差处置** | (a) GLJ-8…12 硬断言不过即停；§3 展示锚点相对偏差 > 1e-4 停并报告用户、不自行改规格；以内则以正式值入证据；(b) 一律以正式 oracle 为准，仅登记差异 | **(a)** |
| Q-B2-8 | **发布与合入** | (a) 第二批终点 = v1.20.0 发布提交 + 开 PR 合 main（PR #4 先例）；(b) 只推分支，PR 另行指令 | **(a)** |

### 5.3 Lead 默认处理（无异议即采纳）

- parity v1 / v2 Run key 同名：**分两次调用**（各对各 golden），不改 key 命名；
- 每段独立提交、推送 `claude/stoic-hamilton-bd09x8`；golden emit 与 parity 实测在本容器 linux64；
- `copy-guard` 对新文案（子对象 / 因果模板 / 教学路径 / 徽章）全量过；run-g2 全量作为 B2-2 起每段的回归门。

### 5.4 用户裁定留白

| # | 裁定项 | 用户裁定 |
|---|---|---|
| R-B2-01 | Q-B2-1…8 | **全部按推荐定案**（用户 2026-11-30「全部采用同意」）：1(a) presets + presetConfig；2(a) 场景页轨编辑器；3(a) FC 式六族；4(b) 证据清单 + 独立子 agent 符合性审查；5(a) 徽章「已验收（droop 轨）」；6(a) 单条 droop 主线；7(a) 1e-4 停报；8(a) 发布后开 PR 合 main |
| R-B2-02 | §5.1 执行序 + §5.3 默认处理 | **采纳**（同上） |
| R-B2-03 | Q-B2-9…12（§5.5） | **全部按推荐定案**（用户 2026-11-30「全部采用同意」）：9(a) 场景页新建 TL 事件显式写 droop、核心缺省 integral 不变；10(a) B2-5 后一次符合性审查（BLOCKER 则同 agent 复审）；11(a) ROADMAP C-8；12(a) 定稿 + CHG-20261130-02 + 即开工 B2-0 |

### 5.5 讨论点（第二轮——由第一轮裁定派生；已裁定）

| # | 问题 | 候选 | Lead 推荐 |
|---|---|---|---|
| Q-B2-9 | **场景层 TL 新事件的默认轨**（Q18：事件缺省 governor_model ⇒ integral；Q-B2-1 后系统页默认是 droop——两处默认不一致；line_trip 在 integral 下被拒收） | (a) 场景页新建 TL 事件卡时按 presets **显式写入 `governor_model: "droop"`**（事件 JSON 可见、入 scenarioHash——合法新输入）；核心层缺省语义不变（缺省 = integral）；教学路径事件同样显式写 droop；(b) 场景页不写，用户自行选；(c) 改核心缺省为 droop——违反零哈希变化，排除 | **(a)** |
| Q-B2-10 | **独立子 agent 审查的时点与范围**（Q-B2-4(b)） | (a) **一次**：B2-5 完成后、B2-6 文档 / 发布之前，审全部第二批 diff（基线 b2f5dc4…HEAD）对照规格 §4 / §5 + 评审 B 改动清单 + 本节裁定，结论入 `evidence/g2b/TLV2_IMPL_CONFORMANCE.md`；(b) 分两次：B2-2 后审核心哈希面，B2-5 后审 UI / scope / 教学 | **(a)**（若审出 BLOCKER，修复后同一 agent 复审一轮） |
| Q-B2-11 | **未采纳候选的登记**（Q-B2-6(b) 跨轨教学路径 integral vs droop） | (a) 入 ROADMAP §2 新候选 **C-8**（产品，TL 跨轨教学路径，依赖 v1.20.0）；(b) 不登记 | **(a)** |
| Q-B2-12 | **本设计批准形态与开工** | (a) 第二轮裁定后 §5 定稿为「第二批执行设计 v1」+ DECISIONS 短 CHG（CHG-20261130-02），**同一指令即开工 B2-0**；(b) 定稿后另候开工指令 | **(a)** |

### 5.6 B2-0c 证据包导入修复（并入第二批——用户 2026-11-30「采用 A，并入 B2-0c 一起修」；方案 v1——R-B2-05 定案）

**发现**（B2-0b 导入回归时）：EvidenceBundle 导出→导入往返在当前代码（= b2f5dc4 产品代码）大面积失败；UI 导入同走
`FL.bundle.importBundle`（`src/ui/export.js:390`）。Python 独立校验器 `tools/verify_bundle.py` 对 FL / FC / GT / MG / TL 包通过，
**但对 PV / WT 包误报**（D-7——r0 草案「全部通过」系抽样未含 PV / WT，实现轮勘正）。规格 R-B-04「旧 TL 包导入照常」前提不成立。

| # | 类 | 根因（已定位到行） | 影响 |
|---|---|---|---|
| D-1 | CN-E02 | `schema.js:225` 对 FL/FC 不分族校验 `bias_A` ≤ 20 A；投影 `bias_A = params.magnitude`（`:125`）⇒ actuator 55% 被当成 55 A | FL actuator（**approved_p0**）/ FC actuator 包导入被拒 |
| D-2 | CN-E05 | `schema.js:validateEventSnapshots` 要求**所有**快照 t_s = 故障起点；清除事件（actuator t_clear / line_clear / island 重连）快照在其自身时刻 | 带清除事件的 GT / TL / MG Run 被拒 |
| D-3 | CN-E08 | `bundle.js:compareRecomputed` 重跑检查时喂**重算（梯形）指标**；引擎侧指标来自子步 / 解析 `integrals`（导入 `integrals: null`）⇒ GT / TL / PV / WT 能量一致性检查重算 fail | 上述四系统几乎全部 Run 被拒 |
| D-4 | CN-E08 | 跨口径求积：引擎 `analytic_flux` / 子步积分 vs 导入 0.1 s 序列梯形，台阶事件处偏差 ≈ dt·ΔP/2/3600（load_step 1.39e-4、TL line_fault E_bat 3.6e-5）> 容差 1e-5 kWh | FC / GT / MG / TL load_step、TL line_fault 被拒 |
| D-5 | 静默 | 导入配置还原丢键：`initial` 只还原 load_kW / SOC_pct（G0_W_m2 / v0_ms / p_sched_kW 丢失——但 config.json 投影字段内**有**）；轨键 thermal_model / capacity_model / electrochem_model **不在 config.json**（只还原 inertia_model） | PV / WT / MG / FL / FC 导入后 config 与原 Run 不同；FL thermal on 包重算 energy-balance fail |
| D-7 | 第三方校验 | `verify_bundle.py` B-08 无条件要求 `initial_SOC_pct`；PV / WT 无 SOC 声明（JS schema R-8 已「声明才要求」） | PV / WT 包第三方离线复核 exit 1 |
| D-6 | 测试 | `tests/bundle.test.js` fmu_sha256 段位于汇总 / 退出判定**之后**——其断言失败不致测试失败 | 覆盖面假绿 |

**实验**（scratchpad 临时补丁，已还原）：D-1（仅 sensor_drift 校验）+ D-2（快照对齐所属事件 trigger_s）+ D-3（检查以记录指标重跑）
三处最小修复后，GT / TL 全族、GT 四轨、t_clear 三例全部通过；剩余失败 = D-4 与 D-5。

**约束**：只改**导入侧**校验 / 复核 / 还原 + 导出 config.json 的 **additive 实现字段**；`run_hash` / `config_hash` / 既有导出的
哈希输入零变化（I-11 legacy / gt / tl 三套全等为门）；`verify_bundle.py` 行为不回退。

| # | 问题 | 候选 | Lead 推荐 |
|---|---|---|---|
| Q-C1 | D-4 跨口径求积复核容差 | (a) kWh 指标容差 = 1e-5 + dt·max\|P_src\|/3600（「一采样步能量」界——梯形对台阶的误差上界）；(b) 包内 additive 携带引擎 integrals，导入按包内积分精确复核（旧包回退 (a)）；(c) 跨口径指标降为 warn（不拒收） | **(a)**（零包格式变化；复核语义 = 序列与记录指标在求积误差界内一致） |
| Q-C2 | D-3 检查复核的指标来源 | (a) 以**记录指标** + 导入序列重跑检查（指标一致性由 Q-C1 独立复核）；(b) 仍用重算指标 | **(a)** |
| Q-C3 | D-5 轨键还原 | (a) 新导出在 config.json 增实现字段 `tracks`（thermal / capacity / electrochem / inertia / governor——不入任何哈希，`fault` / `initial` 实现字段先例）；**旧包缺键**时按 CSV 列集推断（如 thermal 轨特有温度信号存在 ⇒ on），推断不了按系统默认 + `importWarnings`；(b) 旧包缺键一律按默认 + warning；(c) 旧包缺键拒收 | **(a)** |
| Q-C4 | 契约文字与评审 | (a) DATA_CONTRACT_SPEC §2.5（快照 t_s = **所属事件**时刻）/ §5 / §7.2（复核口径）文字随修；**纳入 Q-B2-10 的一次符合性审查**（不另起评审）；(b) B2-0c 单独子 agent 评审 | **(a)** |

**Lead 默认处理**（无异议即采纳）：D-1 校验仅对 `sensor_drift` 族生效；D-2 快照按 `event_id` 对齐所属事件 `trigger_s`（无对应事件时回落故障起点）；
`initial` 从 config.json 投影字段（`initial_G0_W_m2` / `initial_v0_ms` / `initial_p_sched_kW`）还原；D-6 把 fmu 段移到汇总之前；
bundle.test 增**全系统往返矩阵**（七系统 × 全族 × 两模式 + 轨变体 + t_clear 三例）+ B2-0b 的 TL v1 夹具导入断言；
单独 CHG（CHG-20261130-03），随 v1.20.0 发布。

| # | 裁定项 | 用户裁定 |
|---|---|---|
| — | **B2-0c 实施结果**（CHG-20261130-03） | D-1…D-7 全部修复；bundle.test 38 → 461 断言（往返矩阵 68 例全过）；schema.test +4；I-11 legacy 12/12 · gt 46/46 · tl 9/9 全等；七系统默认包第三方校验 exit 0；DATA_CONTRACT_SPEC §2.5 / §5.1 / 附录 B |
| — | **B2-1 结果** | v2 oracle（全量独立）+ golden `gt_tl_joint_v2`（9 Run × 30 列）+ verify `gt_tl_joint_droop`；GLJ-1…12 全过；§3 锚点无 > 1e-4 偏差（`evidence/g2b/TLV2_B2-1_EMIT.md`） |
| — | **B2-2 结果** | 引擎 governor_model 增轨 + line_trip 族 + SystemDef `governor_droop` 子对象（四个 droop 因果模板含 tl-line-trip）+ 条件投影 + 场景 EVENT_KEYS + 证据包 tracks；engine-tl.test 523 → 1073（v1 断言全保留；引擎↔v2 golden 最大散差 ~1e-12）；四约束探针全过；I-11 legacy / gt / tl 全等；run-g2 40/40 |
| — | **B2-3 结果** | fmu_runner TL 壳 `--governor droop`（9 Run；integral 8 Run 逐字）；parity v1 判据保留 + v2 判据（两次调用）——linux64 实测 v1 0.0（139,432 值）/ v2 0.0（156,861 值逐位相同），FMU 包不重钉；run-g2 第 38 / 40 步判据扩展（步数 40 不变）；run-g2 40/40 |
| — | **B2-4 结果** | scope.js `approved_tl`（droop ∧ 六族 × 两模式 ∧ 负载 ∈ {20, 30} kW——**负载取 v2 golden 两基线——用户 2026-12-01 确认「负载范围同意 20/30 kW」**）；SystemDef `presets` + `presetConfig()`（defaultConfig 零改）+ store 起手 droop；UI 按轨文本（level / summary / tagline / questions / 故障 / 信号公式 / 调速器与线路部件）；首页徽章「已验收（droop 轨）」+ shell 文案；场景页 governor 编辑器 + 轨 chip + TL 样例（scenario.test 样例数 3 → 4）；engine-tl 1101 断言；run-g2 40/40（96a3b55 干净树）；截图复核无控制台错误 |
| — | **B2-5 结果** | 教学路径 `path-tl-001`（droop 主线五步；第⑤步 3 事件 line_fault / line_trip / sensor_drift 全部显式 droop、全部 approved_tl；积分轨 F-1 仅旁注）；路径计数 8 → 9（teaching.test / e2e / file-smoke / shell 文案）；FaultLab.html 重打包；run-g2 40/40 |
| — | **B2-6 发布** | **v1.20.0（CHG-20261201-01）**：run-g2 40/40 ×2、ui-walkthrough 74/74、I-11 三套全等、parity v1/v2 0.0、verify 17 调用全过、build ×2 幂等（`evidence/g8/v1200-release.md`）——**V1200 第二批收口 / V1200 波关闭** |
| R-B2-04 | B2-0c 并入第二批 | **采用 (A)**（用户 2026-11-30） |
| R-B2-06 | D-7（实现轮发现，同主题并入——按 Lead 默认处理：Python 校验器按包内信号目录「声明才要求」） | 并入 B2-0c 实施，结果待用户知情 |
| R-B2-07 | approved_tl 负载域（Q-B2-3(a)「默认初值」的解释——符合性审查 R-C-03） | **负载 ∈ {20, 30} kW（v2 golden 两基线）**——用户 2026-12-01「负载范围同意 20/30 kW」；附注：Q-B2-3(a) 原文「gt.sync.tl.l0」为 golden model_id，判定条件按 SystemDef `tl.transmission.l0`（config.modelId 来源） |
| — | **B2-6 符合性审查** | 独立子 agent：PASS-WITH-CONDITIONS(3)（BLOCKER 0 / MAJOR 0）；R-C-01/02/03 条件 + R-C-04/05/07/08/10 已修、R-C-06 → ROADMAP C-9；无 BLOCKER ⇒ 不复审（`evidence/g2b/TLV2_IMPL_CONFORMANCE.md`） |
| R-B2-05 | Q-C1…C4 + Lead 默认处理 | **全部按推荐定案**（用户 2026-11-30「全部采用同意」）：C1(a) 一采样步能量界；C2(a) 记录指标重跑检查；C3(a) config.json `tracks` + 旧包 CSV 列集推断 / 默认 + warning；C4(a) 契约文字随修、纳入 Q-B2-10 一次审查 |

**文件结束**。V1200_WAVE_DESIGN v1（2026-11-28，CHG-20261128-03 批准；§4 第一批收口 2026-11-30；§5 第二批执行设计 v1 2026-11-30——CHG-20261130-02）。
