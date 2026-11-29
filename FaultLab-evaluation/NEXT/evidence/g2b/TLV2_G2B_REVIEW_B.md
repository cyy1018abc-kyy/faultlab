# TLV2_G2B_REVIEW_B — TL 联合轨 v2 规格草案 治理 / 契约面评审（评审线 B）

> **评审人**：独立评审 B（治理 / 八面 / golden 治理 / 步账 / FMU 钉值面）——与评审 A 互不可见（未读 `TLV2_G2B_REVIEW_A.md`）。
> **日期**：2026-11-28
> **对象**：`FaultLab-evaluation/NEXT/TL001_V2_G2B_SPEC_DRAFT.md` **v0.1**
> **方法**：只读实读（仓库文件零改动；本文件为唯一新建文件）。行号为 2026-11-28 工作树快照。

**判定：FAIL（1 BLOCKER / 6 MAJOR / 4 MINOR / 2 NOTE）**——R-B-01 处置后（Q10 重构 + 版本/面判定交用户裁定）即可转 PASS-WITH-CONDITIONS；其余条目均可在 v0.2 文本内闭合，无须改方向。

---

## 发现

### R-B-01 · BLOCKER · Q10(a) 按 V1_FACES §3.2 属 breaking，与项目先例和 v1.20.0 MINOR 定位冲突

**证据**
- `docs/V1_FACES.md:407-410`：「**哈希面变化 = breaking**：既有合法输入的 … run_hash / config_hash … 输出值发生变化即 breaking——即使数值仿真零变化 … v1.0 起不再默认，须走 major 评审论证」；`:434`「additive 不得改变既有合法输入的任何哈希输出」；`:436`「政策本身的变更 = breaking」。V1_FACES 全文没有 extension_preview 豁免（grep `extension_preview` 只命中面⑥ scope 语义）。
- 先例 `DECISIONS.md:1712`（CHG-20261114-07 Q12）：GT model_version 升位**被否决**，理由正是「SystemDef 升位即既有 GT 输入 run_hash 变化 = V1_FACES §3.2 breaking」。FC electrochem / FL capacity 的新文本都挂在 model_hash 九字段**之外**的子对象上（`systems.js:154/389/700`），目的就是避开这一点。
- `V1200_WAVE_DESIGN.md` R1-5 已把第二批定为 **v1.20.0（MINOR）**。草案 §5 哈希行只写「需裁定」，没有给出 breaking/additive 判定；§9 Q10(a) 援引 I-11 README §8.1 的「批准模型面变更」路径，但那一段只是发布门的比对方法，并不豁免 §3.2。v1.0 之后没有任何一次发布改变过既有输入的 run_hash（`v1170-release.md` §1 第 8 行：12/12 · 46/46 零扰动）。如果采纳 Q10(a)，这会是**首例**。

**修复**（v0.2 必改）：把 Q10 重构为显式的面判定裁定点，并逐项列出各选项的义务：
- (a1) 接受 breaking：版本 **v2.0.0 MAJOR**，履行 V1_FACES §3.3 五件套（含 `docs/MIGRATION-1.x-to-2.0.md`），同时重开 V1200 R1-5；
- (a2) 用户逐项知情的一次性偏离：登记为「违反 §3.2 的已批准偏离」，**不得**写成 additive，也不得写成改政策（§3.4 规定改政策本身就是 breaking）；
- (b) additive 轨键：沿 inertia_model / thermal_model / electrochem_model 先例；v1 调速器保持引擎可达，新文本放进 model_hash 九字段外的子对象，既有输入的哈希零变化；
- (c) 另立 SystemDef 实例（新系统 id），TL-001 冻结为 v1 形态：additive。

推荐项须正面回应 CHG-20261114-07 Q12 先例。§6 排期「→ v1.20.0」须改为「版本随 Q10 定」。

### R-B-02 · MAJOR · 「mg001_v1→v2 先例」引述不准；v1 将成库内首个「引擎不可达」golden

**证据**：`data/golden/mg001_v2.json` 中 `supersedes = null`；mg001_v1 仍是引擎参照（`tests/engine-mg.test.js:58/61`），两份 golden 并列在验，并非取代关系。真正的 supersedes 先例是 gt001_v2→v3→v4 和 fc001_v1→v2（supersedes 字串形如「gt001_v2（…字节冻结留档；存档场次继续引用 v2）」）。这些先例里，旧 golden **仍能经轨键被引擎复现**（`tests/engine-gt.test.js:169` 仍验 gt001_v2 swing 轨）。草案第二批完成后，v1 八局中有 5 局引擎不再复现，v1 只剩 oracle↔golden 校验，属于未登记过的新档位。

**修复**：§4 项 8 改引 gt001_v3/fc001_v2 先例，supersedes 字串按其体例写。v1 状态登记为「字节冻结留档；oracle 侧在验（DEFAULT_MODELS）；引擎参照已切 v2」，同步写入 V1_FACES §24 行和 FAULT_CATALOG §9。Q9(a) 保留 v1 在 DEFAULT_MODELS 是正确的，须写明理由：DEFAULT_MODELS 是 v1 唯一的门禁。可选的低成本回归：engine-tl 对三个不变局（healthy / monitor_only，§3.1 标「逐位相同」）继续对 v1 golden 断言。

