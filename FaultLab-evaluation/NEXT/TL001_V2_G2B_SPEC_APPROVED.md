# TL001_V2_G2B_SPEC_APPROVED — TL 联合轨 v2 规格（C-4 下垂调速器轨 + C-5 line_trip 新族）

> **性质**：G2b 规格 **APPROVED v1.0**（2026-11-30，CHG-20261130-01——用户批准；正文 = v0.3 收口稿，git mv 更名，正文零改动）。
> 历史：v0.1（2026-11-28）→ v0.2（2026-11-29，第一轮处置）→ v0.3（2026-11-29，第二轮条件落正文）→ APPROVED v1.0。
> **评审结论**：第二轮 A = PASS-WITH-CONDITIONS(1)、B = PASS-WITH-CONDITIONS(2)（B 线 R-B-01 BLOCKER 已消解）；三项条件 + 全部 MINOR 已落正文（v0.2→v0.3 对照表）。
> **v0.1 → v0.2**：双路独立评审（A = PASS-WITH-CONDITIONS(3)；B = FAIL——1 BLOCKER）全部处置（文末对照表）。
> **核心改向（B 线 R-B-01 BLOCKER）**：v0.1 让引擎对既有 TL-001 输入直接改用下垂调速器——同一合法输入的 run_hash 变化，
> 按 V1_FACES §3.2（docs/V1_FACES.md:407-410）属 **breaking**，与 v1.20.0 MINOR 冲突。v0.2 改为**新增轨键**
> `governor_model`（默认 `integral` = v1 行为逐位不变；`droop` = 新轨）——thermal_model / electrochem_model /
> GT `thermo_comb` 的 additive 先例。**本改向变更了 V1200 R1-3（golden 计划）的落地形态，须用户在批准轮确认（Q13）。**
> **上游**：TL001_FMU_G2B_SPEC_APPROVED v1.0（「v1 规格」）——本草案只写差异。**性质声明**：行为与数值集总参数演示模型
> （未经实验/硬件验证）；零实现承诺（I-4）。**锚点**：§3 为 scratchpad 原型预演实测（v1 oracle 复制件 + 本草案改动，
> 不入库；评审 A 已独立复算 v0.1 全表一致），emit 轮以正式 oracle 复算为准；升格为硬断言者在 §4 项 6 标注。

---

## 0. 边界

**做**：
1. **C-4**：TL-001 新增轨键 `governor_model ∈ {integral（默认）, droop}`；`droop` 轨的调速器 = 带一阶滞后的下垂（§1）；
2. **C-5**：新族 `line_trip`（双回线单回跳闸，**仅 droop 轨可用**）+ 1 个 Run（§2）；
3. 新 golden `gt_tl_joint_v2`（droop 轨 9 Run）+ 新 oracle 文件（全量独立）；v1 golden 继续作为 integral 轨参照（§4）。

**不做**：改动既有 TL-001 输入的任何输出或哈希（§5）；C 内核 / FMU 包改动；阻尼项 D；线路热模型 / 保护；GT-001 独立系统
（零触碰）；C-3 升 approved 与教学路径（第二批）。

## 1. C-4 下垂调速器轨

### 1.1 F-1 成因（R-A-11 勘正）

v1 积分调速器在并网态的累加量为 `K_i·(50 − f − b)·h`：同步功率把 f 钳在 ≈50 Hz，余下**偏置斜坡 −K_i·b·t** 持续把燃料指令
压低——v1 golden `joint_sensor_drift` 末值 u = 1.205、P_gen = −5.123 kW、T3_min = 631.7 K（F-1）。v1 规格恒等式
`u_end = 25 − (δ_end − δ₀)/π` 只在 b = 0 的局成立；sensor_drift 局还含偏置斜坡项。**integral 轨保持 v1 行为不变**——F-1
是该轨已登记的教学角点（CHG-20261126-01），本草案不改它。

### 1.2 droop 轨形态（Q1/Q3）

| 线路状态（**Run 常量**，非瞬时状态——R-A-12） | 调速器（host 子步 ①） |
|---|---|
| 接通（`line_open` = false——含 line_fault / line_trip 期间） | **下垂 + 一阶滞后**：`u_tgt = clamp(u_ref − K_D·(f_gov − 50), 0, 40)`；`u_next = u + α·(u_tgt − u)`，**α = 1 − exp(−h/T_g) 每 Run 计算一次**（指数精确离散；exp 登记为跨 libm 散差源——R-A2-06） |
| 断开（`line_open` = true——joint_gt_standalone） | 积分（v1 原式，等时孤网）——GLJ-5 守卫不变 |

