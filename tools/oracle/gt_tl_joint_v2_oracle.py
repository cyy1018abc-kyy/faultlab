# -*- coding: utf-8 -*-
"""gt_tl_joint_v2_oracle.py — TL 联合轨 v2（droop 调速器轨 + line_trip 新族）独立 oracle
（V1200 第二批 B2-1；规格 CHG-20261130-01 批准，执行设计 CHG-20261130-02）。

规格权威文本（唯一）：FaultLab-evaluation/NEXT/TL001_V2_G2B_SPEC_APPROVED.md v1.0（「v2 规格」，
只写对 TL001_FMU_G2B_SPEC_APPROVED v1.0「v1 规格」的差异）：
  - §1.2 droop 轨调速器（host 子步 ①；线路状态为 Run 常量）：
      接通（line_open = false，含 line_fault / line_trip 期间）——下垂 + 一阶滞后：
        u_tgt  = clamp(u_ref − K_D·(f_gov − 50), 0, 40)
        u_next = u + α·(u_tgt − u)，α = 1 − exp(−h/T_g)（每 Run 计算一次；指数精确离散）
      断开（line_open = true——joint_gt_standalone）——v1 积分原式（等时孤网，GLJ-5 守卫不变）；
      f_gov 取子步起点 f（monitor ∧ sensor_drift ⇒ 健康频率 f，否则 f + b）；u_eff = min(u_next, u_cap)。
  - §1.3 参数：K_D = 7.5 kW_eq/Hz、T_g = 0.5 s、u_ref = 25 kW_eq、K_i = 2.0（仅 line_open）；
    约束 K_D·b_max ≤ 18（b_max = 1.0 Hz）。
  - §2 line_trip：X_line = 3.2 Ω 改读为两回 6.4 Ω 并联（数值不变）；t ∈ [20, ∞) 一回无故障永久跳开
    ⇒ p_elec_scale = 1/2；零参数族（事件 magnitude / unit = null / null）；Run joint_line_trip
    （出口基线 demand0 = 20）。
  - §4 golden：gt_tl_joint_v2（droop 轨 9 Run × 30 列）；supersedes 字串；model_version 1.0.0；
    gate 十二键沿用 v1 值；自检 GLJ-1…12（项 6）。
  - 物理链（GT EQ-GTL1-1..6/8 + 联合 EQ-GTL1-7 + TL-EQ-1/3/5、RK4 y=[f,T3,δ]、h = 0.01、u_eff /
    demand / p_elec_scale 子步冻结、P_elec 逐 stage 现算）与 v1 规格 §1.3–§1.5 相同——本文件按批准文本
    **全量独立转写**。

独立性声明（v2 规格 §4 项 2 / Q8=(a)）：不 import src/**、不 import 任何既有 oracle（含 v1
gt_tl_joint_oracle——仅 oracle_base 机制层）；Python stdlib（python -I）。GLJ-5 只读 gt001_v3.json、
GLJ-10 只读 gt_tl_joint_v1.json（JSON 字节，不触碰其 oracle——V-03 无涉）。

用法：
  python -I tools/oracle/gt_tl_joint_v2_oracle.py --self-check    # GLJ-1…12 自检（exit 0/2）
  python -I tools/oracle/gt_tl_joint_v2_oracle.py --emit          # golden emit（先自检，失败 exit 2）
  python -I tools/oracle/gt_tl_joint_v2_oracle.py --summary       # 自检 + 标量/指标/锚点摘要
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import oracle_base  # noqa: E402  机制层（V-03/approval/sidecar/resolve_run_spec/check_record）

GOLDEN_ID = "gt_tl_joint_v2"
MODEL_ID = "gt.sync.tl.l0"
MODEL_VERSION = "1.0.0"               # v2 规格 Q7=(a)：语义由 golden_id 承载
METHOD_ID = "gt_tl_joint_droop_rk4_dt0.01"
METHOD_VERSION = "1.0.0"
APPROVED_BY = ("user（2026-11-30 CHG-20261130-01 规格批准——TL001_V2_G2B_SPEC_APPROVED v1.0；"
               "第二批执行设计 CHG-20261130-02）")
APPROVED_AT = "2026-11-30T00:00:00Z"
PROVENANCE = "fmu_l1_lumped_unvalidated"
SUPERSEDES = "gt_tl_joint_v1（integral 调速器轨，字节冻结留档；integral 轨继续以 v1 为参照）"
GOVERNOR_MODEL = "droop"

# ---------------------------------------------------------------------------
# GT 侧冻结常量（GTL1 §2.1 批准规格——值零改动）
# ---------------------------------------------------------------------------
T1_K = 288.15
P1_KPA = 101.325
CP_A = 1.005
GAMMA_A = 1.4
A_C = (GAMMA_A - 1.0) / GAMMA_A
CP_G = 1.148
GAMMA_G = 4.0 / 3.0
A_T = (GAMMA_G - 1.0) / GAMMA_G
PIC0 = 8.0
EPS_C = 0.82
EPS_T = 0.86
BETA_B = 0.04
LHV = 50000.0
ETA_B = 0.99
ETA_M = 0.95
T3D_K = 1173.0
TAU_3 = 2.0
KJ = 5.0
F0 = 50.0
KI = 2.0                 # 积分增益——仅 line_open（v2 §1.3）
K_BAT = 24.0
P_BAT_REF = 5.0
CAP_KWH = 40.0
K_F = 4.070531454334211
MDOT_A = 0.144299140389011
C_3 = 0.335983796442745
MDOT_G0 = 0.146334406116178

# ---------------------------------------------------------------------------
# TL 侧参数（v1 规格 §1.4；v2 §2 两回线改读——数值不变）
# ---------------------------------------------------------------------------
V_RATED = 400.0
V_INF = 400.0
X_LINE = 3.2             # Ω——两回 6.4 Ω 并联等值（v2 §2）
X_LINE_CIRCUIT = 6.4     # Ω/回
N_CIRCUITS = 2
S_BASE = 25.0
Z_BASE = 6.4
P_MAX0 = V_RATED * V_INF / X_LINE / 1000.0   # 50 kW
P_GEN0 = 25.0
TWO_PI = 2.0 * math.pi

# ---------------------------------------------------------------------------
# droop 轨调速器参数（v2 §1.3——Q2/Q3/Q4 定案）
# ---------------------------------------------------------------------------
K_D = 7.5                # kW_eq/Hz（输出功率 5% 调差）
T_G = 0.5                # s（一阶滞后）
U_REF = 25.0             # kW_eq（设计点常数）
B_MAX_HZ = 1.0           # SystemDef sensor 幅值上限
assert K_D * B_MAX_HZ <= 18.0, "v2 §1.3 约束 K_D·b_max ≤ 18"

DURATION_S = 60.0
DT_S = 0.1
N_SAMPLES = int(round(DURATION_S / DT_S)) + 1   # 601
DT_INT = 0.01
T_START = 20.0
LOAD0_KW = 30.0
LOAD_EXPORT_KW = 20.0
SOC0_PCT = 60.0
V_BUS = 400.0
U0_CMD = 25.0
TRIP_SCALE = 1.0 / N_CIRCUITS   # n_remaining / n_total = 1/2（v2 §2）

FAMILY_NONE = "none"
FAMILY_SENSOR = "sensor_drift"
FAMILY_LOAD = "load_step"
FAMILY_ACT = "actuator_fault"
FAMILY_LINE = "line_fault"
FAMILY_TRIP = "line_trip"
FAULT_ID_SENSOR = "speed_sensor_bias"
FAULT_ID_LOAD = "load_step_10kW"
FAULT_ID_ACT = "fuel_valve_stuck"
FAULT_ID_LINE = "tl_line_3ph_short"
FAULT_ID_TRIP = "tl_single_circuit_trip"

#: 30 列（v1 规格 Q7=(a) 同集；v2 零新信号）
SERIES_IDS = [
    "t",
    "f_true_Hz", "f_meas_Hz", "n_meas_rpm",
    "P_gen_true_kW", "P_gen_meas_kW", "P_gen_cmd_kW",
    "P_bat_true_kW", "P_bat_meas_kW",
    "P_load_demand_kW", "P_load_served_kW", "P_rotor_kW",
    "V_bus_V", "SOC_true_pct", "SOC_est_pct",
    "r_true_kW", "f_channel_diff_Hz", "valve_cmd_pct", "valve_meas_pct",
    "T3_out_K", "T2_out_K", "p2_out_kPa", "T4_out_K",
    "Q_fuel_kW", "P_comp_kW", "P_turb_kW", "eta_cycle_pct",
    "delta_rad", "P_elec_kW", "omega_rad_s",
]
#: GLJ-6 分通道（v2 §4 项 6——R-A2-02）：指令域通道；其余（f / T3 / δ 及派生）为状态通道。
#: eta_cycle_pct = P_gen / Q_fuel 为指令域派生量——按 R-A2-02 原表（TLV2_G2B_REVIEW_A.md）归入指令域（符合性
#: 审查 R-C-01：规格正文括注漏列 eta；归类后状态通道 worst = T3 2.38e-3，余量 ×21 满足「实测 ×≥10」）。
COMMAND_CHANNELS = ("P_gen_cmd_kW", "Q_fuel_kW", "valve_cmd_pct", "valve_meas_pct", "eta_cycle_pct")


def _run(key, role, fb, family, magnitude, unit, fault_id=None, demand0=LOAD0_KW,
         line_open=False, t_clear=None):
    spec = {"key": key, "role": role, "feedback_mode": fb, "family": family,
            "faulted": family != FAMILY_NONE, "magnitude": magnitude, "unit": unit,
            "fault_id": fault_id, "demand0_kW": demand0, "line_open": line_open,
            "inertia_model": "thermo", "governor_model": GOVERNOR_MODEL}
    if t_clear is not None:
        spec["t_clear_s"] = t_clear
    return spec


#: 9 Run（v2 §4 项 3：v1 八局在 droop 轨重出 + joint_line_trip）
RUNS = [
    _run("joint_healthy", "baseline", "closed_loop", FAMILY_NONE, 0.0, ""),
    _run("joint_load_step", "fault", "closed_loop", FAMILY_LOAD, 10.0, "kW", FAULT_ID_LOAD),
    _run("joint_sensor_drift", "fault", "closed_loop", FAMILY_SENSOR, 0.3, "Hz", FAULT_ID_SENSOR),
    _run("joint_actuator_fault", "fault", "closed_loop", FAMILY_ACT, 50.0, "%", FAULT_ID_ACT),
    _run("joint_actuator_clear", "fault", "closed_loop", FAMILY_ACT, 50.0, "%", FAULT_ID_ACT,
         t_clear=35.0),
    _run("joint_monitor_only", "monitor", "monitor", FAMILY_SENSOR, 0.3, "Hz", FAULT_ID_SENSOR),
    _run("joint_line_fault", "fault", "closed_loop", FAMILY_LINE, 0.5, "s", FAULT_ID_LINE,
         demand0=LOAD_EXPORT_KW, t_clear=20.5),
    # line_trip：零参数族（v2 §2 / Q14 / Q19）——事件 magnitude / unit = null / null
    _run("joint_line_trip", "fault", "closed_loop", FAMILY_TRIP, None, None, FAULT_ID_TRIP,
         demand0=LOAD_EXPORT_KW),
    _run("joint_gt_standalone", "baseline", "closed_loop", FAMILY_NONE, 0.0, "", line_open=True),
]

#: gate 十二键沿用 v1 值（v2 §4 项 4——引擎↔oracle 双实现实测复核于 B2-2）
TOLERANCES = {
    "gate": {
        "tier": "T-B",
        "f_Hz_atol": 1e-4,
        "n_rpm_atol": 1e-2,
        "T_K_atol": 1e-2,
        "p_kPa_atol": 1e-9,
        "P_kW_rtol": 1e-6,
        "P_kW_atol": 1e-3,
        "E_kWh": 1e-6,
        "SOC_pp": 1e-5,
        "r_true_kW": 1e-9,
        "t_s": 1e-9,
        "delta_rad_atol": 1e-6,
        "omega_rad_s_atol": 6e-4,
    },
}


def _oracle_source_sha256():
    """V-03 源哈希（verify_golden 注册行接口——oracle_base 机制层）。"""
    return oracle_base.oracle_source_sha256(os.path.abspath(__file__))


def js_clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def build_time_grid():
    return [i * DT_S for i in range(N_SAMPLES)]


def delta_eq(demand0):
    """δ₀ = arcsin((P_gen0 + P_bat_ref − demand0)/P_max0)（v1 规格 §1.4 / Q3）。"""
    return math.asin((P_GEN0 + P_BAT_REF - demand0) / P_MAX0)


# ---------------------------------------------------------------------------
# 联合代数链（GT EQ-GTL1-1..6/8 + EQ-GTL1-7 联合修订行 + TL-EQ-1/3/5）
# ---------------------------------------------------------------------------
def joint_rhs(fv, t3v, dv, u_eff, demand, scale, line_open):
    pi_c = PIC0 * (fv / F0) ** 2
    p2 = pi_c * P1_KPA
    t2 = T1_K * (1.0 + (pi_c ** A_C - 1.0) / EPS_C)
    q_f = K_F * u_eff
    mdot_f = q_f / LHV
    mdot_g = MDOT_A + mdot_f
    p3 = (1.0 - BETA_B) * p2
    pi_t = p3 / P1_KPA
    t4 = t3v * (1.0 - EPS_T * (1.0 - pi_t ** (-A_T)))
    p_comp = MDOT_A * CP_A * (t2 - T1_K)
    p_turb = mdot_g * CP_G * (t3v - t4)
    p_gen = ETA_M * (p_turb - p_comp)
    p_bat = P_BAT_REF - K_BAT * (fv - 50.0)
    v_gen = (fv / F0) * V_RATED
    p_elec = 0.0 if line_open else scale * (v_gen * V_INF / X_LINE) * math.sin(dv) / 1000.0
    p_rotor = p_gen + p_bat - demand - p_elec
    return {"t2": t2, "p2": p2, "t4": t4, "p_comp": p_comp, "p_turb": p_turb,
            "p_gen": p_gen, "p_bat": p_bat, "p_rotor": p_rotor, "q_f": q_f,
            "mdot_g": mdot_g, "v_gen": v_gen, "p_elec": p_elec,
            "dfdt": (p_rotor / KJ) * (F0 / fv),
            "dt3": (ETA_B * q_f - mdot_g * CP_G * (t3v - t2)) / C_3,
            "ddelta": TWO_PI * (fv - F0)}


def rk4_substep(f, t3, d, u_eff, demand, scale, line_open, h):
    a = joint_rhs(f, t3, d, u_eff, demand, scale, line_open)
    b = joint_rhs(f + 0.5 * h * a["dfdt"], t3 + 0.5 * h * a["dt3"], d + 0.5 * h * a["ddelta"],
                  u_eff, demand, scale, line_open)
    c = joint_rhs(f + 0.5 * h * b["dfdt"], t3 + 0.5 * h * b["dt3"], d + 0.5 * h * b["ddelta"],
                  u_eff, demand, scale, line_open)
    e = joint_rhs(f + h * c["dfdt"], t3 + h * c["dt3"], d + h * c["ddelta"],
                  u_eff, demand, scale, line_open)
    f_n = f + h / 6.0 * (a["dfdt"] + 2.0 * b["dfdt"] + 2.0 * c["dfdt"] + e["dfdt"])
    t3_n = t3 + h / 6.0 * (a["dt3"] + 2.0 * b["dt3"] + 2.0 * c["dt3"] + e["dt3"])
    d_n = d + h / 6.0 * (a["ddelta"] + 2.0 * b["ddelta"] + 2.0 * c["ddelta"] + e["ddelta"])
    end = joint_rhs(f_n, t3_n, d_n, u_eff, demand, scale, line_open)
    return f_n, t3_n, d_n, a, end


def governor_step(u, f_gov, line_open, alpha, h):
    """v2 §1.2：接通 ⇒ 下垂 + 一阶滞后；断开 ⇒ v1 积分原式。"""
    if line_open:
        return js_clamp(u + KI * (50.0 - f_gov) * h, 0.0, 40.0)
    u_tgt = js_clamp(U_REF - K_D * (f_gov - 50.0), 0.0, 40.0)
    return u + alpha * (u_tgt - u)


# ---------------------------------------------------------------------------
# Run 仿真（host 子步 ①governor ②RK4 ③能量累计 ④提交）
# ---------------------------------------------------------------------------
def simulate_run(spec, dt_int=DT_INT, overrides=None):
    spec = dict(oracle_base.resolve_run_spec(RUNS, spec))
    if overrides:
        spec.update(overrides)
    family = spec["family"]
    faulted = spec["faulted"]
    monitor = spec["feedback_mode"] == "monitor"
    magnitude = (spec["magnitude"] or 0.0) if faulted else 0.0
    t_start = T_START if faulted else None
    is_sensor = family == FAMILY_SENSOR
    is_load = family == FAMILY_LOAD
    is_act = family == FAMILY_ACT
    is_line = family == FAMILY_LINE
    is_trip = family == FAMILY_TRIP
    line_open = bool(spec.get("line_open"))
    demand0 = spec.get("demand0_kW", LOAD0_KW)
    u_cap = 40.0 * magnitude / 100.0 if is_act else None
    t_clear = spec.get("t_clear_s") if (is_act or is_line) else None
    sub = int(round(DT_S / dt_int))
    h = dt_int
    alpha = 1.0 - math.exp(-h / T_G)      # 每 Run 一次（v2 §1.2——exp 跨 libm 散差源登记）

    def b_at(time):
        return magnitude if (is_sensor and time >= t_start - 1e-9) else 0.0

    def demand_at(time):
        return (demand0 + magnitude) if (is_load and time >= t_start - 1e-9) else demand0

    def cap_active(time):
        return bool(is_act and time >= t_start - 1e-9
                    and not (t_clear is not None and time >= t_clear - 1e-9))

    def scale_at(time):
        if is_line and time >= t_start - 1e-9 and not (time >= t_clear - 1e-9):
            return 0.0                      # 金属性三相短路窗（v1 §2.5）
        if is_trip and time >= t_start - 1e-9:
            return TRIP_SCALE               # 单回永久跳开（v2 §2）
        return 1.0

    t = build_time_grid()
    n = N_SAMPLES - 1
    series = {k: [None] * (n + 1) for k in SERIES_IDS if k != "t"}

    f = 50.0
    t3 = T3D_K
    d0 = delta_eq(demand0)
    d = d0
    u = U0_CMD
    acc = {"pbat": 0.0, "pgen": 0.0, "demand": 0.0, "rotor": 0.0, "fuel": 0.0, "line": 0.0,
           "slip": 0.0, "gl2_rect": 0.0, "gl2_rk4": 0.0}

    def record(k):
        time = t[k]
        b = b_at(time)
        demand = demand_at(time)
        u_eff = min(u, u_cap) if cap_active(time) else u
        al = joint_rhs(f, t3, d, u_eff, demand, scale_at(time), line_open)
        series["f_true_Hz"][k] = f
        series["f_meas_Hz"][k] = f
        series["n_meas_rpm"][k] = 60.0 * (f + b)
        series["P_gen_true_kW"][k] = al["p_gen"]
        series["P_gen_meas_kW"][k] = al["p_gen"]
        series["P_gen_cmd_kW"][k] = u
        series["P_bat_true_kW"][k] = al["p_bat"]
        series["P_bat_meas_kW"][k] = al["p_bat"]
        series["P_load_demand_kW"][k] = demand
        series["P_load_served_kW"][k] = demand
        series["P_rotor_kW"][k] = al["p_rotor"]
        series["V_bus_V"][k] = V_BUS
        soc = SOC0_PCT - acc["pbat"] / (CAP_KWH * 3600.0) * 100.0
        series["SOC_true_pct"][k] = soc
        series["SOC_est_pct"][k] = soc
        series["r_true_kW"][k] = al["p_gen"] + al["p_bat"] - demand - al["p_elec"] - al["p_rotor"]
        series["f_channel_diff_Hz"][k] = series["n_meas_rpm"][k] / 60.0 - series["f_meas_Hz"][k]
        series["valve_cmd_pct"][k] = js_clamp(u / 40.0 * 100.0, 0.0, 100.0)
        series["valve_meas_pct"][k] = magnitude if cap_active(time) else series["valve_cmd_pct"][k]
        series["T3_out_K"][k] = t3
        series["T2_out_K"][k] = al["t2"]
        series["p2_out_kPa"][k] = al["p2"]
        series["T4_out_K"][k] = al["t4"]
        series["Q_fuel_kW"][k] = al["q_f"]
        series["P_comp_kW"][k] = al["p_comp"]
        series["P_turb_kW"][k] = al["p_turb"]
        series["eta_cycle_pct"][k] = 100.0 * al["p_gen"] / al["q_f"]
        series["delta_rad"][k] = d
        series["P_elec_kW"][k] = al["p_elec"]
        series["omega_rad_s"][k] = TWO_PI * f

    record(0)
    for k in range(1, n + 1):
        for j in range(sub):
            time = (k - 1) * sub * h + j * h
            b = b_at(time)
            demand = demand_at(time)
            scale = scale_at(time)
            f_gov = f if (monitor and is_sensor) else f + b          # 子步起点采样（R-A-03）
            u_next = governor_step(u, f_gov, line_open, alpha, h)
            u_eff = min(u_next, u_cap) if cap_active(time) else u_next
            f_n, t3_n, d_n, a, end = rk4_substep(f, t3, d, u_eff, demand, scale, line_open, h)
            acc["pgen"] += 0.5 * (a["p_gen"] + end["p_gen"]) * h
            acc["pbat"] += 0.5 * (a["p_bat"] + end["p_bat"]) * h
            acc["line"] += 0.5 * (a["p_elec"] + end["p_elec"]) * h
            acc["demand"] += demand * h
            acc["rotor"] += a["p_rotor"] * h
            acc["fuel"] += a["q_f"] * h
            acc["slip"] += 0.5 * (TWO_PI * (f - F0) + TWO_PI * (f_n - F0)) * h
            acc["gl2_rect"] += ETA_B * a["q_f"] * h - a["mdot_g"] * CP_G * (t3 - a["t2"]) * h
            acc["gl2_rk4"] += C_3 * (t3_n - t3)
            f, t3, d, u = f_n, t3_n, d_n, u_next
        record(k)

    integrals = {
        "E_load": acc["demand"], "E_source": acc["pgen"], "E_bat": acc["pbat"],
        "E_rotor_int": acc["rotor"], "E_fuel": acc["fuel"], "E_line": acc["line"],
        "slip_trap": acc["slip"], "delta0": d0, "delta_end": d, "u_end": u,
        "gl2_left_rect": acc["gl2_rect"], "gl2_rk4_inc": acc["gl2_rk4"],
        "scale_end": scale_at(DURATION_S),
    }

    soc_true_end = series["SOC_true_pct"][-1]
    soc_est_end = series["SOC_est_pct"][-1]
    f_end = series["f_true_Hz"][-1]
    e_source = acc["pgen"] / 3600.0
    e_fuel = acc["fuel"] / 3600.0
    m = METHOD_ID
    metrics = {
        "E_load_kWh": {"value": acc["demand"] / 3600.0, "unit": "kWh", "method": m},
        "E_source_kWh": {"value": e_source, "unit": "kWh", "method": m},
        "E_bat_kWh": {"value": acc["pbat"] / 3600.0, "unit": "kWh", "method": m},
        "E_line_kWh": {"value": acc["line"] / 3600.0, "unit": "kWh", "method": m},
        "E_rotor_kWh": {"value": KJ * (f_end - 50.0) / 3600.0, "unit": "kWh", "method": m},
        "E_rotor_int_kWh": {"value": acc["rotor"] / 3600.0, "unit": "kWh", "method": m},
        "E_fuel_kWh": {"value": e_fuel, "unit": "kWh", "method": m},
        "eta_cycle_end_pct": {"value": 100.0 * e_source / e_fuel, "unit": "%", "method": m},
        "SOC_true_end_pct": {"value": soc_true_end, "unit": "%", "method": m},
        "SOC_est_end_pct": {"value": soc_est_end, "unit": "%", "method": m},
        "SOC_err_pp": {"value": soc_est_end - soc_true_end, "unit": "pp", "method": m},
        "max_abs_r_true_kW": {"value": max(abs(v) for v in series["r_true_kW"]),
                              "unit": "kW", "method": "algebraic"},
        "max_abs_f_channel_diff_Hz": {"value": max(abs(v) for v in series["f_channel_diff_Hz"]),
                                      "unit": "Hz", "method": "algebraic"},
        "P_elec_end_kW": {"value": series["P_elec_kW"][-1], "unit": "kW", "method": m},
        "f_min_Hz": {"value": min(series["f_true_Hz"]), "unit": "Hz", "method": m},
        "f_max_Hz": {"value": max(series["f_true_Hz"]), "unit": "Hz", "method": m},
    }
    if is_load:
        metrics["f_nadir_Hz"] = {"value": min(series["f_true_Hz"][int(round(T_START / DT_S)):]),
                                 "unit": "Hz", "method": m}
    scalars = {
        "E_source_kWh": e_source,
        "E_bat_kWh": acc["pbat"] / 3600.0,
        "E_load_kWh": acc["demand"] / 3600.0,
        "E_rotor_kWh": KJ * (f_end - 50.0) / 3600.0,
        "E_fuel_kWh": e_fuel,
        "SOC_true_end_pct": soc_true_end,
        "SOC_est_end_pct": soc_est_end,
        "SOC_err_end_pp": soc_est_end - soc_true_end,
        "eta_cycle_end_pct": 100.0 * e_source / e_fuel,
    }
    return {"key": spec["key"], "role": spec["role"], "feedback_mode": spec["feedback_mode"],
            "faulted": faulted, "series": dict({"t": t}, **series), "integrals": integrals,
            "metrics": metrics, "scalars": scalars, "events": _fault_events(spec, series)}


SNAP_UNITS = {"f_true_Hz": "Hz", "f_meas_Hz": "Hz", "n_meas_rpm": "rpm",
              "f_channel_diff_Hz": "Hz", "delta_rad": "rad", "P_elec_kW": "kW"}


def _snapshots(spec, series, event_id, t_ev, extra=()):
    i_post = int(round(t_ev / DT_S))
    i_pre = i_post - 1

    def vars_at(idx):
        v = {sid: series[sid][idx] for sid in SNAP_UNITS}
        for sid in extra:
            v[sid] = series[sid][idx]
        return v

    units = dict(SNAP_UNITS)
    for sid in extra:
        units[sid] = "kW"
    return [
        {"snapshot_id": event_id + "-pre", "event_id": event_id, "phase": "pre",
         "t_s": t_ev, "derivation": "left_limit", "variables": vars_at(i_pre),
         "units": units, "fault_id": spec.get("fault_id")},
        {"snapshot_id": event_id + "-post", "event_id": event_id, "phase": "post",
         "t_s": t_ev, "derivation": "post_sample", "variables": vars_at(i_post),
         "units": units, "fault_id": spec.get("fault_id")},
    ]


def _fault_events(spec, series):
    if not spec["faulted"]:
        return []
    family = spec["family"]
    event_type = {FAMILY_SENSOR: "sensor_bias", FAMILY_LOAD: "load_step",
                  FAMILY_ACT: "actuator_limit", FAMILY_LINE: "line_fault",
                  FAMILY_TRIP: "line_trip"}[family]
    target_signal = {FAMILY_SENSOR: "n_meas_rpm", FAMILY_LOAD: "P_load_demand_kW",
                     FAMILY_ACT: "P_gen_cap_kW", FAMILY_LINE: "P_elec_kW",
                     FAMILY_TRIP: "P_elec_kW"}[family]
    events = [{
        "event_id": "EV-001", "event_type": event_type, "trigger_s": T_START,
        "target_signal": target_signal, "magnitude": spec["magnitude"], "unit": spec["unit"],
        "snapshots": _snapshots(spec, series, "EV-001", T_START),
    }]
    if spec.get("t_clear_s"):
        tc = spec["t_clear_s"]
        is_line = family == FAMILY_LINE
        events.append({
            "event_id": "EV-002",
            "event_type": "line_clear" if is_line else "actuator_clear",
            "trigger_s": tc,
            "target_signal": "P_elec_kW" if is_line else "P_gen_cap_kW",
            "magnitude": 0.0, "unit": "",
            "snapshots": _snapshots(spec, series, "EV-002", tc, extra=("P_gen_true_kW",)),
        })
    return events


def fault_block(spec):
    if not spec["faulted"]:
        return None
    base = {"family": spec["family"], "fault_id": spec.get("fault_id"), "t_start_s": T_START}
    fam = spec["family"]
    if fam == FAMILY_SENSOR:
        base["bias_Hz"] = spec["magnitude"]
    elif fam == FAMILY_LOAD:
        base["delta_load_kW"] = spec["magnitude"]
    elif fam == FAMILY_ACT:
        base["cap_pct"] = spec["magnitude"]
        if spec.get("t_clear_s") is not None:
            base["t_clear_s"] = spec["t_clear_s"]
    elif fam == FAMILY_LINE:
        base["duration_s"] = spec["magnitude"]
        base["t_clear_s"] = spec["t_clear_s"]
        base["p_elec_scale"] = 0.0
    else:   # line_trip（v2 §2：0.5 只出现在 golden fault 块——Q19）
        base["p_elec_scale"] = TRIP_SCALE
        base["n_circuits_tripped"] = 1
        base["permanent"] = True
    return base


def build_golden():
    runs = {}
    for spec in RUNS:
        r = simulate_run(spec)
        runs[r["key"]] = {
            "role": r["role"],
            "feedback_mode": r["feedback_mode"],
            "inertia_model": "thermo",
            "governor_model": GOVERNOR_MODEL,
            "model_provenance": PROVENANCE,
            "demand0_kW": spec["demand0_kW"],
            "delta0_rad": r["integrals"]["delta0"],
            "line_open": spec["line_open"],
            "fault": fault_block(spec),
            "events": r["events"],
            "scalars": r["scalars"],
            "metrics": r["metrics"],
            "series": r["series"],
        }
    return {
        "golden_schema_version": oracle_base.GOLDEN_SCHEMA_VERSION_V2,
        "golden_id": GOLDEN_ID,
        "model_id": MODEL_ID,
        "model_version": MODEL_VERSION,
        "schema_version": "1.0.0",
        "engine_baseline": None,
        "backend": None,
        "supersedes": SUPERSEDES,
        "method_id": METHOD_ID,
        "method_version": METHOD_VERSION,
        "model_provenance": PROVENANCE,
        "inertia_model": "thermo",
        "governor_model": GOVERNOR_MODEL,
        "systems": ["GT-001", "TL-001"],
        "units": {"I": "A", "P": "kW", "E": "kWh", "t": "s", "SOC": "%", "SOC_err": "pp",
                  "f": "Hz", "n": "rpm", "T": "K", "p": "kPa", "delta": "rad",
                  "omega": "rad/s"},
        "config": {
            "duration_s": DURATION_S, "dt_s": DT_S, "fault_time_s": T_START,
            "dt_int_s": DT_INT, "Vdc_V": V_BUS, "Pload_demand_kW": LOAD0_KW,
            "Pload_export_baseline_kW": LOAD_EXPORT_KW,
            "Ebat_nominal_kWh": CAP_KWH, "SOC0_pct": SOC0_PCT,
            "K_J": KJ, "K_bat": K_BAT, "Ki": KI,
            "governor_model": GOVERNOR_MODEL, "K_D": K_D, "T_g": T_G, "u_ref": U_REF,
            "T1_K": T1_K, "p1_kPa": P1_KPA,
            "cp_a_kJ_kgK": CP_A, "gamma_a": GAMMA_A, "a_c": A_C,
            "cp_g_kJ_kgK": CP_G, "gamma_g": GAMMA_G, "a_t": A_T,
            "pi_c0": PIC0, "eps_c": EPS_C, "eps_t": EPS_T, "beta_b": BETA_B,
            "LHV_kJ_kg": LHV, "eta_b": ETA_B, "eta_m": ETA_M,
            "T3D_K": T3D_K, "tau_3_s": TAU_3,
            "k_f_kW_eq": K_F, "mdot_a_kg_s": MDOT_A, "C_3_kJ_K": C_3,
            "mdot_g0_kg_s": MDOT_G0,
            "V_rated_V": V_RATED, "V_inf_V": V_INF, "X_line_ohm": X_LINE,
            "X_line_circuit_ohm": X_LINE_CIRCUIT, "n_circuits": N_CIRCUITS,
            "S_base_kW": S_BASE, "Z_base_ohm": Z_BASE, "P_max0_kW": P_MAX0, "D": 0.0,
            "inertia_model": "thermo",
            "feedback_modes": ["closed_loop", "monitor"],
            "model_provenance": PROVENANCE,
            "note": "TL 联合轨 v2 droop 轨（TL001_V2_G2B_SPEC_APPROVED v1.0）：线路接通 ⇒ 调速器 = 下垂 + "
                    "一阶滞后 u_tgt = clamp(u_ref − K_D·(f_gov − 50), 0, 40)、u_next = u + α(u_tgt − u)、"
                    "α = 1 − exp(−h/T_g)；线路断开（joint_gt_standalone）⇒ v1 积分原式；line_trip = 双回线"
                    "单回无故障永久跳闸 p_elec_scale = 1/2（X_line 3.2 Ω = 两回 6.4 Ω 并联等值，数值不变）；"
                    "物理链同 v1（单转子形 y=[f,T3,δ]、RK4 h=0.01）；行为与数值集总参数演示模型（未经"
                    "实验/硬件验证）",
        },
        "sampling": {"n": N_SAMPLES, "dt_s": DT_S, "i_f": int(round(T_START / DT_S)),
                     "t_0": 0.0, "t_end": DURATION_S},
        "event_encoding_version": 1,
        "tolerances": dict(TOLERANCES),
        "runs": runs,
        "metrics_note": "golden 指标为独立可算子集（能量账本/SOC/极值）；无 rad 单位指标与标量（δ 只走"
                        "序列面）；E_line_kWh = ∫P_elec dt（梯形，出口为正）；E_rotor_kWh 线性化口径"
                        " K_J·Δf，E_rotor_int_kWh = ∫P_rotor dt 左矩形",
    }


# ---------------------------------------------------------------------------
# GLJ-1…12 自检（v2 §4 项 6——形态沿用、数值重冻结）
# ---------------------------------------------------------------------------
def _golden_path(name):
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    return os.path.join(root, "data", "golden", name)


#: 冻结门（B2-1 emit 轮实测登记——见 GLJ_MEASURED；门值 ≥ 实测 ×10）
GLJ2_SLIP_ATOL = 5e-3      # rad（v1 门沿用——实测见登记）
GLJ2_GL2_KJ = 5.0          # kJ（v1 门沿用——实测见登记）
GLJ6_STATE_ATOL = 0.05     # v2 §4 项 6：状态通道（f / T3 / δ 及派生）
GLJ6_CMD_ATOL = 1.5        # v2 §4 项 6：指令域通道（P_gen_cmd / Q_fuel / valve）
GLJ8_ATOL = 1e-6           # rad / kW
GLJ9_ATOL = 1e-6
GLJ11_ATOL = 1e-8          # rad
GLJ6_RUNS = ("joint_line_fault", "joint_line_trip")
CONNECTED_STANDARD = ("joint_healthy", "joint_load_step", "joint_sensor_drift",
                      "joint_actuator_fault", "joint_actuator_clear", "joint_line_trip")


def _closure_residual(r, spec):
    """GLJ-11：终点 δ 对稳态 asin 解（模 2π）——P_elec_ss = P_gen_end + P_bat_end − demand_end。"""
    s = r["series"]
    scale = r["integrals"]["scale_end"]
    p_ss = s["P_gen_true_kW"][-1] + s["P_bat_true_kW"][-1] - s["P_load_demand_kW"][-1]
    d_ss = math.asin(p_ss / (scale * P_MAX0))
    d_end = s["delta_rad"][-1]
    diff = (d_end - d_ss + math.pi) % TWO_PI - math.pi
    return abs(diff)


def self_check(results=None):
    checks = []

    def rec(cid, ok_, observed, tolerance, note):
        checks.append(oracle_base.check_record(cid, ok_, observed, tolerance, note))
        return ok_

    if results is None:
        results = {spec["key"]: simulate_run(spec) for spec in RUNS}

    # GLJ-1 设计点 / 出口基线闭合
    worst = 0.0
    for demand0, p_elec_eq in ((LOAD0_KW, 0.0), (LOAD_EXPORT_KW, 10.0)):
        al = joint_rhs(50.0, T3D_K, delta_eq(demand0), U0_CMD, demand0, 1.0, False)
        worst = max(worst, abs(al["p_gen"] - 25.0), abs(al["p_bat"] - 5.0), abs(al["p_rotor"]),
                    abs(al["ddelta"]), abs(al["p_elec"] - p_elec_eq))
    worst = max(worst, abs(P_MAX0 - 50.0), abs(delta_eq(LOAD0_KW)),
                abs(governor_step(U0_CMD, 50.0, False, 0.3, DT_INT) - U_REF))
    rec("GLJ-1-design-point", worst <= 1e-9, worst, 1e-9,
        "双基线：P_gen=25/P_bat=5/P_rotor=0/dδ/dt=0/P_elec_eq=0|10/P_max=50/δ₀(30)=0；f=50 时 droop 不动点 u=u_ref")

    # GLJ-2 恒等式（r_line 带 scale s——R-A-04）
    worst_rt = worst_rl = worst_slip = worst_gl2 = 0.0
    for spec in RUNS:
        r = results[spec["key"]]
        s = r["series"]
        worst_rt = max(worst_rt, max(abs(v) for v in s["r_true_kW"]))
        for i in range(N_SAMPLES):
            ti = s["t"][i]
            if spec["line_open"]:
                sc = 0.0
            elif spec["family"] == FAMILY_LINE and ti >= T_START - 1e-9 and not ti >= spec["t_clear_s"] - 1e-9:
                sc = 0.0
            elif spec["family"] == FAMILY_TRIP and ti >= T_START - 1e-9:
                sc = TRIP_SCALE
            else:
                sc = 1.0
            expect = sc * ((s["f_true_Hz"][i] / F0) * V_RATED * V_INF / X_LINE) \
                * math.sin(s["delta_rad"][i]) / 1000.0
            worst_rl = max(worst_rl, abs(s["P_elec_kW"][i] - expect))
        it = r["integrals"]
        worst_slip = max(worst_slip, abs((it["delta_end"] - it["delta0"]) - it["slip_trap"]))
        worst_gl2 = max(worst_gl2, abs(it["gl2_left_rect"] - it["gl2_rk4_inc"]))
    rec("GLJ-2-identities",
        worst_rt <= 1e-9 and worst_rl <= 1e-9 and worst_slip <= GLJ2_SLIP_ATOL and worst_gl2 <= GLJ2_GL2_KJ,
        {"r_true": worst_rt, "r_line": worst_rl, "slip": worst_slip, "gl2_kJ": worst_gl2},
        {"r_true": 1e-9, "r_line": 1e-9, "slip": GLJ2_SLIP_ATOL, "gl2_kJ": GLJ2_GL2_KJ},
        "r_true 恒等换底 + r_line 残差（含 scale s：line_fault 窗 0 / line_trip 后 1/2 / standalone 0）"
        " + δ 积分恒等 + EQ-GTL1-12")

    # GLJ-3 网格与事件相位
    worst_grid = 0.0
    ev_ok = True
    for spec in RUNS:
        r = results[spec["key"]]
        for i in range(N_SAMPLES):
            worst_grid = max(worst_grid, abs(r["series"]["t"][i] - i * DT_S))
        evs = r["events"]
        if not spec["faulted"]:
            ev_ok = ev_ok and not evs
            continue
        ev_ok = ev_ok and len(evs) == (2 if spec.get("t_clear_s") else 1)
        for ev in evs:
            pre, post = ev["snapshots"]
            ip = int(round(ev["trigger_s"] / DT_S))
            ev_ok = ev_ok and pre["t_s"] == post["t_s"] == ev["trigger_s"] \
                and pre["derivation"] == "left_limit" and post["derivation"] == "post_sample" \
                and pre["variables"]["n_meas_rpm"] == r["series"]["n_meas_rpm"][ip - 1] \
                and post["variables"]["delta_rad"] == r["series"]["delta_rad"][ip]
    trip_ev = results["joint_line_trip"]["events"][0]
    ev_ok = ev_ok and trip_ev["event_type"] == "line_trip" and trip_ev["magnitude"] is None \
        and trip_ev["unit"] is None and trip_ev["target_signal"] == "P_elec_kW"
    rec("GLJ-3-grid-events", worst_grid <= 1e-9 and ev_ok, worst_grid, 1e-9,
        "601 点网格 + EV-001/EV-002 相位 + 快照=采样行 + line_trip 零参数编码（magnitude/unit = null）")

    # GLJ-4 锚点
    lf = results["joint_line_fault"]["series"]
    hl = results["joint_healthy"]["series"]
    lt = results["joint_line_trip"]["series"]
    a_worst = max(abs(delta_eq(LOAD_EXPORT_KW) - 0.2013579207903308),
                  abs(math.asin(10.0 / (V_RATED * V_INF / (2.0 * X_LINE) / 1000.0)) - 0.41151684606748806),
                  abs(lf["P_elec_kW"][200]), abs(lf["P_elec_kW"][0] - 10.0),
                  abs(lt["P_elec_kW"][0] - 10.0),
                  abs(lt["P_elec_kW"][200] - TRIP_SCALE * lt["P_elec_kW"][199] * 1.0
                      * (lt["f_true_Hz"][200] / lt["f_true_Hz"][199])
                      * math.sin(lt["delta_rad"][200]) / math.sin(lt["delta_rad"][199])),
                  max(abs(v - 50.0) for v in hl["f_true_Hz"]), max(abs(v) for v in hl["delta_rad"]))
    rec("GLJ-4-anchors", a_worst <= 1e-9, a_worst, 1e-9,
        "δ_eq(20)=arcsin 0.2 / X=1.0 p.u. 角点 arcsin 0.4 / line_fault 窗 post 行 P_elec=0 / 初值 P_elec=10 / "
        "line_trip post 行 P_elec 按 s=1/2 缩放 / healthy 恒基线")

    # GLJ-5 standalone 只读交叉 gt001_v3
    pairs = (("joint_gt_standalone", "healthy"), ("joint_monitor_only", "monitor_only"))
    worst_m = 0.0
    m_ok = True
    n_vals = 0
    try:
        with open(_golden_path("gt001_v3.json"), "r", encoding="utf-8") as fh:
            ref = json.load(fh)
        for mine_key, ref_key in pairs:
            mine = results[mine_key]["series"]
            theirs = ref["runs"][ref_key]["series"]
            for sid in SERIES_IDS[:27]:
                for a, b in zip(mine[sid], theirs[sid]):
                    n_vals += 1
                    if a is None or b is None:
                        m_ok = m_ok and (a is None) == (b is None)
                        continue
                    worst_m = max(worst_m, abs(a - b) / max(1.0, abs(b)))
    except Exception as e:  # noqa: BLE001
        m_ok = False
        worst_m = "无法读取 gt001_v3.json：%s" % e
    rec("GLJ-5-standalone-guard", m_ok and isinstance(worst_m, float) and worst_m <= 1e-9,
        worst_m, 1e-9, "joint_gt_standalone↔gt001_v3 healthy + joint_monitor_only↔monitor_only（%d 值）" % n_vals)

    # GLJ-6 半步自收敛分通道门（Run 集含 line_trip）
    worst_state = worst_cmd = 0.0
    worst_state_ch = worst_cmd_ch = None
    for key in GLJ6_RUNS:
        full = results[key]
        half = simulate_run(key, dt_int=DT_INT / 2.0)
        for sid in SERIES_IDS[1:]:
            dmax = max(abs(a - b) for a, b in zip(full["series"][sid], half["series"][sid]))
            if sid in COMMAND_CHANNELS:
                if dmax > worst_cmd:
                    worst_cmd, worst_cmd_ch = dmax, key + ":" + sid
            elif dmax > worst_state:
                worst_state, worst_state_ch = dmax, key + ":" + sid
    rec("GLJ-6-half-step", worst_state <= GLJ6_STATE_ATOL and worst_cmd <= GLJ6_CMD_ATOL,
        {"state": worst_state, "state_channel": worst_state_ch, "command": worst_cmd,
         "command_channel": worst_cmd_ch},
        {"state": GLJ6_STATE_ATOL, "command": GLJ6_CMD_ATOL},
        "line_fault / line_trip dt_int 0.01 vs 0.005：状态通道 0.05 / 指令域通道（%s）1.5"
        % "/".join(COMMAND_CHANNELS))

    # GLJ-7 有限性 + Δf 分域 + 包络（F-1 角点删除；sensor_drift / line_trip 归标准域——R-A-04）
    domain = {
        "identity": ("joint_gt_standalone", "joint_monitor_only"),
        "standard": CONNECTED_STANDARD,
        "fault_window": ("joint_line_fault",),
    }
    finite_ok = env_ok = True
    dfs = {}
    for spec in RUNS:
        s = results[spec["key"]]["series"]
        for sid in SERIES_IDS:
            for v in s[sid]:
                if v is not None and not math.isfinite(v):
                    finite_ok = False
        dfs[spec["key"]] = max(abs(v - 50.0) for v in s["f_true_Hz"])
        if not (735.0 <= min(s["T3_out_K"]) and max(s["T3_out_K"]) <= 1530.0):
            env_ok = False
        if not all(0.0 <= v <= 40.0 for v in s["P_gen_cmd_kW"]):
            env_ok = False
        if not all(55.0 <= v <= 65.0 for v in s["SOC_true_pct"]):
            env_ok = False
    dom_ok = (all(dfs[k] <= 1e-9 for k in domain["identity"])
              and all(dfs[k] <= 1.0 for k in domain["standard"])
              and all(dfs[k] <= 1.0 for k in domain["fault_window"]))
    rec("GLJ-7-finite-domain", finite_ok and env_ok and dom_ok,
        {"finite": finite_ok, "envelope": env_ok, "max_abs_df_Hz": dfs},
        {"identity": 1e-9, "standard": 1.0, "fault_window": 1.0, "T3_K": [735.0, 1530.0]},
        "全 Run 有限性 + Δf 三域（结构恒等/标准/故障窗）+ T3/u/SOC 包络（v1 F-1 角点在 droop 轨删除）")

    # GLJ-8 line_trip 终点（硬断言）
    lt_r = results["joint_line_trip"]
    d8 = abs(lt_r["series"]["delta_rad"][-1] - math.asin(10.0 / 25.0))
    p8 = abs(lt_r["series"]["P_elec_kW"][-1] - 10.0)
    rec("GLJ-8-line-trip-end", d8 <= GLJ8_ATOL and p8 <= GLJ8_ATOL,
        {"delta_end_err_rad": d8, "P_elec_end_err_kW": p8}, GLJ8_ATOL,
        "joint_line_trip：δ_end = asin(10/25) ±1e-6 rad 且 P_elec_end = 10 ±1e-6 kW")

    # GLJ-9 droop 稳态（硬断言）
    sd = results["joint_sensor_drift"]
    u9 = abs(sd["integrals"]["u_end"] - (U_REF - K_D * 0.3))
    ls = results["joint_load_step"]
    p9 = abs(ls["series"]["P_elec_kW"][-1] - (-10.0))
    rec("GLJ-9-droop-steady", u9 <= GLJ9_ATOL and p9 <= GLJ9_ATOL,
        {"sensor_u_end_err": u9, "load_step_P_elec_end_err_kW": p9}, GLJ9_ATOL,
        "sensor_drift u_end = u_ref − K_D·b ±1e-6；load_step P_elec_end = −10 ±1e-6 kW")

    # GLJ-10 三局 ≡ v1 逐位（前提 f ≡ 50.0 恰等——R-A-13）
    keys10 = ("joint_healthy", "joint_monitor_only", "joint_gt_standalone")
    b_ok = True
    pre_ok = True
    n10 = 0
    diff10 = []
    try:
        with open(_golden_path("gt_tl_joint_v1.json"), "r", encoding="utf-8") as fh:
            v1 = json.load(fh)
        for key in keys10:
            mine = results[key]["series"]
            pre_ok = pre_ok and all(v == 50.0 for v in mine["f_true_Hz"])
            theirs = v1["runs"][key]["series"]
            for sid in SERIES_IDS:
                for a, b in zip(mine[sid], theirs[sid]):
                    n10 += 1
                    if a != b:
                        b_ok = False
                        if len(diff10) < 5:
                            diff10.append([key, sid])
    except Exception as e:  # noqa: BLE001
        b_ok = False
        diff10 = ["无法读取 gt_tl_joint_v1.json：%s" % e]
    rec("GLJ-10-v1-bit-identity", b_ok and pre_ok,
        {"bit_identical": b_ok, "f_exactly_50": pre_ok, "values": n10, "first_diffs": diff10},
        "逐位相等", "healthy / monitor_only / gt_standalone 30 列 ≡ gt_tl_joint_v1 逐位（前提 f ≡ 50.0）")

    # GLJ-11 接通态终点闭合
    clos = {}
    for key in CONNECTED_STANDARD + ("joint_line_fault", "joint_monitor_only"):
        spec = next(s for s in RUNS if s["key"] == key)
        clos[key] = _closure_residual(results[key], spec)
    rec("GLJ-11-endpoint-closure", all(v <= GLJ11_ATOL for v in clos.values()), clos, GLJ11_ATOL,
        "接通态各 Run：δ_end 对 asin((P_gen+P_bat−P_load)_end/(s·P_max0)) 模 2π ≤ 1e-8 rad")

    # GLJ-12 参数角点回归（R-A-02/09、R-A2-05）
    corners = {}
    c_sd = simulate_run("joint_sensor_drift", overrides={"magnitude": B_MAX_HZ})
    corners["sensor_b1.0"] = {"T3_min_K": min(c_sd["series"]["T3_out_K"]),
                              "P_gen_end_kW": c_sd["series"]["P_gen_true_kW"][-1],
                              "u_end": c_sd["integrals"]["u_end"]}
    ok_sd = corners["sensor_b1.0"]["T3_min_K"] >= 735.0 and corners["sensor_b1.0"]["P_gen_end_kW"] > 0.0
    c_ls = simulate_run("joint_load_step", overrides={"magnitude": 20.0})
    corners["load_step_20kW"] = {"max_abs_df_Hz": max(abs(v - 50.0) for v in c_ls["series"]["f_true_Hz"]),
                                 "T3_min_K": min(c_ls["series"]["T3_out_K"]),
                                 "P_elec_end_kW": c_ls["series"]["P_elec_kW"][-1]}
    ok_ls = corners["load_step_20kW"]["max_abs_df_Hz"] <= 1.0 \
        and corners["load_step_20kW"]["T3_min_K"] >= 735.0 \
        and abs(corners["load_step_20kW"]["P_elec_end_kW"] - (-20.0)) <= GLJ9_ATOL
    c_lf = simulate_run("joint_line_fault", overrides={"magnitude": 1.0, "t_clear_s": 21.0})
    corners["line_fault_1.0s"] = {"max_abs_df_Hz": max(abs(v - 50.0) for v in c_lf["series"]["f_true_Hz"]),
                                  "delta_max_rad": max(c_lf["series"]["delta_rad"]),
                                  "closure_rad": _closure_residual(c_lf, None)}
    ok_lf = corners["line_fault_1.0s"]["max_abs_df_Hz"] <= 1.2 \
        and corners["line_fault_1.0s"]["delta_max_rad"] < math.pi \
        and corners["line_fault_1.0s"]["closure_rad"] <= 1e-6
    finite12 = all(math.isfinite(v) for c in (c_sd, c_ls, c_lf) for sid in SERIES_IDS
                   for v in c["series"][sid] if v is not None)
    rec("GLJ-12-parameter-corners", ok_sd and ok_ls and ok_lf and finite12, corners,
        {"sensor_b1.0": "T3_min ≥ 735 K ∧ P_gen > 0",
         "load_step_20kW": "|Δf| ≤ 1 ∧ T3_min ≥ 735 K ∧ P_elec_end = −20 ±1e-6",
         "line_fault_1.0s": "|Δf| ≤ 1.2（R-5 / R-A2-05 显式域外登记——审查 R-C-10 收紧）∧ 不失步（δ_max < π）∧ 终点闭合 ≤ 1e-6"},
        "参数角点：sensor b = 1.0 Hz / load_step 20 kW / line_fault 1.0 s")

    ok = all(c["status"] == "pass" for c in checks)
    return ok, checks


def anchors(results=None):
    """v2 §3 锚点表复算（Q-B2-7：与原型锚点比对）。"""
    if results is None:
        results = {spec["key"]: simulate_run(spec) for spec in RUNS}
    out = {}
    for spec in RUNS:
        r = results[spec["key"]]
        s = r["series"]
        d = s["delta_rad"]
        out[spec["key"]] = {
            "u_end": r["integrals"]["u_end"],
            "P_gen_end": s["P_gen_true_kW"][-1],
            "P_elec_end": s["P_elec_kW"][-1],
            "delta_end_deg": math.degrees(d[-1]),
            "delta_peak_deg": math.degrees(max(d, key=abs)),
            "f_range": [min(s["f_true_Hz"]), max(s["f_true_Hz"])],
            "T3_range": [min(s["T3_out_K"]), max(s["T3_out_K"])],
        }
    return out


# ---------------------------------------------------------------------------
# emit
# ---------------------------------------------------------------------------
def emit():
    ok, checks = self_check()
    if not ok:
        print(json.dumps({"ok": False, "checks": checks}, ensure_ascii=False, indent=2))
        return 2
    path = _golden_path(GOLDEN_ID + ".json")
    golden = build_golden()
    golden["generated_by"] = oracle_base.generated_by_block(
        tool="tools/oracle/gt_tl_joint_v2_oracle.py + tools/oracle/oracle_base.py（机制层）",
        oracle_path=os.path.abspath(__file__),
        command="python -I tools/oracle/gt_tl_joint_v2_oracle.py --emit")
    oracle_base.apply_approval(golden, APPROVED_BY, APPROVED_AT)
    digest = oracle_base.write_golden_with_sidecar(golden, path)
    print(json.dumps({"ok": True, "written": os.path.abspath(path),
                      "bytes": os.path.getsize(path), "golden_sha256": digest,
                      "oracle_source_sha256": golden["generated_by"]["oracle_source_sha256"]},
                     ensure_ascii=False, indent=2))
    return 0


def main(argv):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except AttributeError:
        pass
    if "--self-check" in argv:
        ok, checks = self_check()
        print(json.dumps({"ok": ok, "checks": checks}, ensure_ascii=False, indent=2))
        return 0 if ok else 2
    if "--emit" in argv:
        return emit()
    if "--summary" in argv:
        results = {spec["key"]: simulate_run(spec) for spec in RUNS}
        ok, checks = self_check(results)
        out = {"self_check_ok": ok, "checks": checks, "anchors": anchors(results), "runs": {}}
        for spec in RUNS:
            r = results[spec["key"]]
            out["runs"][spec["key"]] = {"scalars": r["scalars"], "metrics": r["metrics"]}
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return 0 if ok else 2
    print(__doc__)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