### R-B-03 · MAJOR · 哈希面陈述不完整；I-11 发布门看不到 TL-001；Q10 声明义务不闭合

**证据**
- `src/core/engine.js:572-582`：model_hash 由 assumptions / limitations / equations 等九字段构成。§5① 要删 F-1 句、改写假设和方程文本，因此**所有** TL-001 配置的 run_hash 都会变，包括 healthy / monitor_only（尽管其序列逐位不变）。草案写的是「随引擎调速器切换而变化」，口径偏窄。
- `src/core/schema.js:121`：config_hash 投影含 model_version。草案没说 TL-001 SystemDef model_version（`systems.js` 现为 `'1.0.0'`，与 golden 的 `gt.sync.tl.l0` 分属两个 id 域，见 v1 规格 §1.2）是否升位；若升位，config_hash 也会变。
- `tools/verify-i11-bitidentity.mjs:39-75`：legacy 12 / gt 46 两个套件都不含 TL-001（两份基线 grep `TL-001` = 0）。按 README §8.1「逐配置列出差异」执行时，现有工具对 TL 产不出任何 before/after。

**修复**：§5 哈希行改为「TL-001 全部配置 run_hash 变（model_hash）；config_hash 随新 Q12 定」。Q10 声明义务补全：
1. 以上一发布提交（detached worktree）对 TL 配置集（9 个 golden 映射配置 + 默认配置）出 before/after 表。工具路径须定：证据内一次性脚本，或 additive 增 `--suite tl` 并在 v1.20 归档 TL 基线；
2. legacy 12/12 与 gt 46/46 须仍全等，作为 GT-001 零触碰的机检证明；
3. V1_FACES §24 行显式点名哈希面；
4. 短 CHG；
5. 面向用户的旧证据包说明（见 R-B-04）。

### R-B-04 · MAJOR · R-1「旧包照常复核通过」只部分成立；对比页行为未声明

**证据**
- `src/core/bundle.js:447-461`：run_hash 确实由包内字段重算、不重跑仿真 ✓。但 `:466-468` → `compareRecomputed`（`:251-291`）还会用**当前代码**的 `FL.core.metrics.compute` / `FL.core.checks.evaluate` 对导入序列重算指标和检查，不一致即抛 CN-E08。因此 R-1 只在「第二批不改 TL 既有族的 metrics / checks 计算」的前提下成立。
- `src/core/engine.js:3597-3599`：导入的 v1 TL Run 与新跑的 v2 Run 对比时 `sameModel=false`，界面会显示「model_hash 不一致，禁止因果表述」。这是用户可见的变化，草案没有登记。
- 仓库内没有任何 TL 证据包夹具（`data/`、`tests/` grep 为空），这条结论目前无机检。

**修复**：第二批约束写入 §4 项 9：「TL 既有族的 metrics.js / checks.js 计算零改动」。增加回归：在第二批前的 HEAD 导出 TL 包（至少 sensor_drift + line_fault），作为 `tests/bundle.test.js` 夹具，第二批后导入须通过。对比页行为写入 Q10 声明。

### R-B-05 · MAJOR · §5① SystemDef 影响清单不全；有误改 GT001 共享对象的风险

**证据**（`src/core/systems.js`）：
- `:3261` summary「积分调速器」；`:3262` questions[2]「调速器持续减燃料」；`:3204` P_gen_cmd_kW 的 definition / formula 是积分式；`:3222` TL_FAULT_OVERRIDES.sensor_drift 写「持续减燃料」。
- `:3340` A-gov-integral 由 GT001 过滤继承；`:3347` A-tl-no-damping 写「阻尼由…调速器积分承载」；`:3348` A-tl-manifold 写零特征值流形，v2 §3.3 已在接通态推翻；A-tl-smib 写「X_line = 3.2 Ω」，需加两回并联语义。
- `:3362` EQ-GTL1-9/10 由 GT001.model.equations 过滤继承；`:3373` acceptance 指向 gt_tl_joint_v1；`:3315` faultAnchors；`:3288-3289` line 组件描述只写 line_fault。
- 因果模板 tl-line-fault n4（「调速器积分提供阻尼…流形」）、tl-load-step mechanismSummary 和 n4（「积分调速…流形」），以及 `:3422/3461/3500` 的 assumptions 引用 A-tl-manifold。
- TL 的方程和假设是从 GT001 clone / filter 得到的。如果在 GT001 对象上改，GT-001 的 model_hash 会变，I-11 gt 套件 46 配置随之全变。

**修复**：§5① 逐条列出上述改动点，并写明一条纪律：所有 TL 改写只走 TL 本地覆盖表或新的 `EQ-GTL1-9J/10J` 行，GT001 对象零触碰。门禁：I-11 gt 46/46 全等，加 engine-gt.test 全绿。