- `f_gov` 取**子步起点**的 f（host 子步 ① 采样时刻——R-A-03 显式登记；与 v1 积分调速器同时刻）；`u_eff = min(u_next, u_cap)` 不变。
- 引擎面：引擎无 `line_open` 配置面（R-B-13）——引擎 droop 轨即无条件下垂；`line_open` 仅存在于 oracle / golden / FMU 壳的 standalone 对照局。

### 1.3 参数（Q2/Q4）

| 参数 | 推荐值 | 依据 |
|---|---|---|
| K_D | **7.5 kW_eq/Hz**（燃料指令域） | **按输出功率**定调差率 R = 5%（R-A-01）：稳态 dP_gen/du = 1.332，K_D = P_gen0 / (R·f₀) / 1.332 = 25/(0.05×50)/1.332 ≈ 7.51 → 7.5（原型：b = 0.3 ⇒ ΔP_gen = −2.997 kW = 5% 调差） |
| T_g | **0.5 s** | R-A-03：瞬时下垂使 host 环一阶精度、GLJ-6 半步自收敛 1.058 超门 0.15；T_g = 0.5 s ⇒ 0.103（v1 门 0.15 内）；物理上对应调速器伺服滞后 |
| u_ref | 25 kW_eq（常数，设计点） | EQ-GTL1-11 |
| K_i | 2.0（v1 原值，仅 line_open） | 不变 |
| **约束** | **K_D·b_max ≤ 18**（b_max = SystemDef sensor 幅值上限 1.0 Hz） | R-A-02：K_D = 20、b = 1.0 ⇒ u = 5、P_gen < 0、T3 694.6 K（F-1 复现）；K_D = 7.5 ⇒ u = 17.5、P_gen = 15.0、T3_min 994.8 K（原型实测） |

### 1.4 稳态（R-A-06 加限定）

接通态线性化特征值（评审 A，**K_D = 7.5、T_g = 0.5，四态**）：基线 −2.388 ± 7.558j、−2.041、−0.490；跳闸后 −2.384 ± 4.795j、−2.101、−0.478——全在左半平面（K_D ≤ 100、T_g ∈ [0.05, 2] 扫描均稳定；滞后使调速器对摇摆模态阻尼贡献 −0.6%，可忽略——R-A2-03）；稳态为 f = 50、u = clamp(u_ref − K_D·b)、
P_elec = P_gen + P_bat − P_load，δ = asin(P_elec / (s·P_max0))（**模 2π；存在条件 |P_elec| < s·P_max0（严格，s 取事件后值）**——失步局不收敛，评审 A 实测
滑极例终于 δ = 371.5°）。v1 规格 §3.3「零特征值平衡流形」只对 integral 轨成立（不变）。

## 2. C-5 `line_trip`（Q5/Q14）

- **定义与假设**（R-A-08 登记）：X_line = 3.2 Ω 为**整条传输电抗**，语义改读为两回 6.4 Ω 线路并联（**数值不变**）；
  跳闸为**无故障跳闸**（无短路暂态）；`p_elec_scale = n_remaining / n_total = 1/2`，t ∈ [20, ∞) 永久——**现有输入，内核零改动**
  （内核对 scale 无钳位——gt_tl_joint_l1.c:114）。
- **零参数族**（R-B-08 / R-B2-05）：引擎事件 magnitude / unit = **null / null**（零参数族先例 island_event——engine.js:2713-2716）；0.5 仅出现在 golden fault 块 `p_elec_scale`（**不新增 `p.u.` 到 systems.js UNITS**——UNITS 进 model_hash）；
  SystemDef 故障目录中**排在 line_fault 之后**（默认族不变）；fault_id `tl_single_circuit_trip`（SystemDef 与 golden 一致）。
- **仅 droop 轨可用**：validateConfig 对 `family = line_trip ∧ governor_model ≠ droop` 拒收（新族无旧合法输入——closed-world 增长为 additive）。
- **事件**：EV-001 `line_trip`（target `P_elec_kW`）；无清除事件。**Run**：1 个 `joint_line_trip`（出口基线 demand0 = 20）。

## 3. 锚点（原型预演，K_D = 7.5，T_g = 0.5）

