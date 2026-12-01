/* owner: core-engine | module: tests/engine-tl | contract: NEXT/TL001_FMU_G2B_SPEC_APPROVED.md v1.0
   （CHG-20261125-01 批准；轻量实现轮 CHG-20261125-02）
   TL-001 GT+TL 联合轨引擎 ↔ gt_tl_joint_v1 golden 一致性（oracle 只读生成，engine 只读比对）。
   运行：node tests/engine-tl.test.js；失败非零退出。
   覆盖：golden 身份面（Q7/Q12/Q13）+ 7 Run × 30 列逐点（T-B gate，`_rad`/`_rad_s` 键与
   verify_golden 分派同口径）+ 能量指标/标量 + 事件（line_fault/line_clear/actuator_clear）+
   质量检查零 fail + scope=extension_preview + run_hash 可重算且确定 + validateConfig 守卫
   （line_fault 仅 TL、持续时间网格/窗内）+ 分派守卫（TL 分支先于 GT 兜底，源级）+ Arena 排除 +
   F-1 域外角点登记面（sensor_drift 负净功）。
   joint_gt_standalone（线路断路器开断 P_elec≡0）为 oracle 侧守卫 Run（GLJ-5 ↔ gt001_v3 healthy
   逐位 0.0），引擎无「线路开断」配置面——不在本文件引擎映射内（Q8=(i) 载体 = oracle 自检）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const { bootstrap } = require('./core-load');

const FL = bootstrap();
let pass = 0;
let fail = 0;
const failures = [];
function ok(cond, name, detail) {
  if (cond) pass++;
  else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); }
}
function eq(a, b, name) { ok(a === b, name, 'expected ' + JSON.stringify(b) + '，actual ' + JSON.stringify(a)); }

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'golden', 'gt_tl_joint_v1.json'), 'utf8'));
const tol = golden.tolerances.gate;

/* verify_golden.py series_limit T-B 分派同口径（含 `_rad_s`/`_rad` 条件支） */
function amax(arr) { let m = 0; arr.forEach((v) => { if (v !== null && Math.abs(v) > m) m = Math.abs(v); }); return m; }
function seriesLimit(sid, arr) {
  if (sid === 't') return tol.t_s;
  if (sid.endsWith('_Hz')) return tol.f_Hz_atol;
  if (sid.endsWith('_rpm')) return tol.n_rpm_atol;
  if (sid.endsWith('_K')) return tol.T_K_atol;
  if (sid.endsWith('_kPa')) return tol.p_kPa_atol;
  if (sid.endsWith('_rad_s')) return tol.omega_rad_s_atol;
  if (sid.endsWith('_rad')) return tol.delta_rad_atol;
  if (sid.indexOf('r_true') !== -1) return tol.r_true_kW;
  if (sid.endsWith('_kW')) return Math.max(tol.P_kW_atol, tol.P_kW_rtol * Math.max(1, amax(arr)));
  if (sid.startsWith('SOC') || sid.endsWith('_pct')) return tol.SOC_pp;
  return tol.f_Hz_atol;
}

/* ---------------- golden 身份面 ---------------- */
eq(golden.golden_id, 'gt_tl_joint_v1', 'golden_id = gt_tl_joint_v1（R-CS-04）');
eq(golden.model_id, 'gt.sync.tl.l0', 'golden model_id = gt.sync.tl.l0（Q12=(a)）');
eq(golden.model_provenance, 'fmu_l1_lumped_unvalidated', 'golden model_provenance（Q13=(b)）');
eq(golden.inertia_model, 'thermo', 'golden inertia_model = thermo（Q12 (i)）');
eq(golden.tolerances.gate.tier, 'T-B', 'gate tier T-B');
eq(Object.keys(golden.runs).length, 8, 'golden 8 Run（Q11=(a)）');
eq(Object.keys(golden.runs.joint_healthy.series).length, 30, 'golden 30 列（Q7=(a)）');
ok(typeof tol.delta_rad_atol === 'number' && typeof tol.omega_rad_s_atol === 'number', 'gate 声明 delta_rad_atol / omega_rad_s_atol（Q10）');