### R-B-06 · MAJOR · 「run-g2 零增步」计数准确，但步 38 / 步 40 判据重指向须按步账纪律登记

**证据**：`tools/run-g2.mjs:189` 写明「任何增删步必须在 CHG 登记步数账 …… 既有步顺序/判据/命令零改动」。步 id 字串里嵌着 v1 事实：`:163`「gt_tl_joint_v1 7 Run × 30 列 … F-1 登记面」，`:168`「8 Run × 29 列——linux64 实测 0.0」。第二批要把两步的参照 golden 和断言集都换掉，其中删除 F-1 断言并移除引擎↔v1 门。这超出「判据同构」的说法。

**修复**：§5⑦ 改为「40→40；删 0 增 0；**重指向 2**（步 38 → v2 8 Run × 30 列；步 40 → v2 9 Run × 29 列）」，随批准 CHG 登记步数账，step id 字串同步更新（先例：步③ verify_golden gt001 重指向 gt001_v3 时的 label）。「实测 0.0」须在 v2 上重测后才能写进 label。

### R-B-07 · MAJOR · FMU 不重钉：内核面核实成立，但 V312 文字和包内 manifest 有遗留

**核实（成立）**
- `tools/backend/fmu/gt_tl_joint_l1.c:111-114/:184`：p_elec_scale 是任意 Real，modelDescription 第 33 行无 min/max，0.5 可直接输入；
- 调速器在 host（`tools/backend/py/fmu_runner.py:646-650`）；line_trip 只需改 host 的 `scale_at`（`:589`）和 `TL_RUNS`（`:471-492`），内核零改动成立。

**遗留**
1. 已钉包内的 `model_manifest.json` 声明 `model_version "1.0.0"`、假设「governor integrator … live in the host」、局限「zero-eigenvalue equilibrium manifold (spec 3.3)」。全部 FMU 先例中，manifest 的 (model_id, model_version) 都等于 golden 的（gt001_l1 / fc001_l1 与其 golden 均为 1.0.0）。Q7 选 2.0.0 会首次打破这一点，须显式登记「包版本只覆盖内核；v2 的变化在 host」。
2. V312 §13（`V312_BACKEND_ADMISSION_CHECKLIST.md:177/178/181`）的「parity golden gt_tl_joint_v1」「8 Run × 29 列 139,432 值 0.0」，以及 `gt_tl_joint_parity.py` docstring 中 sin 大参数「|δ|max = 1.021 rad」销项，须按 v2 改写。§14（`:194`）的 golden 清单 5 → 6。
3. `tools/backend/fmu/build_fmu.py:134-175` 的 TL manifest 块、`.c`、`modelDescription.xml` 须声明零触碰，任何字节变化都要重钉。C-1（win64 构建并重钉）时是否顺带更新 manifest 文本和 model_version，须预先定。

**修复**：§4 项 9 补上述三点。Q7 加子项 (c)「golden 2.0.0 与 FMU manifest 1.0.0 分离的登记口径」。ROADMAP §4 条件项注明「V312 文字行（非重钉）」。

### R-B-08 · MINOR · line_trip 的键面和参数面欠定

**证据**
- 引擎的事件 magnitude 取自 `cfg.fault.params.magnitude`（`engine.js:2714-2716`），因此 SystemDef 必须给出 param 域。草案没写是可调还是固定 0.5（固定 0.5 才符合「双回线」语义），也没考虑零参数族这一替代（MG island_event 先例：magnitude / unit 为 null）。
- 单位 `p.u.`：事件单位不经 UNIT_DICT 校验，可用；但**禁止**加入 `systems.js` UNITS，否则七个系统的 model_hash 全变（`tests/engine-tl.test.js:192-193` 守卫同理）。
- defaultFaultFamily 取目录首族（`tests/core.test.js:257`、`engine-tl.test.js:178`），line_trip 须排在 line_fault 之后。
- SystemDef 的 fault id 须与 golden fault_id `tl_single_circuit_trip` 一致。
- 引擎触点：`engine.js:382`（族白名单）、`:2651`（EVENT_TYPE）、`:2658`（TARGET_SIGNAL）、buildEvents（无 EV-002）、`:2881`、因果模板 id。

**修复**：Q5 增加子项：param 域 / 零参数、单位落点、目录位置、fault id。

### R-B-09 · MINOR · oracle 独立性与 V-03 的耦合、GLJ 沿用口径未写清

**证据**：v1 规格 §4 项 2「不 import 任何既有 oracle」，而 mg001_combo_oracle 先例 import 了 mg001_oracle 的常量（`tools/oracle/mg001_combo_oracle.py:32`）。V-03 只对 oracle 自身文件字节取哈希（`oracle_base.py:22`），所以如果 v2 import v1，v1 被改动时只有 v1 自己在 DEFAULT_MODELS 中的 V-03 会报警。「GLJ-1…6 沿用」中，GLJ-4 的锚点全表和 GLJ-6 的门值必然要按 v2 重冻结，GLJ-2 的 r_line 须带上 s = 0.5。