| Run | u_end | P_gen_end | P_elec_end | δ_end | δ 峰 | f 区间 | T3 区间（K） | ≡ v1 逐位 |
|---|---|---|---|---|---|---|---|---|
| joint_healthy | 25.000 | 25.000 | 0.000 | 0.00° | — | [50, 50] | [1173.0, 1173.0] | **是** |
| joint_load_step | 25.000 | 25.000 | **−10.000** | **−11.54°** | — | [49.8363, 50.0626] | [1173.0, 1174.8] | 否 |
| joint_sensor_drift | **22.750** | **22.003** | −2.997 | −3.44° | — | [49.9968, 50.0000] | **[1119.7, 1173.0]** | 否 |
| joint_actuator_fault | 25.000 | 18.339 | −6.661 | −7.66° | — | [49.9867, 50.0000] | [1054.4, 1173.0] | 否 |
| joint_actuator_clear | 25.000 | 25.000 | −0.000 | −0.00° | — | [49.9867, 50.0132] | [1054.5, 1173.0] | 否 |
| joint_monitor_only | 25.000 | 25.000 | 0.000 | 0.00° | — | [50, 50] | [1173.0, 1173.0] | **是** |
| joint_line_fault | 25.000 | 25.000 | 10.000 | 11.54° | 58.17° | [49.3706, 50.3740] | [1168.1, 1173.8] | 否 |
| **joint_line_trip** | 25.000 | 25.000 | 10.000 | **23.58°** | 25.92° | [49.9775, 50.1038] | [1171.1, 1173.0] | — |
| joint_gt_standalone | 25.000 | 25.000 | 0.000 | 0.00° | — | [50, 50] | [1173.0, 1173.0] | **是** |

角点（GLJ-12 候选）：sensor b = 1.0 ⇒ u = 17.500、P_gen = 15.009、T3_min = 994.8 K。全部 Run |Δf| ≤ 0.63 Hz（标准域）。
**阻尼**（R-A-07 勘正）：转子阻尼主要来自电池下垂（24 kW/Hz）；调速器经 T3 的 2 s 热惯性滤波后贡献 < 2%。接通态各 Run
末 10 s δ 峰峰 ≤ 5e-8 rad（实测最大 actuator_fault 4.04e-8、sensor_drift 3.16e-8；actuator_clear 例外：35 s 清除后仍在收敛，8.5e-5 rad——R-A2-04）。

## 4. golden 与 oracle 计划

| # | 项 | 内容 |
|---|---|---|
| 1 | golden | **`gt_tl_joint_v2`** = **droop 轨** golden（config 投影含 `governor_model: "droop"`）；`supersedes` = `"gt_tl_joint_v1（integral 调速器轨，字节冻结留档；integral 轨继续以 v1 为参照）"`（fc001_v2 / gt001_v4 体例——R-B-02）；**model_version 维持 `1.0.0`**（Q7——CHG-20261114-07 Q12 先例：语义由 golden_id 承载；同时与已钉 FMU manifest 的 1.0.0 一致——R-B-07）；model_id `gt.sync.tl.l0`；provenance `fmu_l1_lumped_unvalidated`；approval 引用本规格批准 CHG；config 增 `governor_model: "droop"`、`K_D`、`T_g`、`u_ref`、`X_line_circuit_ohm: 6.4`、`n_circuits: 2` |
| 2 | oracle | 新文件 `tools/oracle/gt_tl_joint_v2_oracle.py`——**全量独立实现**（不 import v1 oracle；Q8——R-B-09）；v1 oracle 零触碰 |
| 3 | Run 集 | 9 Run（v1 八局在 droop 轨重出 + joint_line_trip） |
| 4 | 列 / gate | 30 列；gate 十二键沿用 v1 值——emit 轮以引擎↔oracle 双实现实测复核 |
| 5 | verify 注册 | MODELS 新键 **`gt_tl_joint_droop`**（功能后缀命名先例——R-B-10）；DEFAULT_MODELS 尾追加；**`verify_golden.py gt_tl_joint` 维持指 v1**（声明） |
| 6 | 自检（**形态沿用、数值重冻结**——R-B-09） | GLJ-1/3/4/5 沿用；**GLJ-2** r_line 残差带 scale s（R-A-04）；**GLJ-6** 半步自收敛**分通道门**：状态通道（f / T3 / δ 及派生）0.05、指令域通道（P_gen_cmd / Q_fuel / valve）1.5，Run 集含 line_trip（原型全通道 0.103——满足「实测 ×≥10」——R-A2-02）；**GLJ-7** 删 F-1 角点、sensor_drift / line_trip 归标准域（R-A-04）。**新增（硬断言）**：GLJ-8 line_trip δ_end = asin(10/25) ±1e-6 rad 且 P_elec_end = 10 ±1e-6 kW；GLJ-9 sensor_drift u_end = u_ref − K_D·b ±1e-6（R-A-05）、load_step P_elec_end = −10 ±1e-6；GLJ-10 healthy / monitor_only / gt_standalone ≡ v1 逐位（前提 f ≡ 50.0 恰等——R-A-13）；GLJ-11 接通态各 Run 终点闭合（δ_end 对 asin 解 ≤ 1e-8 rad——R-A-09）；GLJ-12 参数角点回归（sensor b = 1.0 ⇒ T3_min ≥ 735 K、P_gen > 0；load_step 20 kW；line_fault 1.0 s——R-A-02/09、R-A2-05） |
| 7 | 切换面（第二批——**全部 additive**） | 引擎 simulateTL001 按 `governor_model` 分派（integral 路径逐字不变）；engine-tl.test **既有断言不动 + 新增 v2 断言**；fmu_runner TL 壳加轨参数（integral 8 Run 照旧 + droop 9 Run）；gt_tl_joint_parity **v1 判据保留 + 增 v2 判据**；FMU 不重钉 |