/* ---------------- Run 映射（7 Run；standalone 见文件头） ---------------- */
const RUNS = {
  joint_healthy: { load: 30, fault: { family: 'none' } },
  joint_load_step: { load: 30, fault: { family: 'load_step', params: { magnitude: 10 }, t_start_s: 20 } },
  joint_sensor_drift: { load: 30, fault: { family: 'sensor_drift', params: { magnitude: 0.3 }, t_start_s: 20 } },
  joint_actuator_fault: { load: 30, fault: { family: 'actuator_fault', params: { magnitude: 50 }, t_start_s: 20 } },
  joint_actuator_clear: { load: 30, fault: { family: 'actuator_fault', params: { magnitude: 50 }, t_start_s: 20, t_clear_s: 35 } },
  joint_monitor_only: { load: 30, fault: { family: 'sensor_drift', params: { magnitude: 0.3 }, t_start_s: 20 }, fb: 'monitor' },
  joint_line_fault: { load: 20, fault: { family: 'line_fault', params: { magnitude: 0.5 }, t_start_s: 20 } }
};
function mkCfg(rc) {
  return FL.core.createConfig('TL-001', { initial: { load_kW: rc.load }, fault: rc.fault, feedback_mode: rc.fb || 'closed_loop' });
}
const METRIC_MAP = ['E_load_kWh', 'E_source_kWh', 'E_bat_kWh', 'E_line_kWh', 'E_rotor_kWh', 'E_rotor_int_kWh',
  'E_fuel_kWh', 'eta_cycle_end_pct', 'max_abs_r_true_kW', 'max_abs_f_channel_diff_Hz', 'P_elec_end_kW'];

const runs = {};
let worstRel = 0;
Object.keys(RUNS).forEach((key) => {
  const rc = RUNS[key];
  const g = golden.runs[key];
  const run = FL.registry.createRun({ config: mkCfg(rc), runId: 'TL-GOLDEN-' + key });
  runs[key] = run;
  eq(run.systemId, 'TL-001', key + '：run.systemId = TL-001');
  eq(run.timeseries.t.length, golden.sampling.n, key + '：601 点');
  /* 序列逐点（30 列） */
  Object.keys(g.series).forEach((sid) => {
    const gs = g.series[sid];
    const es = sid === 't' ? run.timeseries.t : run.timeseries.signals[sid];
    if (!es) { ok(false, key + '：引擎缺列 ' + sid); return; }
    const lim = seriesLimit(sid, gs);
    let worst = 0;
    let at = -1;
    for (let i = 0; i < gs.length; i++) {
      const d = Math.abs(es[i] - gs[i]);
      if (!(d <= worst)) { worst = d; at = i; }
    }
    ok(worst <= lim, key + '：' + sid + ' ≤ ' + lim, 'max|diff| = ' + worst + ' @ i=' + at);
    worstRel = Math.max(worstRel, worst / Math.max(1, amax(gs)));
  });
  /* 能量指标（golden metrics 同名同口径） */
  METRIC_MAP.forEach((mid) => {
    const gm = g.metrics[mid];
    if (!gm) return;
    const m = run.metrics.find((x) => x.metric_id === mid);
    ok(!!m && m.value !== null, key + '：引擎指标 ' + mid + ' 可用');
    if (!m || m.value === null) return;
    const lim = gm.unit === 'kWh' ? tol.E_kWh : gm.unit === '%' ? tol.SOC_pp
      : gm.unit === 'Hz' ? tol.f_Hz_atol : Math.max(tol.P_kW_atol, tol.P_kW_rtol * Math.abs(gm.value));
    ok(Math.abs(m.value - gm.value) <= (mid === 'max_abs_r_true_kW' ? tol.r_true_kW : lim),
      key + '：指标 ' + mid, 'engine ' + m.value + ' vs golden ' + gm.value);
  });
  /* SOC 末值（scalars 面） */
  const socEnd = run.timeseries.signals.SOC_true_pct[golden.sampling.n - 1];
  ok(Math.abs(socEnd - g.scalars.SOC_true_end_pct) <= tol.SOC_pp, key + '：SOC_true_end_pct');
  /* 事件（类型/时刻/pre-post n_meas_rpm 与 golden 同） */
  eq(run.events.length, g.events.length, key + '：事件数');
  g.events.forEach((ge, i) => {
    const ee = run.events[i];
    if (!ee) return;
    eq(ee.event_type, ge.event_type, key + '：事件 ' + ge.event_id + ' 类型');
    eq(ee.trigger_s, ge.trigger_s, key + '：事件 ' + ge.event_id + ' 时刻');
    const snaps = run.snapshots.filter((s) => s.event_id === ee.event_id);
    eq(snaps.length, 2, key + '：事件 ' + ge.event_id + ' pre/post 两快照');
    ['pre', 'post'].forEach((ph, j) => {
      const sn = snaps.find((s) => s.phase === ph);
      const gv = ge.snapshots[j].variables;
      ok(sn && Math.abs(sn.variables.n_meas_rpm - gv.n_meas_rpm) <= tol.n_rpm_atol,
        key + '：' + ge.event_id + '-' + ph + ' n_meas_rpm');
      ok(sn && Math.abs(sn.variables.delta_rad - gv.delta_rad) <= tol.delta_rad_atol,
        key + '：' + ge.event_id + '-' + ph + ' delta_rad');
      ok(sn && Math.abs(sn.variables.P_elec_kW - gv.P_elec_kW) <= tol.P_kW_atol,
        key + '：' + ge.event_id + '-' + ph + ' P_elec_kW');
    });
  });
  /* 质量检查零 fail + scope + run_hash */
  const fails = run.quality.filter((q) => q.status === 'fail');
  ok(fails.length === 0, key + '：质量检查零 fail', fails.map((q) => q.check_id + ':' + q.message).join(' | '));
  ok(run.quality.some((q) => q.check_id === 'energy-balance' && q.status === 'pass'), key + '：energy-balance（含 E_line 项）pass');
  eq(run.manifest.scope, 'extension_preview', key + '：scope = extension_preview（§1.2）');
  eq(FL.registry.verifyRunHash(run), true, key + '：run_hash 可重算');
});
ok(worstRel <= 1e-9, '引擎↔oracle 全序列最大相对散差 ≤ 1e-9（实测登记）', String(worstRel));

