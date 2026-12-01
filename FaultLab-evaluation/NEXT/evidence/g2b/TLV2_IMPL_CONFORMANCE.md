# TLV2 第二批实现符合性审查（V1200 Q-B2-4(b) / Q-B2-10(a)）

> **审查形态**：独立子 agent，只读；对照 `TL001_V2_G2B_SPEC_APPROVED` v1.0 §1/§2/§4/§5/§6/§9、`TLV2_G2B_REVIEW_B`
> 第二批改动清单（增轨修订版）、`V1200_WAVE_DESIGN` §5（Q-B2-1…12、§5.6 D-1…D-7 / Q-C1…C4）、`DATA_CONTRACT_SPEC` 附录 B。
> **审查范围**：`b2f5dc4..54cbc5d`（B2-0…B2-5），并核读审查期间新增的 `fc6f7b3`（B2-6 文档）/ `0430a44`（裁定注释）。
> **日期**：2026-12-01。**处置**：Lead Agent（§3）。

## 1. 审查结论

**PASS-WITH-CONDITIONS(3)**——BLOCKER 0、MAJOR 0；发布前条件 3 项（R-C-01/02/03，均 MINOR）；另 MINOR 建议 1 项（R-C-04）+ NOTE 8 项。
既有输入 config_hash / model_hash / run_hash 零变化（I-11 三套逐位全等）；R-B2-01 ①–④ 均落实且有探针；defaultConfig / normalizeConfig 零 diff；
model_hash 九字段与 UNITS 零触碰。

## 2. 审查方机检（摘要）

| 命令 | 结果 |
|---|---|
| 单元测试 25 文件 | 全部 rc=0（engine-tl 1101、bundle 501、scenario 500、teaching 311、schema 333 …；FAIL 合计 0） |
| I-11 tl / legacy / gt | 9/9 · 27/27；12/12 · 36/36；46/46 · 138/138 全等 |
| `verify_golden.py`（默认十一） | rc=0；`gt_tl_joint_droop` 50/50；`gt_tl_joint`（v1）45/45（gt001_fmu / gt001_fmu_comb 的 V-03 信息项 fail 为既有状况——b2f5dc4 复跑同现，与本批无关） |
| v2 oracle `--self-check` | GLJ-1…12 12/12 pass |
| copy-guard | 43 patterns 零命中 |
| gt_tl_joint parity | v1 0.0（139,432 值）/ v2 0.0（156,861 值） |
| run-g2 步数 | 40 → 40（仅第 38 / 40 步 id 字串扩展） |

## 3. 发现与 Lead 处置

| # | 级别 | 发现 | 处置 |
|---|---|---|---|
| R-C-01 | MINOR（条件） | GLJ-6 分通道：`eta_cycle_pct` 被归入状态通道，状态门余量仅 ×2.07（0.0242 / 0.05），与规格「实测 ×≥10」及 R-A2-02 原表（eta 属指令域）不符 | **已修**：`COMMAND_CHANNELS` 增 `eta_cycle_pct`；状态通道 worst = T3 2.383e-3（×21）、指令域 0.103（门 1.5）；oracle 源哈希变化 ⇒ golden 重 emit（9 Run 序列逐值不变，仅 generated_by / sha 侧车变化；尚未发布） |
| R-C-02 | MINOR（条件） | droop 轨健康局 / 无模板回退的因果卡把积分轨专属条目（A-tl-manifold、F-1 局限句）与 droop 条目拼接，互相矛盾；summaryFor(droop) 为追加 | **已修**：SystemDef `TL001.modelViewFor(cfg)`（droop ⇒ 剔除 A-gov-integral / A-gt-antiwindup-clamp / A-tl-no-damping / A-tl-manifold 与 F-1、「扩展预览」两条局限，再追加子对象条目；新增 `A-tl-no-damping-droop`）；engine buildCausal 与首页模型抽屉共用；summary_on 改为替换全文；静态 model 字段零改动（model_hash 不变）；engine-tl 增 5 断言 |
| R-C-03 | MINOR（条件） | approved_tl 负载域 {20, 30} kW 相对 Q-B2-3(a)「默认初值」为放宽；用户确认未入裁定表 | **已落**：V1200 §5.4 增 R-B2-07 裁定行；发布 CHG 附注；model_id 措辞勘注（Q-B2-3(a) 原文「gt.sync.tl.l0」为 golden id，判定条件按 SystemDef `tl.transmission.l0`——实现正确） |
| R-C-04 | MINOR（建议） | UI 基准 Run 复用不比对 governor_model ⇒ 升级用户的积分轨基准会被 droop 试验复用 | **已修**：`store.ensureBaselineInternal` 增 `governor_model`（缺省 ≡ integral）比对 |
| R-C-05 | NOTE | 旧包缺键且无推断规则时静默回落默认轨 | **已修**：写入 importWarnings（DATA_CONTRACT_SPEC 附录 B B-5 口径） |
| R-C-06 | NOTE | 导入侧以未入哈希的实现字段（tracks / fault.family）为准，篡改可改轨标签或绕过 bias 校验（既有缺口，B2-0c 略扩面） | **登记**：ROADMAP §2 新候选 C-9「导入侧 config_hash 一致性复核」（`hash(scenarioView(还原 cfg)) === manifest.config_hash`） |
| R-C-07 | NOTE | line_trip 静默接受 t_clear_s | **已修**：validateConfig 结构化拒收（新族无旧合法输入——additive）；engine-tl 增断言 |
| R-C-08 | NOTE | 既有断言修改清单（scenario 样例 3→4、teaching / e2e / file-smoke 8→9、bundle 汇总块位移）均有裁定支撑；teaching.test 结尾文案陈旧 | **已修**文案；scenario 样例计数变更登记为 Q-B2-9(a) 落地载体（超出评审 B 原清单，已在 §5.4 B2-4 行登记） |
| R-C-09 | NOTE | Q-B2-9(a) 落地形态 = TL 内置样例 + 教学路径第⑤步（场景页无「新建事件卡」入口） | **登记**（本表） |
| R-C-10 | NOTE | GLJ-12 line_fault 1.0 s 角点门 1.5 Hz 偏宽（实测 1.163） | **已收紧**至 1.2 Hz（R-A2-05 原建议） |
| R-C-11 | NOTE | 场景层不接受 TL actuator t_clear_s（既有行为） | 不处理（第二批未触及；可入后续候选） |
| R-C-12 | NOTE | FaultLab.html 未随 0430a44 重建 | 发布轮重打包（本批收口） |

**复审**：无 BLOCKER ⇒ 按 Q-B2-10(a) 不需复审；条件项修复由发布门（单测 / I-11 / verify / run-g2 ×2）机检覆盖。

**文件结束**。