## 5. 八面与哈希

| 面 | 影响 | additive |
|---|---|---|
| ① SystemDef | **不在 `defaults` 声明 governor_model**（不盖章——R-B2-01）；droop 轨文本放**新子对象** `TL001.model.governor_droop`（假设 / 局限 / 方程 / level_on / summary_on + **轨感知文本变体**：因果模板 tl-sensor-drift / tl-load-step / tl-line-fault 的 droop 版、新增 tl-line-trip 模板、sensor_drift 故障描述、P_gen_cmd 公式说明、questions 变体——按 cfg.governor_model 选取，levelFor / summaryFor / thermoTrackCard 先例；**均不进任何哈希**——R-A2-01 / R-B2-02；GT001.model.combustion 先例，**不进 model_hash 九字段**）；故障目录增 `line_trip`（目录不进 model_hash）；**既有 assumptions / limitations / equations / 因果模板 / summary / questions 一字不改**（R-B-03/05、R-A-10——均在 TL 本地，不触 GT001 共享对象）；model_version 不升 | 是 |
| ② golden | 17 → 18；既有 17 字节零触碰 | 是 |
| ③ scenario / config | 新可选键 `governor_model`，**四项实现约束**（R-B2-01）：① 投影条件 = **systemId = TL-001 ∧ 值 = droop**（只看值会让他系统残留键改变 config_hash）；② validateConfig：缺省按 integral 放行、出现时须在枚举内、**非 TL 系统不新增拒收**（不照搬 engine.js:328-339「已盖章必有值」守卫）；③ **默认值不盖章**（引擎不把默认值写入 cfg）；④ 第二批探针：缺省 ≡ 显式 integral 哈希逐位相等、GT-001 带残留键哈希不变。`scenarioView` 投影**仅在上述条件下**带该键（MG `initial_p_sched_kW` 追加投影先例——既有配置该键 undefined、canonicalize 省略 ⇒ config_hash 零变化；droop 配置获独立 config_hash，避免 capacity_model「零投影两轨同 config_hash」的已知局限）；族值增 `line_trip`；**EVENT_KEYS +1 `governor_model`**（electrochem 先例——显式才入 scenarioHash，场景可钉 droop 轨、line_trip 可达；Q18——R-B2-04）；证据包导入**还原 governor_model**（bundle.js:346-363 现仅还原 inertia_model）+ validateScenarioConfig 枚举守卫（R-B2-03） | 是 |
| ④ oracle_base | 新 oracle 出生接入；MODELS 15 → 16、DEFAULT_MODELS 十 → 十一 | 是 |
| ⑤⑥ | 零（TL 不入盲测池；scope 变化属第二批 C-3） | — |
| ⑦ run-g2 | **零增步**；第 38 步（engine-tl）与第 40 步（parity）**判据扩展**（既有判据保留 + 新增 v2 判据——非重指向；R-B-06）；两步 id 字串随批更新，「实测 0.0」于 v2 实测后方写入 | 是 |
| ⑧ copy-guard | 新文案过 43 patterns | — |
| **哈希** | **既有 TL-001 输入（不含 governor_model 或 = integral）的 config_hash / model_hash / run_hash 全部不变**；仅新键输入产生新哈希。门禁：I-11 新增 `--suite tl`（**引擎可复现的 7 局**——standalone 仅 oracle 侧 + 默认配置 + 显式 integral 孪生配置；流程：先加工具 → 在 v1.19.x 提交的 detached worktree 生成基线 → 第二批前后逐位全等——R-B2-07）；gt 46/46 全等兜底（GT001 共享对象零触碰） | **是**（R-B-01 消解） |
| 证据包 / 对比 | 旧 TL 包导入照常（导入以包内字段重算 run_hash、指标 / 检查对 integral 轨计算不变——R-B-04）；第二批 bundle.test 增**两个夹具**：v1 TL 包导入 + **droop 包往返**（轨键不丢——R-B2-03）；**已知局限**：droop 包内 model_manifest 文本仍描述 integral 轨（manifest 只取九字段——electrochem 先例登记）；对比页 compareRuns **增 additive 检查 `governor-model`**（两 Run 轨键不同 ⇒ 提示不可作故障归因——R-B2-06） | 是 |