/* ---------------- 确定性：同配置两次运行 run_hash 相同 ---------------- */
const lfA = FL.registry.createRun({ config: mkCfg(RUNS.joint_line_fault), runId: 'TL-DET-A' });
const lfB = FL.registry.createRun({ config: mkCfg(RUNS.joint_line_fault), runId: 'TL-DET-B' });
eq(lfA.manifest.run_hash, lfB.manifest.run_hash, 'line_fault 同配置两次 run_hash 相同（零墙钟）');

/* ---------------- 物理锚点（§3.1/§3.2） ---------------- */
const lf = runs.joint_line_fault.timeseries.signals;
ok(Math.abs(lf.delta_rad[0] - Math.asin(0.2)) <= 1e-15, 'line_fault δ₀ = arcsin(0.2)（Q3 出口基线）');
ok(Math.abs(lf.P_elec_kW[0] - 10) <= 1e-9, 'line_fault 初值 P_elec = 10 kW');
eq(lf.P_elec_kW[200], 0, 'line_fault 故障窗 post 行 P_elec = 0（p_elec_scale = 0）');
ok(lf.P_elec_kW[205] > 10, 'line_fault 清除后 P_elec 冲高（同步功率回拉）');
ok(Math.max.apply(null, lf.f_true_Hz) - 50 <= 1.0, 'line_fault |Δf| ≤ 1 Hz（故障窗域）');
const hl = runs.joint_healthy.timeseries.signals;
ok(hl.delta_rad.every((v) => v === 0) && hl.P_elec_kW.every((v) => v === 0), 'joint_healthy 零出口基线 δ ≡ 0、P_elec ≡ 0');
const ls = runs.joint_load_step.timeseries.signals;
ok(Math.abs(ls.delta_rad[600] * 180 / Math.PI - (-11.4)) < 0.1, 'load_step 终点 δ ≈ −11.4°（A2-2 精确恒等式预填）');
/* F-1 域外角点：无穷母线下 sensor_drift 频率被钳、调速器持续减燃料至负净功区 */
const sd = runs.joint_sensor_drift.timeseries.signals;
ok(Math.min.apply(null, sd.f_true_Hz) > 49.99, 'F-1：sensor_drift 真实频率被电网钳在 ≈50 Hz（无 49.7 Hz 滑差）');
ok(sd.P_gen_true_kW[600] < 0, 'F-1：sensor_drift 末值 P_gen < 0（负净功外推区——登记角点）');
const tlDef = FL.systems.get('TL-001');
ok(tlDef.model.limitations.some((s) => s.indexOf('F-1') !== -1), 'F-1 已写入 TL-001 limitations（诚实登记）');

/* ---------------- 因果链 ---------------- */
const lfCausal = runs.joint_line_fault.causal;
eq(lfCausal.nodes.length, 5, 'line_fault 因果链 5 节点');
ok(lfCausal.headline.indexOf('功角') !== -1 && lfCausal.headline.indexOf('—') === -1, 'line_fault 因果 headline 占位符全部解析', lfCausal.headline);

/* ---------------- validateConfig 守卫 ---------------- */
function rejects(sid, patch, field, name) {
  const cfg = FL.core.createConfig(sid, patch);
  const v = FL.core.validateConfig(cfg);
  ok(!v.ok && v.errors.some((e) => e.field === field), name, JSON.stringify(v.errors));
}
rejects('GT-001', { fault: { family: 'line_fault', params: {}, t_start_s: 20 } }, 'fault.family', 'GT-001 拒绝 line_fault 族（TL 专属）');
rejects('TL-001', { fault: { family: 'line_fault', params: { magnitude: 0.15 }, t_start_s: 20 } }, 'fault.params.magnitude', 'line_fault 持续时间须落 0.1 s 网格');
rejects('TL-001', { fault: { family: 'line_fault', params: { magnitude: 1.0 }, t_start_s: 59 } }, 'fault.params.magnitude', 'line_fault 清除时刻须早于 duration（或 t_start 越界）');
const defCfg = FL.core.createConfig('TL-001', {});
eq(defCfg.fault.family, 'line_fault', 'TL-001 默认故障族 = line_fault（主实验）');
eq(defCfg.initial.load_kW, 20, 'TL-001 默认负载 20 kW（Q3 出口基线）');
eq(defCfg.inertia_model, undefined, 'TL-001 配置不携带 inertia_model（恒 thermo 热力链，无轨选择面）');