**修复**：Q8 增加「全量复制（独立）/ 只读 import v1 常量」二选一；若选 import，与 Q9(a) 绑定。§4 项 6 改为「GLJ-1…6 形态沿用、数值 emit 轮重冻结」。

### R-B-10 · MINOR · golden 元数据计划缺项

**证据**：v1 规格 §4 项 8 对 schema v2 字段面逐项列出，v2 草案 §4 没有写：supersedes 字串（见 R-B-02）、approval 三字段引用哪条批准 CHG、model_provenance（按 V312 §14 应为 `fmu_l1_lumped_unvalidated`）。MODELS 行键 `gt_tl_joint_v2` 偏离功能后缀命名先例（`mg001_combo` / `gt001_comb`），可以接受；但 `verify_golden.py gt_tl_joint` 的 CLI 语义仍是 v1（`scripts/verify_golden.py:756`），须声明。

**修复**：§4 项 1/7 补上这四项。

### R-B-11 · MINOR · Q 清单与裁定章缺少以下用户决策

- **Q12** TL-001 SystemDef model_version 是否升位（影响 config_hash；GT Q12 先例否决过升位）；
- **Q13** Q10 的面 / 版本判定（breaking 与否；v1.20.0 还是 v2.0.0；是否重开 V1200 R1-5）——R-B-01；
- **Q14** line_trip 参数面——R-B-08；
- **Q15** FMU manifest 与 golden model_version 分离口径——R-B-07；
- **Q16** 旧包兼容回归和 TL I-11 套件的工具形态——R-B-03/04。

§10 裁定章须增 **R-TLV2-04**（八面 / 哈希面 / 版本知情确认）。

### R-B-12 · NOTE · §3 锚点不可复核

§3 锚点来自 scratchpad 原型，不入库，评审方无法复跑（V1200 B1-1 授权此做法，R-4 也已登记）。建议 v0.2 标明哪些锚点会升格为 GLJ-8/9/10 硬断言，并对 §3.1 中「是/否」逐位列，在 emit 轮以正式 oracle 复核后回填。

### R-B-13 · NOTE · 已核实无误的项

- 计数：golden 17→18（`data/golden/` 17 份）、MODELS 15→16、DEFAULT_MODELS 10→11 尾追加（`verify_golden.py:121-399`）✓。
- `oracle_base.py` 本体零改动：CONFORMANCE_REGISTRY 只有 3 条 legacy / documented（`:362-436`），「出生接入」指物理 import，不改注册表 ✓。
- EVENT_KEYS 零变化（`scenario.js:52`；族名按目录校验，`:297-300`）✓；scope / eval 零变化（`arena.js:112`）✓。
- v1 oracle 受 V-03 锚定，必须零改动 ✓。
- 补充一点：引擎没有 line_open 配置面（engine-tl.test 文件头，Q8=(i)），因此引擎侧的「调速器切换」实际就是无条件下垂；积分支只存在于 oracle 和 host 壳。v0.2 应写明这一点，避免第二批误增 config 键（那会是面③变更）。

---

## 第二批破坏清单（batch-2 break list）

| 文件 | 位置 | 会坏 / 须改的内容 |
|---|---|---|
| `tests/engine-tl.test.js` | :27 / :45 / :52 / :57 | golden 路径与 id → v2；8 → 9 Run；RUNS 增 joint_line_trip（引擎映射 7 → 8 局） |
| 同上 | :155 | `load_step δ ≈ −11.4° ±0.1`：v2 为 −11.54°，**FAIL** |
| 同上 | :158-161 | F-1 块：`P_gen_end < 0` **FAIL**（v2 为 21.0）；limitations 含 'F-1' **FAIL**（已删句） |
| 同上 | :165 / :174 / :178 / :199 | line_fault 因果 5 节点（模板改写时）；增 GT-001 拒绝 line_trip；默认族 line_fault；结尾文案 |
| `tools/oracle/gt_tl_joint_parity.py` | :27 + docstring | GOLDEN_PATH → v2；8 Run × 29 列 → 9 Run；\|δ\|max 销项；MEASURED_LINUX64 在 v2 上重测 |
| `tools/backend/py/fmu_runner.py` | :471-492 / :589 / :646-648 / :502 | TL_RUNS 增 joint_line_trip；scale_at 在 [20, ∞) 取 0.5；按 line_open 分支下垂 / 积分；docstring |
| `tools/run-g2.mjs` | :160-168 | 步 38 / 40 的 id 字串与注释（R-B-06） |
| `src/core/engine.js` | :382 / :388 / :442-452 / :2407-2445 / :2651 / :2658 / buildEvents / :2881 / :3072+ | 族白名单；报错文案；validateConfig 增 line_trip 守卫；simulateTL001 下垂 + isTrip；EVENT_TYPE；TARGET_SIGNAL；EV-001 only；因果占位符 |
| `src/core/systems.js` | R-B-05 全清单 + 新 fault 条目 + 新因果模板 | 只改 TL 本地，GT001 零触碰 |
| `scripts/verify_golden.py` | import / MODELS / DEFAULT_MODELS | v2 oracle import、新 MODELS 行、尾追加、注释块 |
| `tests/bundle.test.js` | 新夹具 | v1 TL 包导入回归（R-B-04） |
| `docs/FAULT_CATALOG.md` | §9 :378 等 | 「δ 最大 58.5°」及 gt_tl_joint_v1 引用 → v2 值；增 line_trip 行；:195 / :212 历史表 |
| `docs/V1_FACES.md` | §24 | 新增一行，点名哈希面 |
| `V312_BACKEND_ADMISSION_CHECKLIST.md` | §13 / §14 | 文字更新（R-B-07） |
| `ROADMAP.md` | §1 | golden 18 / 注册行 16 |
| README 当前版本段 | — | 随发布更新 |
| `tools/verify-i11-bitidentity.mjs` | 可选 | `--suite tl`（R-B-03） |
| `src/core/metrics.js` | :460 | 注释（计算零改动，R-B-04） |