**版本**：v1.20.0 **MINOR** 成立（新键 + 新族 + 新 golden——V1_FACES §3.1 MINOR 例示）。

## 6. FMU / V312（R-B-07）

内核与 modelDescription、build_fmu TL manifest 块**零触碰**；已钉包 manifest 描述内核分区（「governor … live in the host」仍真），
不描述 host 调速器形态——droop 轨由 host 壳实现，**不重钉**。V312 §13 文字第二批更新：parity 覆盖 v1（8 Run）+ v2（9 Run）；
§14 golden 清单 5 → 6；§13 注明 manifest 的「零特征值流形」局限**仅对 integral 轨成立**（R-B2-09）。C-1 win64 重钉时 manifest 维持 1.0.0、文字不改。V1_FACES §24 加一行（面①②③④⑦ additive 增长）；FAULT_CATALOG 既有 line_fault 行不动、只增 line_trip 行。

## 7. 红线自查

I-3 ✓（调速器 host）；I-4 ✓；I-8/I-9 ✓（新 oracle 全量独立、v1 零触碰）；I-10 ✓；V1_FACES §3.2/§3.4 ✓（既有输入零哈希变化、
golden 字节冻结、既有 verify 复验与 run-g2 判据不翻转）。

## 8. 风险

| # | 风险 | 缓解 |
|---|---|---|
| R-1 | integral 轨 F-1 继续存在于默认路径 | 已登记教学角点（CHG-20261126-01）；droop 轨为物理合理形态，第二批 C-3 只对 droop 轨验收；UI 预设可显式选 droop（新配置，新哈希——合法） |
| R-2 | 新子对象文本不进 model_hash ⇒ droop 轨与 integral 轨 model_hash 相同 | 与 combustion 先例同构（轨身份由 config 的 governor_model 承载，进 config_hash）；显式登记 |
| R-3 | X_line 语义改读被误读为参数变更 | golden config 展示键 + 子对象假设文本 |
| R-4 | 原型锚点与正式 oracle 偏差 | emit 轮复算为准 |
| R-5 | line_fault 幅值上限 1.0 s 时 droop 轨 |Δf| = 1.163 Hz 越 1 Hz 域（v1 integral 轨 1.159 Hz——R-A2-05） | 维持 v1 登记；GLJ-12 角点覆盖；不在本规格扩改 |

## 9. Q 点清单（批准轮定案）