/* ---------------- 源级守卫 ---------------- */
const engineSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'engine.js'), 'utf8');
const iTl = engineSrc.indexOf("else if (system.id === 'TL-001') sim = simulateTL001(system, cfg, t);");
const iGt = engineSrc.indexOf('else sim = simulateGT001(system, cfg, t);');
ok(iTl !== -1 && iGt !== -1 && iTl < iGt, '分派守卫：TL-001 显式分支先于 GT 兜底（禁止静默落入 GT 独立物理）');
const arenaSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'pages', 'arena.js'), 'utf8');
ok(arenaSrc.indexOf("const ARENA_EXCLUDED = ['TL-001'];") !== -1, 'Arena 排除 TL-001（§2.4 不入盲测池）');
const systemsSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'systems.js'), 'utf8');
const unitsBlock = systemsSrc.slice(systemsSrc.indexOf('var UNITS = {'), systemsSrc.indexOf('};', systemsSrc.indexOf('var UNITS = {')));
ok(unitsBlock.indexOf("'rad'") === -1, 'systems.js UNITS 未增 rad（UNITS 进入 model_hash——改动会扰动全系统 run_hash）');

/* ==================================================================
 * TL 联合轨 v2 droop 轨（V1200 B2-2，TL001_V2_G2B_SPEC_APPROVED v1.0 §4 项 7 / 评审 B 第二轮改动清单——
 * **只追加**：上方 v1（integral 轨）断言全部保持）：引擎 ↔ gt_tl_joint_v2 golden（8 个引擎映射局，
 * joint_gt_standalone 仅 oracle 侧）+ R-B2-01 四约束探针 + line_trip 守卫 + 零参数编码 + 文本落点。
 * ================================================================== */
const golden2 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'golden', 'gt_tl_joint_v2.json'), 'utf8'));
const tol2 = golden2.tolerances.gate;
eq(golden2.golden_id, 'gt_tl_joint_v2', 'v2：golden_id = gt_tl_joint_v2');
eq(golden2.governor_model, 'droop', 'v2：golden governor_model = droop');
eq(golden2.model_version, '1.0.0', 'v2：model_version 维持 1.0.0（Q7）');
ok(String(golden2.supersedes).indexOf('gt_tl_joint_v1') === 0, 'v2：supersedes 指 v1（integral 轨参照字串）');
eq(Object.keys(golden2.runs).length, 9, 'v2：golden 9 Run');
['f_Hz_atol', 'n_rpm_atol', 'T_K_atol', 'p_kPa_atol', 'P_kW_rtol', 'P_kW_atol', 'E_kWh', 'SOC_pp', 'r_true_kW', 't_s',
  'delta_rad_atol', 'omega_rad_s_atol'].forEach((k) => eq(tol2[k], tol[k], 'v2：gate ' + k + ' 沿用 v1 值'));