**已核实不受影响**：`tools/e2e.mjs`、`tools/file-smoke.mjs`、`tools/ui-walkthrough.mjs`（只有 7 系统卡计数）、`tests/arena.test.js`、`tests/scenario.test.js`、`tests/core.test.js`（line_trip 追加在 line_fault 之后的前提下）、`tools/oracle/oracle_base.py`、`src/core/checks.js`（TL 检查与调速器形态无关）。
**不在本规格范围**：`tests/teaching.test.js` 的路径计数只在 S-3 增 TL 路径时变化（属 C-3 / S-3 验收）。

**文件结束**。TLV2_G2B_REVIEW_B（评审线 B，2026-11-28，对象 v0.1）。

---

## Round 2 (v0.2)

> **对象**：`TL001_V2_G2B_SPEC_DRAFT.md` **v0.2**（提交 59fc976）｜**日期**：2026-11-29｜**评审人**：B（治理 / 契约面）。
> **方法**：与第一轮相同，只读实读，本节为对原文件的追加。重点核对：`schema.js` scenarioView / validateScenarioConfig、`engine.js` normalizeConfig / validateConfig / modelManifest / compareRuns / buildEvents、`systems.js` defaultConfig 与 GT001.model.combustion、`registry.js` runHashInput、`bundle.js` 导出 / 导入、`scenario.js` hashProjection / buildRunConfig。

**判定：PASS-WITH-CONDITIONS(2)**（R-B2-01、R-B2-02 须落入 v0.3 正文；其余 MINOR / NOTE 可在 v0.3 文本闭合，也可列入第二批检查单）。
**R-B-01 BLOCKER 已消解**：改为新增轨键后，既有 TL-001 输入的 config_hash / model_hash / run_hash 不再变化。按 V1_FACES §3.2/§3.4 判定为 additive，前提是满足 R-B2-01 的四项实现约束。

### R-B-01 additive 判定的逐面核实

| 面 | 核实 | 结论 |
|---|---|---|
| run_hash 输入 | `registry.js:46-58`：只含 config_hash / model_hash / engine_version / t / signals / events / metrics / checks；**不含 cfg 本体与 causal**。integral 路径数值逐字不变，因此序列、事件、指标、检查都不变 | ✓ |
| model_hash | `engine.js:572-582`：具名九字段；`modelManifest` 按 systemId 缓存（`:552`）。droop 文本放进 `TL001.model.governor_droop`，不在九字段内；先例 `systems.js:2240` GT001.model.combustion、`:415/:730` capacity / electrochem 子对象同构 | ✓ |
| config_hash | `schema.js:112-153` scenarioView 是显式键表；hash.js 的 canonicalize 丢弃 undefined（`hash.js:49`）。只在 droop 时投影该键 ⇒ 缺省或显式 integral 的投影逐字节不变 | ✓（须满足 R-B2-01(i)） |
| config_hash 的 model_version | v0.2 Q7 保持 `1.0.0`，SystemDef 不升位（`schema.js:121`） | ✓ |
| scenarioHash | EVENT_KEYS / hashProjection 不变 ⇒ 既有场景哈希不变 | ✓（另见 R-B2-04） |
| GT-001 | 只改 TL 本地、GT001 对象零触碰，以 I-11 gt 46/46 兜底 | ✓ |
| golden | 17 份字节零触碰；v1 继续作为 integral 轨的引擎参照（与 fc001_v2 / gt001_v4 先例一致——R-B-02 闭合） | ✓ |
| 版本 | 新增键、新增族、新增 golden ⇒ V1_FACES §3.1 MINOR，v1.20.0 成立 | ✓ |

### line_trip「仅 droop 轨可用」规则

**判定为 additive**：
- 现行 `engine.js:382` 的 TL 族白名单不含 line_trip，所以不存在任何携带 line_trip 的既有合法输入。对新族设前置条件属于 closed-world 增长，没有收窄（先例：capacity_model=on 前置 thermal_model=on，`engine.js:351-353`）。
- 拒收须走 validateConfig 的结构化错误（`push('fault.family' | 'governor_model', …)`），不得静默降级为 integral。