| # | 问题 | 候选 | 推荐 |
|---|---|---|---|
| Q1 | droop 轨调速器形态 | (a) 接通下垂 / 断开积分；(b) 下垂 + 慢积分；(c) 积分 + 下限钳位 | **(a)** |
| Q2 | K_D | (a) 7.5（输出功率 5%）；(b) 10（指令域 5% = 输出 3.75%）；约束 K_D·b_max ≤ 18 | **(a)** |
| Q3 | 下垂动态 | (i) 瞬时（GLJ-6 1.058 超门）；(ii) 一阶滞后 T_g = 0.5 s（0.103） | **(ii)** |
| Q4 | u_ref | (a) 常数 25；(b) Run 初值 | **(a)** |
| Q5 | line_trip 定义 | (a) 双回线单回无故障跳闸，s = 0.5；(b) 任意阻抗突变 | **(a)** |
| Q6 | line_trip Run | (a) 1 Run 出口基线；(b) 加重载送出 Run | **(a)** |
| Q7 | golden model_version | (a) 维持 1.0.0（先例 Q12）；(b) 2.0.0 | **(a)** |
| Q8 | v2 oracle 实现方式 | (a) 全量独立；(b) import v1 常量 | **(a)** |
| Q9 | DEFAULT_MODELS | (a) 尾追加；(b) 替换 | **(a)** |
| Q10 | 哈希面 | **(a) 新增轨键 `governor_model`（默认 integral，零哈希变化）**；(b) v2.0.0 breaking + 迁移五件套；(c) 一次性批准偏离；(d) 新系统 id | **(a)** |
| Q11 | GLJ-10 不变局 | (a) 三局；(b) 仅 standalone | **(a)** |
| Q12 | 轨键命名、取值与投影 | (a) `governor_model ∈ {integral, droop}`，缺省不写入 cfg、仅 droop 入投影；(b) 零投影（capacity_model 先例——两轨同 config_hash）；(c) 复用 `inertia_model` 扩值 | **(a)** |
| Q13 | **对 V1200 R1-1 / R1-3 的改向确认** | R1-1「瞬时」下垂 → 一阶滞后 T_g；R1-3 v1 golden 保留为 integral 轨参照（非「被取代后引擎不可达」）；引擎 / 测试 / 壳 / parity 由「切换」改为「增轨」 | **确认** |
| Q14 | line_trip 参数面 | (a) 零参数族、仅 droop 轨、排在 line_fault 后；(b) 可调幅值 | **(a)** |
| Q15 | FMU manifest 与 golden 版本 | (a) 两者均 1.0.0、manifest 不改；(b) 重出 manifest 并重钉 | **(a)** |
| Q16 | 回归工具 | (a) I-11 增 `--suite tl`（7 局 + 缺省 + 显式 integral 孪生）+ bundle.test 两夹具；(b) 仅人工比对 | **(a)** |
| Q17 | 默认路径与 C-3 | (a) UI 预设改为**显式 droop**（新配置、新哈希——合法）；C-3 approved 判定以 `governor_model = droop` 为条件；integral 轨维持 extension_preview（F-1 角点保留）；(b) UI 维持 integral 默认 | **(a)**（V1200 R0-4「升 approved 前先消除 F-1」在 droop 轨成立——R-B2-08） |
| Q18 | 场景可达性 | (a) EVENT_KEYS +1 `governor_model`（electrochem 先例，显式才入哈希）；(b) 声明场景层不可用 + 负例 | **(a)**（S-3 教学路径与 line_trip 场景需要） |
| Q19 | line_trip 事件编码 | (a) 引擎事件 magnitude / unit = null / null，0.5 仅入 golden fault 块；(b) 0.5 / '' | **(a)** |

## 10. 用户裁定留白章

| # | 裁定项 | 用户裁定 |
|---|---|---|
| R-TLV2-01 | 本规格批准与否 | **批准**（用户 2026-11-30「规格获批，第一批结束」——CHG-20261130-01） |
| R-TLV2-02 | Q1…Q19 | **全部按推荐列定案**；**Q13**（对 V1200 R1-1 瞬时下垂 → 一阶滞后 T_g、R1-3 golden「切换」→「增轨」的改向）与 **Q17**（UI 预设显式 droop、C-3 approved 以 governor_model = droop 为条件、integral 轨维持 extension_preview）**统一确认并采用推荐处理**（用户 2026-11-30） |
| R-TLV2-03 | 第二批排程 | V1200 §3（按本规格细化——第二批开工另行指令） |
| R-TLV2-04 | 八面 / 哈希面 / 版本判定知情确认（§5——MINOR） | **确认**（v1.20.0 MINOR；既有 TL-001 输入零哈希变化） |

## v0.1 → v0.2 处置对照表