const RUNS2 = Object.assign({}, RUNS, {
  joint_line_trip: { load: 20, fault: { family: 'line_trip', params: {}, t_start_s: 20 } }
});
function mkCfg2(rc) {
  return FL.core.createConfig('TL-001', { initial: { load_kW: rc.load }, fault: rc.fault, feedback_mode: rc.fb || 'closed_loop',
    governor_model: 'droop' });
}
const runs2 = {};
const worst2 = {};
Object.keys(RUNS2).forEach((key) => {
  const g = golden2.runs[key];
  const run = FL.registry.createRun({ config: mkCfg2(RUNS2[key]), runId: 'TL2-GOLDEN-' + key });
  runs2[key] = run;
  eq(run.config.governor_model, 'droop', 'v2 ' + key + '：cfg.governor_model = droop');
  Object.keys(g.series).forEach((sid) => {
    const gs = g.series[sid];
    const es = sid === 't' ? run.timeseries.t : run.timeseries.signals[sid];
    if (!es) { ok(false, 'v2 ' + key + '：引擎缺列 ' + sid); return; }
    const lim = seriesLimit(sid, gs);
    let w = 0;
    let at = -1;
    for (let i = 0; i < gs.length; i++) {
      const d = Math.abs(es[i] - gs[i]);
      if (!(d <= w)) { w = d; at = i; }
    }
    ok(w <= lim, 'v2 ' + key + '：' + sid + ' ≤ ' + lim, 'max|diff| = ' + w + ' @ i=' + at);
    const cls = sid.endsWith('_rad_s') ? 'omega_rad_s' : sid.endsWith('_rad') ? 'delta_rad' : sid.endsWith('_Hz') ? 'f_Hz'
      : sid.endsWith('_rpm') ? 'n_rpm' : sid.endsWith('_K') ? 'T_K' : sid.endsWith('_kPa') ? 'p_kPa' : sid.endsWith('_kW') ? 'P_kW' : 'other';
    worst2[cls] = Math.max(worst2[cls] || 0, w);
  });
  METRIC_MAP.forEach((mid) => {
    const gm = g.metrics[mid];
    if (!gm) return;
    const m = run.metrics.find((x) => x.metric_id === mid);
    ok(!!m && m.value !== null, 'v2 ' + key + '：引擎指标 ' + mid + ' 可用');
    if (!m || m.value === null) return;
    const lim = gm.unit === 'kWh' ? tol2.E_kWh : gm.unit === '%' ? tol2.SOC_pp
      : gm.unit === 'Hz' ? tol2.f_Hz_atol : Math.max(tol2.P_kW_atol, tol2.P_kW_rtol * Math.abs(gm.value));
    ok(Math.abs(m.value - gm.value) <= (mid === 'max_abs_r_true_kW' ? tol2.r_true_kW : lim),
      'v2 ' + key + '：指标 ' + mid, 'engine ' + m.value + ' vs golden ' + gm.value);
  });
  eq(run.events.length, g.events.length, 'v2 ' + key + '：事件数');
  g.events.forEach((ge, i) => {
    const ee = run.events[i];
    if (!ee) return;
    eq(ee.event_type, ge.event_type, 'v2 ' + key + '：事件 ' + ge.event_id + ' 类型');
    eq(ee.trigger_s, ge.trigger_s, 'v2 ' + key + '：事件 ' + ge.event_id + ' 时刻');
    eq(ee.magnitude, ge.magnitude, 'v2 ' + key + '：事件 ' + ge.event_id + ' magnitude 与 golden 同');
  });
  const fails2 = run.quality.filter((q) => q.status === 'fail');
  ok(fails2.length === 0, 'v2 ' + key + '：质量检查零 fail', fails2.map((q) => q.check_id + ':' + q.message).join(' | '));
  eq(FL.registry.verifyRunHash(run), true, 'v2 ' + key + '：run_hash 可重算');
});
/* gate 余量实测（§4 项 4：引擎↔oracle 双实现实测复核——各类门 ≥ 实测 ×10） */
const GATE_OF = { f_Hz: tol2.f_Hz_atol, n_rpm: tol2.n_rpm_atol, T_K: tol2.T_K_atol, delta_rad: tol2.delta_rad_atol,
  omega_rad_s: tol2.omega_rad_s_atol, p_kPa: tol2.p_kPa_atol };
Object.keys(GATE_OF).forEach((cls) => {
  if (worst2[cls] === undefined) return;
  ok(worst2[cls] * 10 <= GATE_OF[cls], 'v2 gate 余量：' + cls + ' 实测 ×10 ≤ 门', 'worst ' + worst2[cls] + ' vs gate ' + GATE_OF[cls]);
});

/* 锚点硬断言（GLJ-8/9 引擎侧镜像） */
const lt2 = runs2.joint_line_trip.timeseries.signals;
ok(Math.abs(lt2.delta_rad[600] - Math.asin(0.4)) <= 1e-6, 'v2 line_trip：δ_end = asin(10/25) ±1e-6 rad', String(lt2.delta_rad[600]));
ok(Math.abs(lt2.P_elec_kW[600] - 10) <= 1e-6, 'v2 line_trip：P_elec_end = 10 ±1e-6 kW');
ok(Math.abs(lt2.P_elec_kW[200] - 0.5 * lt2.P_elec_kW[199] * (lt2.f_true_Hz[200] / lt2.f_true_Hz[199]) *
  Math.sin(lt2.delta_rad[200]) / Math.sin(lt2.delta_rad[199])) <= 1e-9, 'v2 line_trip：跳闸 post 行 P_elec 按 s = 1/2 缩放');
const sd2 = runs2.joint_sensor_drift.timeseries.signals;
ok(Math.abs(sd2.P_gen_cmd_kW[600] - (25 - 7.5 * 0.3)) <= 1e-6, 'v2 sensor_drift：u_end = u_ref − K_D·b ±1e-6', String(sd2.P_gen_cmd_kW[600]));
ok(sd2.P_gen_true_kW[600] > 0, 'v2 sensor_drift：P_gen > 0（droop 轨 F-1 消除）');
ok(Math.abs(runs2.joint_load_step.timeseries.signals.P_elec_kW[600] + 10) <= 1e-6, 'v2 load_step：P_elec_end = −10 ±1e-6 kW');
/* GLJ-10 镜像：healthy / monitor_only droop ≡ integral 逐位（f ≡ 50.0） */
['joint_healthy', 'joint_monitor_only'].forEach((key) => {
  const a = runs2[key].timeseries.signals;
  const b = runs[key].timeseries.signals;
  ok(Object.keys(b).every((sid) => JSON.stringify(a[sid]) === JSON.stringify(b[sid])), 'v2 ' + key + '：droop 序列 ≡ integral 逐位');
});