### 第一轮各条处置核对

| 条目 | 状态 | 说明 |
|---|---|---|
| R-B-01 | **闭合**（附 R-B2-01 条件） | 见上表 |
| R-B-02 | 闭合 | supersedes 按 fc001_v2 / gt001_v4 体例；v1 仍可被引擎复现 |
| R-B-03 | 基本闭合 | I-11 `--suite tl` 的配置数写错，见 R-B2-07 |
| R-B-04 | **部分闭合** | 夹具 ✓；导入时轨键会丢失（R-B2-03）；对比页说法不准（R-B2-06） |
| R-B-05 | **部分闭合** | 「既有文本零改、GT001 零触碰」✓；droop 轨所需的教学文本没有落点（R-B2-02） |
| R-B-06 | 闭合 | 步内增加断言属面⑦「不在承诺内」（单步断言数可增长）；v1 判据保留，不发生翻转 |
| R-B-07 | 闭合 | manifest 与 golden 均为 1.0.0、manifest 零改、V312 文字更新（另见 NOTE R-B2-09） |
| R-B-08 | **部分闭合** | 零参数族的事件编码与引擎现状冲突（R-B2-05） |
| R-B-09 / 10 / 12 / 13 | 闭合 | — |
| R-B-11 | 闭合 | Q12–Q16 与 R-TLV2-04 已补；仍有遗漏，见 R-B2-08 |

### R-B2-01 · MAJOR · additive 证明的四项实现约束须写入 §5③（避免第二批无意破坏）

**证据**
- 现行 scenarioView 只接收 cfg，不知道所属系统（`schema.js:112`）；而 engine validateConfig 对未声明的顶层键不拒收。因此 `governor_model:'droop'` 这样的残留键在 GT-001 / FL-001 等配置上历来被接受且被忽略。如果投影条件只写「值 = droop」，这些输入的 config_hash 会变。
- 草案同时写了「增 `defaults.governor_model = 'integral'`」和「引擎不写默认值」。现有轨键全部遵循「声明即盖章」的惯例：`systems.js:3621-3630` 的 defaultConfig 与 `engine.js:188-212` 的 normalizeConfig 都会盖章，validateConfig 的轨守卫也按「已盖章、必有值」写（`engine.js:328-339` 要求值 ∈ 枚举）。若照搬这种守卫写法，缺省配置会被拒收，等于 breaking。

**修复**：§5③ 明写以下四条。
1. 投影条件为 `cfg.systemId === 'TL-001' && cfg.governor_model === 'droop'`。
2. validateConfig 规则：缺省 ⇒ 视为 integral 通过；出现 ⇒ 必须 ∈ {integral, droop}；非 TL 系统不新增拒收。
3. defaultConfig / normalizeConfig 都不盖章。并在以下两种做法中二选一：不在 `defaults` 中声明该键；或在 SystemDef 注释与 V1_FACES §24 行中登记「声明但不盖章」这一新惯例（面① 承诺内容里有「defaultConfig 盖章行为」一项）。
4. 第二批探针：TL 缺省配置与显式 `integral` 配置的 config_hash / run_hash 逐位相等；GT-001 配置带残留 `governor_model:'droop'` 时 config_hash 不变。两项均写入 engine-tl 断言。

### R-B2-02 · MAJOR · droop 轨的教学文本没有落点

**证据**：§5① 中 `governor_droop` 子对象只列了「假设 / 局限 / 方程 / level_on / summary_on」。但 droop 局在运行时实际会显示以下 integral 叙事，这些与 droop 结果相反：
- 因果模板 `tl-sensor-drift`（`systems.js:3427-3463`，含「调速器不停减燃料」「登记为域外角点 F-1」）；
- `tl-load-step` 的 mechanismSummary 和 n4（「积分调速…功率平衡流形」）；
- `tl-line-fault` 的 n4（`:3407` 附近，「调速器积分提供阻尼…流形」）；
- `TL_FAULT_OVERRIDES.sensor_drift`（`:3222`）；
- P_gen_cmd_kW 的公式（`:3204`）；
- questions[2]。

line_trip 还需要一个新的因果模板。这些文本都不进 run_hash / model_hash（registry.js:46-58 不含 causal，modelManifest 不含 causalTemplates / signals / faults），所以按轨选择不涉及哈希；但 v0.2 没有登记选择机制。

另外，droop Run 导出的证据包中，`model_manifest.json` 来自按系统缓存的 manifest（`engine.js:552`），内容仍是 integral 的假设与局限（含 F-1 句）。这与 FC electrochem on 轨的现状同构，属于已知局限，但须显式登记。