| 评审项 | 级别 | 处置 |
|---|---|---|
| R-A-01 K_D 指令域 vs 输出域 | MAJOR | §1.3 K_D = 7.5（输出 5%）；Q2 |
| R-A-02 b_max 时 F-1 复现 | MAJOR | §1.3 约束 K_D·b_max ≤ 18；K_D = 20 选项删除；GLJ-12 |
| R-A-03 瞬时下垂一阶精度 / GLJ-6 超门 | MAJOR | §1.2 一阶滞后 T_g = 0.5 s + 采样时刻登记；Q3 |
| R-A-04 GLJ-2 未计 s / GLJ-7 分域 | MINOR | §4 项 6 |
| R-A-05 GLJ-9 1e-12 不可达 | MINOR | 改 1e-6 |
| R-A-06 稳态唯一性限定 | MINOR | §1.4 |
| R-A-07 阻尼表述 / δ 峰峰阈 | MINOR | §3 勘正 |
| R-A-08 line_trip 假设与单位 | MINOR | §2 |
| R-A-09 增 GLJ-11/12 | MINOR | §4 项 6 |
| R-A-10 SystemDef 依赖积分语义的文本 | MINOR | §5①：既有文本一字不改，droop 文本入子对象 |
| R-A-11 F-1 成因措辞 | NOTE | §1.1 |
| R-A-12 Run 常量切换 | NOTE | §1.2 |
| R-A-13 GLJ-10 前提 / line_fault 域外 | NOTE | §4 项 6、§8 R-5 |
| **R-B-01 哈希变化 = breaking** | **BLOCKER** | **改向：新增轨键（Q10(a)）——既有输入零哈希变化；Q13 用户确认** |
| R-B-02 mg001 先例误引 / v1 不可达 | MAJOR | 改引 fc001_v2 / gt001_v4；v1 仍为 integral 轨参照 |
| R-B-03 哈希面陈述不全 | MAJOR | §5 哈希行 + I-11 `--suite tl` |
| R-B-04 旧包导入与对比页 | MAJOR | §5 证据包行 + bundle 夹具（Q16） |
| R-B-05 SystemDef 改动清单不全 / GT001 共享 | MAJOR | §5①：既有文本零改、TL 本地子对象、gt 46/46 兜底 |
| R-B-06 第 38/40 步重指向 | MAJOR | 改为判据扩展（v1 判据保留） |
| R-B-07 FMU manifest / V312 文字 | MAJOR | §6、Q15 |
| R-B-08 line_trip 参数面 | MINOR | §2、Q14 |
| R-B-09 oracle 实现方式 / GLJ 重冻结 | MINOR | §4 项 2/6、Q8 |
| R-B-10 §4 元数据 / MODELS 命名 | MINOR | §4 项 1/5 |
| R-B-11 缺 Q 点 / R-TLV2-04 | MINOR | Q12–Q16、R-TLV2-04 |
| R-B-12 锚点可复核性 | NOTE | 头注 + §4 项 6 硬断言标注 |
| R-B-13 引擎无 line_open | NOTE | §1.2 |

## v0.2 → v0.3 对照表（第二轮）

| 评审项 | 级别 | 处置 |
|---|---|---|
| R-A2-01 / R-B2-02 轨感知教学文本落点 | MAJOR（条件） | §5①：droop 文本变体入子对象、按 cfg 选取、不进哈希；line_trip 模板；manifest 局限登记 |
| R-B2-01 四项实现约束 | MAJOR（条件） | §5③ ①–④ |
| R-A2-02 GLJ-6 余量 | MINOR | 分通道门 + 含 line_trip |
| R-A2-03 特征值 / 存在条件 | MINOR | §1.4 |
| R-A2-04 δ 峰峰表述 | MINOR | §3 |
| R-A2-05 R-5 数值 / GLJ-12 角点 | MINOR | §8 R-5、§4 项 6 |
| R-A2-06 α 形态 / exp 散差 | NOTE | §1.2 |
| R-A2-07 无新物理问题 | NOTE | — |
| R-B2-03 证据包往返丢轨键 | MINOR | §5 证据包行 |
| R-B2-04 场景可达性 | MINOR | EVENT_KEYS +1；Q18 |
| R-B2-05 零参数族事件编码 | MINOR | §2；Q19 |
| R-B2-06 compareRuns 不查轨键 | MINOR | additive `governor-model` 检查 |
| R-B2-07 I-11 suite tl 局数 | MINOR | 7 局 + 孪生 + 流程 |
| R-B2-08 批准轮缺项 | NOTE | Q13 扩、Q17–Q19 |
| R-B2-09 V312 / V1_FACES / FAULT_CATALOG | NOTE | §6 |

**文件结束**。TL001_V2_G2B_SPEC_APPROVED v1.0（2026-11-30，CHG-20261130-01 批准；正文 = v0.3）。
