# TLV2 B2-1 emit 记录 — gt_tl_joint_v2（droop 轨）oracle + golden + verify 注册

> V1200 第二批 B2-1（CHG-20261130-02 执行设计；规格 TL001_V2_G2B_SPEC_APPROVED v1.0，CHG-20261130-01）。
> 环境：Linux x86_64 / Python 3.13（`python -I`）。行为与数值集总参数演示模型（未经实验/硬件验证）。

## 1. 产物

| 项 | 值 |
|---|---|
| oracle | `tools/oracle/gt_tl_joint_v2_oracle.py`（全量独立——不 import v1 oracle；仅 oracle_base 机制层） |
| oracle_source_sha256（V-03） | `ae534f27c98e5a602e4be6e0aca6f4252a2ada091b70e3a91fed133d1c383bf9`（首版 `6b18d191…`——R-C-01 前） |
| golden | `data/golden/gt_tl_joint_v2.json`（3,973,325 B；9 Run × 30 列；supersedes = v1 字串；model_version 1.0.0；governor_model droop） |
| golden_sha256 | `190e124592ab0bbed4afddcd91afe35d38c093b704835d4b2433db30e3f00402`（首版 `84358662…`——序列同） |
| verify 注册 | MODELS `gt_tl_joint_droop`（注册行镜像 gt_tl_joint，零新 gate 分支）；DEFAULT_MODELS 尾追加（十一 golden）；`gt_tl_joint` 维持指 v1 |

**重 emit（2026-12-01，符合性审查 R-C-01 / R-C-10）**：oracle 改 GLJ-6 通道归类与 GLJ-12 角点门 ⇒ 源哈希变化 ⇒ golden 重 emit；
9 Run 序列 / 指标 / 事件逐值不变（仅 generated_by 与 sha 侧车变化）。现行 oracle_source_sha256 / golden_sha256 见下方 §1 表已更新。

emit 次数说明：首次 emit 后 verify 注册行要求 `_oracle_source_sha256()` 接口（v1 oracle 同名函数），补入后源哈希变化 ⇒
**重 emit 一次**（首版 golden 未入库、未被引用）。

## 2. 自检 GLJ-1…12（实测）

| 检查 | 实测 | 门 |
|---|---|---|
| GLJ-1 设计点 | 1.42e-14 | 1e-9 |
| GLJ-2 恒等式 | r_true 0 / r_line 0（含 scale s）/ slip 3.38e-4 rad / EQ-GTL1-12 0.0994 kJ | 1e-9 / 1e-9 / 5e-3 / 5.0（v1 门沿用；实测 ×14.8 / ×50） |
| GLJ-3 网格事件 | 0.0；line_trip 事件 magnitude / unit = null | 1e-9 |
| GLJ-4 锚点 | 0.0（含 line_trip post 行 s = 1/2 缩放） | 1e-9 |
| GLJ-5 standalone 交叉 gt001_v3 | 0.0 | 1e-9 |
| GLJ-6 半步自收敛（line_fault + line_trip） | 状态通道 **0.00238（line_fault:T3_out_K）**/ 指令域 0.103（line_fault:Q_fuel_kW）——符合性审查 R-C-01 后 eta_cycle_pct 归指令域（首版 0.0242 / 余量 ×2） | 0.05 / 1.5 |
| GLJ-7 有限性 / Δf 域 / 包络 | 全有限；标准域 max 0.164 Hz（load_step）；故障窗 0.629 Hz；T3 ≥ 735 K（F-1 角点删除） | 1.0 Hz |
| GLJ-8 line_trip 终点 | δ 4.9e-11 rad / P_elec 1.1e-9 kW | 1e-6 |
| GLJ-9 droop 稳态 | sensor u_end 1.9e-10 / load_step P_elec 6.5e-10 | 1e-6 |
| GLJ-10 三局 ≡ v1 逐位 | 54,090 值逐位相等；f ≡ 50.0 | 逐位 |
| GLJ-11 终点闭合 | 最大 2.45e-9 rad（actuator_clear）；其余 ≤ 1.3e-12 | 1e-8 |
| GLJ-12 参数角点 | sensor b = 1.0：T3_min 994.8 K、P_gen 15.009、u 17.500；load_step 20 kW：|Δf| 0.329、P_elec_end −20.000；line_fault 1.0 s：|Δf| 1.163（R-5；门 1.5 → 1.2——R-C-10）、δ_max 130.4°（不失步）、闭合 3e-13 | 规格 §4 项 6 |

## 3. §3 原型锚点复算比对（Q-B2-7）

9 Run × 9 列（u_end / P_gen_end / P_elec_end / δ_end / δ 峰 / f 区间 / T3 区间）正式 oracle 值全部落在规格 §3 表的
显示精度以内——**无超过 1e-4 的偏差**，按 Q-B2-7(a) 以正式值入证据、规格不改。代表值：sensor_drift u_end 22.75000 /
P_gen 22.00275；line_trip δ_end 23.5782°、δ 峰 25.9226°、f ∈ [49.977503, 50.103825]；line_fault δ 峰 58.1680°。

## 4. 回归

`verify_golden.py gt_tl_joint_droop` 50 pass / 0 fail；无参默认（十一 golden）exit 0；`gt_tl_joint`（v1）exit 0；
既有 17 份 golden 字节零触碰（`git status data/golden` 仅新增 v2 两文件）。