**修复**：
- `governor_droop` 子对象补「因果模板变体（sensor_drift / load_step / line_fault）+ line_trip 模板 + 故障描述覆盖 + P_gen_cmd 公式与定义」；
- 选择机制沿 cfg 感知派生（`levelFor` / `summaryFor`，`systems.js:2259-2268`；thermoTrackCard 挂载，`engine.js:3291`）；
- §8 增风险行：「droop Run 的证据包 model_manifest 仍描述 integral 轨——已知局限（electrochem 先例）」；
- 新文案须过 copy-guard。

### R-B2-03 · MINOR · 证据包往返会丢失轨键

**证据**：导出时 bundleConfig 用 scenarioView（`bundle.js:71-82`），droop Run 的 config.json 会带上 `governor_model: 'droop'` ✓。但导入重建 cfg 时只取回 `inertia_model`（`bundle.js:346-363`）。结果是导入的 droop Run 的 cfg 变成 integral：UI 的 levelFor / summaryFor 和 C-3 的 scope 回退会按 integral 处理，再次导出时还会丢掉该键（而 config_hash 仍是导入时记录的 droop 值）。此外 validateScenarioConfig（`schema.js:194` 起）还没有该键的枚举守卫。

**修复**：第二批增加两项：
- bundle.js 导入时还原 `governor_model`（照 inertia_model 行写）；
- validateScenarioConfig 增加枚举守卫（electrochem_model 守卫形态，`schema.js:226-232`）。

bundle.test 夹具除 v1 TL 包外，再加一个 droop 包的往返用例。

### R-B2-04 · MINOR · 从场景编排无法使用 droop 轨和 line_trip

**证据**：EVENT_KEYS 不变（`scenario.js:52`），buildRunConfig 也只透传 inertia / thermal / electrochem / capacity 四个轨键（`scenario.js:574-594`）。于是：
- 场景层无法选择 droop 轨；
- line_trip 能通过目录校验（`scenario.js:297-300`），但执行时必然被 validateConfig 拒收。

**修复**：二选一。
- (a) 按 electrochem / capacity 的 B-1(a) 先例：EVENT_KEYS +1，hashProjection 只在显式提供时取值，buildRunConfig 透传。既有 scenarioHash 不变，属 additive，§5③ 改写为「EVENT_KEYS +1」。
- (b) 声明 droop 轨与 line_trip 在场景层不可用，场景解析时对 line_trip 给出结构化拒收，并补一条 scenario.test 负例。

列为新 Q18。

### R-B2-05 · MINOR · line_trip 零参数族的事件编码与引擎现状冲突

**证据**：`engine.js:2713-2716` 规定零参数族（`def.params.length === 0`）的事件 magnitude / unit 为 **null / null**（mg001_v1 的 island_event golden 同源）。§2 却写「magnitude 固定 0.5、unit ''」。golden EV-001 与引擎事件面必须一致，engine-tl 会断言事件字段。

**修复**：二选一并写进 §2。
- (a) 沿 null / null 先例，0.5 只放在 golden fault 块的 `p_elec_scale` 中；
- (b) 为 TL line_trip 加一条显式分支，magnitude 写 0.5，并登记偏离零参数先例。

推荐 (a)。

### R-B2-06 · MINOR · 对比页说法不准：跨轨对比会误归因

**证据**：`engine.js:3580-3625` 的 compareRuns 只检查 model_hash、engine、时钟、初始条件、负载曲线和观测定义，**不检查轨键**。integral 基准对 droop 故障 Run 会全部通过，「model_hash 一致」成立，差异会被归因于故障，实际却混入了调速器形态的差异。GT 的 inertia_model 存在同样的缺口（先例），但 §5 把它写成了优点（「model_hash 相同，比对走既有白名单」）。

**修复**：二选一。
- 增加一项 additive 检查 `governor-model`：两 Run 轨不同则判 fail（禁止归因）。既有 Run 对的结论不变（都为缺省 integral）。
- 或在 §5 证据包行改写为已知局限并登记。

### R-B2-07 · MINOR · I-11 `--suite tl` 的配置集表述有误

**证据**：引擎没有 line_open 配置面（`tests/engine-tl.test.js:10-11`），只能复现 v1 八局中的 7 局，standalone 只存在于 oracle 侧，所以 §5 哈希行的「v1 八配置」不准确。另外，基线快照工具须先加上 `--suite tl`，再在 v1.19.x 提交的 detached worktree 中「复制当前工具后运行」（I-11 README §3 / §8.1 的流程）。

**修复**：套件写为 7 个引擎映射配置 + TL 默认配置（line_fault 默认参数）+ 显式 `integral` 孪生配置（须与缺省配置相等）。基线生成流程写入 §5。

### R-B2-08 · NOTE · 批准轮还缺的确认项（Q 清单遗漏）