/* line_trip 零参数编码（Q19）+ 族目录 */
const ltEv = runs2.joint_line_trip.events[0];
eq(ltEv.magnitude, null, 'v2 line_trip：事件 magnitude = null（零参数族）');
eq(ltEv.unit, null, 'v2 line_trip：事件 unit = null');
eq(ltEv.target_signal, 'P_elec_kW', 'v2 line_trip：target_signal = P_elec_kW');
eq(runs2.joint_line_trip.events.length, 1, 'v2 line_trip：无清除事件（永久）');
eq(runs2.joint_line_trip.truth.peakMagnitude, null, 'v2 line_trip：truth.peakMagnitude = null');
const famOrder = tlDef.faults.map((f) => f.family);
eq(famOrder[0], 'line_fault', 'v2：默认族仍为 line_fault（目录首位）');
eq(famOrder[1], 'line_trip', 'v2：line_trip 排在 line_fault 之后（Q14）');
eq(tlDef.faults[1].id, 'tl_single_circuit_trip', 'v2：line_trip fault_id = tl_single_circuit_trip（SystemDef 与 golden 一致）');
eq(golden2.runs.joint_line_trip.fault.fault_id, 'tl_single_circuit_trip', 'v2：golden fault 块 fault_id 一致');
eq(tlDef.faults[1].params.length, 0, 'v2：line_trip params = []（零参数族）');

/* 守卫：line_trip ∧ integral 拒收；他系统拒收 line_trip；枚举 */
rejects('TL-001', { fault: { family: 'line_trip', params: {}, t_start_s: 20 } }, 'fault.family', 'v2：line_trip ∧ 缺省（integral）拒收');
rejects('TL-001', { fault: { family: 'line_trip', params: {}, t_start_s: 20 }, governor_model: 'integral' }, 'fault.family', 'v2：line_trip ∧ 显式 integral 拒收');
rejects('GT-001', { fault: { family: 'line_trip', params: {}, t_start_s: 20 } }, 'fault.family', 'v2：GT-001 拒绝 line_trip');
rejects('TL-001', { governor_model: 'pid' }, 'governor_model', 'v2：governor_model 枚举守卫（integral | droop）');
rejects('TL-001', { fault: { family: 'line_trip', params: {}, t_start_s: 20, t_clear_s: 30 }, governor_model: 'droop' }, 'fault.t_clear_s',
  'v2（R-C-07）：line_trip 永久跳闸不接受 t_clear_s');
(() => {
  /* R-C-02：droop 轨因果卡按轨替换——不混入积分轨专属条目；integral 轨原样 */
  const hd = FL.registry.createRun({ config: FL.core.createConfig('TL-001', { governor_model: 'droop', fault: { family: 'none' } }), runId: 'RC02-D' });
  const hi = FL.registry.createRun({ config: FL.core.createConfig('TL-001', { fault: { family: 'none' } }), runId: 'RC02-I' });
  const jd = JSON.stringify(hd.causal);
  ok(jd.indexOf('A-tl-manifold') === -1 && jd.indexOf('F-1') === -1 && jd.indexOf('A-gov-integral') === -1,
    'v2（R-C-02）：droop 健康局因果卡不含积分轨专属条目（A-tl-manifold / A-gov-integral / F-1）');
  ok(jd.indexOf('A-tl-droop-steady') !== -1, 'v2（R-C-02）：droop 健康局因果卡含 droop 稳态假设');
  const ji = JSON.stringify(hi.causal);
  ok(ji.indexOf('A-tl-manifold') !== -1 && ji.indexOf('F-1') !== -1, 'v2（R-C-02）：integral 轨因果卡原样保留积分轨条目');
  eq(tlDef.summaryFor({ systemId: 'TL-001', governor_model: 'droop' }).indexOf('积分调速器'), -1, 'v2（R-C-02）：droop 摘要为替换（不含积分调速器表述）');
  eq(tlDef.summaryFor({ systemId: 'TL-001' }), tlDef.summary, 'v2：integral / 缺省摘要 = 静态字段');
})();
ok(FL.core.validateConfig(FL.core.createConfig('GT-001', { governor_model: 'droop' })).ok, 'v2：GT-001 带残留 governor_model 不新增拒收（R-B2-01 ②）');

/* R-B2-01 ③ 不盖章 + ④ 探针 */
eq(FL.core.createConfig('TL-001', {}).governor_model, undefined, 'v2：默认配置不盖章 governor_model（R-B2-01 ③）');
eq(FL.systems.get('TL-001').defaults.governor_model, undefined, 'v2：SystemDef defaults 不声明 governor_model（R-B2-02）');
(() => {
  const ca = FL.registry.createRun({ config: FL.core.createConfig('TL-001', {}), runId: 'P4-A', createdAt: '2026-11-30T00:00:00Z' });
  const cb = FL.registry.createRun({ config: FL.core.createConfig('TL-001', { governor_model: 'integral' }), runId: 'P4-A', createdAt: '2026-11-30T00:00:00Z' });
  eq(cb.configHash, ca.configHash, 'v2 探针④：缺省 ≡ 显式 integral config_hash 逐位相等');
  eq(cb.manifest.run_hash, ca.manifest.run_hash, 'v2 探针④：缺省 ≡ 显式 integral run_hash 逐位相等');
  const cd = FL.registry.createRun({ config: FL.core.createConfig('TL-001', { governor_model: 'droop' }), runId: 'P4-A', createdAt: '2026-11-30T00:00:00Z' });
  ok(cd.configHash !== ca.configHash, 'v2：droop 配置获独立 config_hash（条件投影①）');
  eq(cd.modelHash, ca.modelHash, 'v2：droop / integral model_hash 相同（子对象不入九字段——R-2 登记）');
  const ga = FL.registry.createRun({ config: FL.core.createConfig('GT-001', {}), runId: 'P4-G', createdAt: '2026-11-30T00:00:00Z' });
  const gb = FL.registry.createRun({ config: FL.core.createConfig('GT-001', { governor_model: 'droop' }), runId: 'P4-G', createdAt: '2026-11-30T00:00:00Z' });
  eq(gb.configHash, ga.configHash, 'v2 探针④：GT-001 带残留 governor_model:droop 时 config_hash 不变');
  eq(gb.manifest.run_hash, ga.manifest.run_hash, 'v2 探针④：GT-001 带残留键 run_hash 不变');
})();
ok(unitsBlock.indexOf("'p.u.'") === -1, 'v2：systems.js UNITS 未增 p.u.（line_trip 0.5 只入 golden fault 块——Q19）');

/* 文本落点（R-B2-02）：droop 子对象 + 轨感知派生；既有 TL 文本不改 */
const gd = tlDef.model.governor_droop;
ok(!!gd && Array.isArray(gd.assumptions) && gd.assumptions.length >= 3, 'v2：TL001.model.governor_droop 子对象存在');
eq(tlDef.levelFor({ systemId: 'TL-001' }), tlDef.level, 'v2：levelFor(缺省) = 静态 level（逐字不变）');
eq(tlDef.levelFor({ systemId: 'TL-001', governor_model: 'droop' }), gd.level_on, 'v2：levelFor(droop) = level_on');
eq(runs2.joint_sensor_drift.causal.headline.indexOf('下垂') !== -1, true, 'v2：sensor_drift droop 因果模板按轨选取');
eq(runs.joint_sensor_drift.causal.headline.indexOf('下垂'), -1, 'v2：integral 轨因果模板不变');
eq(runs2.joint_line_trip.causal.nodes.length, 4, 'v2：tl-line-trip 因果链 4 节点');
ok(runs2.joint_line_trip.causal.headline.indexOf('NaN') === -1 && runs2.joint_line_trip.causal.headline.indexOf('{') === -1,
  'v2：line_trip 因果 headline 占位符全部解析', runs2.joint_line_trip.causal.headline);
ok(runs2.joint_line_trip.causal.assumptions.some((a) => a.indexOf('A-tl-two-circuit：') === 0), 'v2：line_trip 因果假设解析到子对象条目');
eq(runs2.joint_sensor_drift.events[0].description, gd.faults.sensor_drift.description, 'v2：droop sensor_drift 事件描述取子对象变体');
eq(runs.joint_sensor_drift.events[0].description.indexOf('下垂'), -1, 'v2：integral sensor_drift 事件描述不变');

/* compareRuns additive governor-model 检查（R-B2-06） */
(() => {
  const cmpCross = FL.core.compareRuns(runs.joint_sensor_drift, runs2.joint_sensor_drift);
  const c1 = cmpCross.checks.find((c) => c.id === 'governor-model');
  ok(!!c1 && c1.status === 'fail', 'v2：compareRuns 跨轨 → governor-model 检查 fail（不可归因于故障）');
  const cmpSame = FL.core.compareRuns(runs2.joint_healthy, runs2.joint_sensor_drift);
  const c2 = cmpSame.checks.find((c) => c.id === 'governor-model');
  ok(!!c2 && c2.status === 'pass', 'v2：compareRuns 同为 droop → governor-model pass');
  const gtA = FL.registry.createRun({ config: FL.core.createConfig('GT-001', {}), runId: 'CMP-GT-A' });
  const gtB = FL.registry.createRun({ config: FL.core.createConfig('GT-001', { fault: { family: 'none' } }), runId: 'CMP-GT-B' });
  ok(!FL.core.compareRuns(gtA, gtB).checks.some((c) => c.id === 'governor-model'), 'v2：非 TL 对比不出现 governor-model 检查（additive 范围）');
})();