- **Q3 偏离 V1200 R1-1**：R1-1 原文为「纯下垂（瞬时）」，现改为一阶滞后 T_g。Q13 只点名了 R1-3，应扩为「对 R1-1 / R1-3 的改向确认」。
- **V1200 R0-4「升 approved 前先消除 F-1」**：现在只在 droop 轨成立，默认路径（integral）仍保留 F-1。须新增 **Q17**：TL 的 UI 预设 / 系统页默认 Run 是否改为显式 droop（只改 UI 构造的配置，不改引擎缺省，所以不涉及哈希面）。还须写明 C-3 的 scope.classify 以 `governor_model === 'droop'` 为 approved 条件（面⑥ additive）。
- **Q18**：场景层可达性，见 R-B2-04。
- **Q19**：line_trip 事件编码，见 R-B2-05。
- R-TLV2-04 已在列 ✓。

### R-B2-09 · NOTE · 文字登记项

- 已钉 FMU 包 manifest 中的「zero-eigenvalue equilibrium manifold (spec 3.3)」只对 integral 轨成立，V312 §13 第二批更新文字时须注明。
- 本波面①②③④⑦ 都有 additive 增长，V1_FACES §24 须加一行（ROADMAP §4 条件项），§5 尚未写明。
- FAULT_CATALOG §9 中既有的 line_fault 行**保持不变**：v1 integral 轨仍有效，只新增 line_trip 行与 droop 轨说明。

### 第二批破坏 / 改动清单（增轨方案修订版——取代第一轮清单）

| 文件 | 改动 | 既有断言 |
|---|---|---|
| `tests/engine-tl.test.js` | **只追加**：v2 golden 块（droop 配置 `governor_model:'droop'`，8 个引擎映射局含 joint_line_trip）；守卫：line_trip ∧ integral 拒收、GT-001 拒收 line_trip、governor_model 枚举、缺省 ≡ 显式 integral 哈希、非 TL 残留键哈希不变（R-B2-01）、UNITS 不含 `p.u.` 源级守卫；结尾文案 | **全部保持通过**（:155 −11.4°、:158-161 F-1、:178 默认族——integral 路径不变） |
| `tools/oracle/gt_tl_joint_parity.py` | 增 v2 判据（第二份 golden，壳加轨参数——v1 / v2 的 Run key 同名会冲突，须分两次调用或给 key 加命名空间）；v2 在 linux64 实测后才写入门值 | v1 判据保持 |
| `tools/backend/py/fmu_runner.py` | 轨参数（如 `--governor droop`）；droop 分支（下垂 + 一阶滞后，line_open 局仍用积分）；TL_RUNS_DROOP 9 局；line_trip 的 scale_at | integral 8 局逐字不变 |
| `tools/run-g2.mjs` | 第 38 / 40 步 id 字串（判据扩展） | 计数 40 不变 |
| `src/core/engine.js` | validateConfig 的 governor_model 守卫（R-B2-01(ii)）+ line_trip 前置条件；`:382` 族白名单；simulateTL001 按轨分派（integral 逐字不变）；EVENT_TYPE / TARGET_SIGNAL；buildEvents（零参数编码，R-B2-05）；因果卡按轨选模板（R-B2-02）；compareRuns 可选加 `governor-model` 检查（R-B2-06）；**normalizeConfig 不盖章** | — |
| `src/core/schema.js` | scenarioView 条件投影（R-B2-01(i)）；validateScenarioConfig 枚举守卫（R-B2-03） | — |
| `src/core/bundle.js` | 导入时还原 governor_model（R-B2-03） | — |
| `src/core/scenario.js` | 仅当 Q18 = (a)：EVENT_KEYS +1、hashProjection 显式取值、buildRunConfig 透传；`tests/scenario.test.js` 增源级白名单断言 | 既有 scenarioHash 不变 |
| `src/core/systems.js` | `TL001.model.governor_droop` 子对象（含 R-B2-02 全部文本）；line_trip 故障条目（排在 line_fault 之后）；TL 的 levelFor / summaryFor；**既有 TL 文本与 GT001 零改** | — |
| `scripts/verify_golden.py` | import v2 oracle；MODELS `gt_tl_joint_droop`；DEFAULT_MODELS 尾追加 | `gt_tl_joint` 行不变 |
| `tools/verify-i11-bitidentity.mjs` + 基线文件 | `--suite tl`（R-B2-07）；TL 基线归档 | legacy / gt 套件不变 |
| `tests/bundle.test.js` | v1 TL 包导入夹具 + droop 包往返 | — |
| `src/core/scope.js` | 仅 C-3：TL ∧ droop ⇒ approved（面⑥ additive） | 既有分类不变 |
| 文档 | FAULT_CATALOG §9 增行；V1_FACES §24 增行；V312 §13 / §14 文字；ROADMAP §1（golden 18 / 注册行 16）；README | 既有 line_fault 行不变 |

**已核实不受影响**：`tests/core.test.js`（默认族仍为 line_fault）、`tests/registry.test.js`（runHashInput 不变）、`src/core/checks.js` / `src/core/metrics.js`（TL 检查与指标都和调速器形态无关：检查只有 sampling / conservation / gt-energy-consistency / gt-bat-envelope / units / soc / event-window / energy-balance）、e2e / file-smoke / ui-walkthrough、arena 测试、`tools/oracle/oracle_base.py`、v1 oracle 与 v1 golden。

**文件结束（Round 2）**。