/* C-3（V1200 B2-4 / Q-B2-3(a)，CHG-20261130-02）：droop 轨 approved_tl；integral 轨维持 extension_preview */
Object.keys(runs2).forEach((key) => eq(runs2[key].manifest.scope, 'approved_tl', 'C-3 v2 ' + key + '：scope = approved_tl'));
Object.keys(runs).forEach((key) => eq(runs[key].manifest.scope, 'extension_preview', 'C-3 v1 ' + key + '：integral 轨 scope 维持 extension_preview'));
(() => {
  const cls = (o) => FL.scope.classify(FL.core.createConfig('TL-001', o));
  eq(cls({ governor_model: 'droop', initial: { load_kW: 25 } }), 'extension_preview', 'C-3：非 golden 基线负载（25 kW）不入 approved_tl');
  eq(cls({ governor_model: 'droop', noise: { enabled: true, seed: 1, level: 1 } }), 'extension_preview', 'C-3：噪声开启不入 approved_tl');
  eq(cls({ governor_model: 'droop', fault: { family: 'line_fault', params: { magnitude: 1.0 }, t_start_s: 30 } }), 'approved_tl', 'C-3：幅值 / 时刻不钉（FC 式）');
  eq(cls({ governor_model: 'integral' }), 'extension_preview', 'C-3：显式 integral 维持 extension_preview（F-1 角点保留）');
  eq(FL.scope.classify(FL.systems.presetConfig('TL-001')), 'approved_tl', 'Q-B2-1：UI 起手配置（presetConfig）落在 approved_tl');
  eq(FL.systems.presetConfig('TL-001').governor_model, 'droop', 'Q-B2-1：presetConfig 显式 droop');
  eq(FL.systems.defaultConfig('TL-001').governor_model, undefined, 'Q-B2-1：defaultConfig 零改（不盖章）');
  ['FL-001', 'FC-001', 'GT-001', 'PV-001', 'WT-001', 'MG-001'].forEach((sid) => eq(JSON.stringify(FL.systems.presetConfig(sid)),
    JSON.stringify(FL.systems.defaultConfig(sid)), 'Q-B2-1：' + sid + ' presetConfig ≡ defaultConfig（无 presets）'));
})();

/* 场景层（Q18）：EVENT_KEYS +1、显式才入哈希、line_trip 需显式 droop */
(() => {
  const SC = FL.core.scenario;
  const base = { scenario_id: 'tl-v2', version: 1, system: 'TL-001',
    events: [{ key: 'a', family: 'sensor_drift', params: { magnitude: 0.3 }, t_start_s: 20, feedback_mode: 'closed_loop' }] };
  const withInt = JSON.parse(JSON.stringify(base));
  withInt.events[0].governor_model = 'integral';
  const withDroop = JSON.parse(JSON.stringify(base));
  withDroop.events[0].governor_model = 'droop';
  ok(SC.parseScenario(withDroop).ok, 'v2 场景：governor_model = droop 可解析');
  ok(SC.scenarioHash(withDroop) !== SC.scenarioHash(base), 'v2 场景：显式 droop 入 scenarioHash');
  ok(SC.scenarioHash(withInt) !== SC.scenarioHash(base), 'v2 场景：显式 integral 亦入哈希（显式键条件式——electrochem 先例）');
  const trip = { scenario_id: 'tl-trip', version: 1, system: 'TL-001',
    events: [{ key: 't', family: 'line_trip', params: {}, t_start_s: 20, feedback_mode: 'closed_loop' }] };
  ok(!SC.parseScenario(trip).ok, 'v2 场景：line_trip 缺 governor_model 拒收');
  trip.events[0].governor_model = 'droop';
  ok(SC.parseScenario(trip).ok, 'v2 场景：line_trip + 显式 droop 可解析');
  const gtEv = { scenario_id: 'gt-x', version: 1, system: 'GT-001',
    events: [{ key: 'g', family: 'sensor_drift', params: { magnitude: 0.3 }, t_start_s: 20, feedback_mode: 'closed_loop', governor_model: 'droop' }] };
  ok(!SC.parseScenario(gtEv).ok, 'v2 场景：GT-001 事件携带 governor_model 拒收（未声明该轨）');
  const scSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'scenario.js'), 'utf8');
  ok(/var EVENT_KEYS = \[[^\]]*'governor_model'[^\]]*\]/.test(scSrc), 'v2 场景：EVENT_KEYS 含 governor_model（源级）');
})();

console.log('PASS ' + pass + ' / FAIL ' + fail + (fail ? '' : '  ✓'));
if (fail) {
  console.log('FAILURES:');
  failures.slice(0, 40).forEach((f) => console.log('  - ' + f));
  process.exit(1);
}
console.log('TL-001 联合轨引擎↔gt_tl_joint_v1 golden 一致性测试全部通过（7 Run × 30 列 T-B gate + 指标/事件/质量/scope/哈希 + 守卫 + F-1 登记面；引擎↔oracle 最大相对散差 ' + worstRel.toExponential(2) + '）；' +
  'v2 droop 轨引擎↔gt_tl_joint_v2（8 Run × 30 列）+ 四约束探针 + line_trip 守卫全部通过（gate 实测 ' + JSON.stringify(worst2) + '）。');
