/* owner: core-contract | module: scope | contract: BACKLOG_APPROVED §1.5 / MODEL_VALIDATION_SPEC SA-24 / G0-DEC-14
   批准范围守卫（P0b-07 / I-10）：P0 验收只认 FL-001 × 固定白名单场景；
   白名单外的 Run/导出一律标 scope='extension_preview'（扩展预览·未评审），
   不得进入 P0 验收或 golden 比对。纯函数、零 DOM。
   SA-24 白名单扩展（FLEXT_G2B_SPEC_APPROVED §4 显式 CHG 面 / CHG-20261104-03）：
   FL-001 families 增 actuator_fault（converter_current_limit，限幅 55% @20.0 s），
   actuator 物理规格见 FLEXT_G2B_SPEC_APPROVED §1（EQ-A/EQ-B，双轨 τ=1.5/0.4 s）；
   FC-001 approved_fc 族条件同步扩为 none/sensor_drift/load_step/actuator_fault
   （FCEXT_G2B_SPEC_APPROVED §5：FC 新族入 approved_fc）。 */
(function () {
  'use strict';

  var FL = window.FL = window.FL || {};
  FL.core = FL.core || {};

  /* SA-24 白名单：P0 唯一允许的场景集合（v1.1 增 actuator_fault：FLEXT_G2B_SPEC_APPROVED §4） */
  var APPROVED = {
    systemId: 'FL-001',
    modelId: 'fl001',
    modelVersion: 'fl001.1',
    duration_s: 60,
    dt_s: 0.1,
    fault_time_s: 20.0,
    bias_A: 10,
    actuator_magnitude_pct: 55,
    families: ['none', 'sensor_drift', 'actuator_fault'],
    feedback_modes: ['closed_loop', 'monitor'],
    initial_load_kW: 30,
    initial_SOC_pct: 60
  };

  /* C-3 TL-001 droop 轨升 approved（V1200 第二批 B2-4；TL001_V2_G2B_SPEC_APPROVED v1.0 Q17 + V1200 Q-B2-3(a)
     FC 式口径，CHG-20261130-02）：governor_model = droop 为条件（integral 轨维持 extension_preview——F-1
     角点保留）；六族 × 两模式，幅值 / 时刻不钉（FC 先例）；时长 / 步长 / SOC 初值钉系统默认；
     初始负载取 gt_tl_joint_v2 golden 的两个基线（20 kW 出口基线 / 30 kW 零出口基线——用户 2026-12-01 确认，登记于
     V1200 §5，引擎↔golden 逐点覆盖面）；无噪声。scope 不入任何哈希（面⑥ additive）。 */
  var APPROVED_TL = {
    systemId: 'TL-001',
    modelId: 'tl.transmission.l0',
    modelVersion: '1.0.0',
    governor_model: 'droop',
    duration_s: 60,
    dt_s: 0.1,
    families: ['none', 'sensor_drift', 'load_step', 'actuator_fault', 'line_fault', 'line_trip'],
    feedback_modes: ['closed_loop', 'monitor'],
    initial_load_kW: [20, 30],
    initial_SOC_pct: 60
  };

  function isNumEq(a, b, tol) {
    return typeof a === 'number' && isFinite(a) && Math.abs(a - b) <= (tol || 1e-9);
  }

  /* classify(config) -> 'approved_p0' | 'approved_fc' | 'approved_tl' | 'extension_preview'
     config 为实现配置（systemId/fault/initial/noise...）或已 ScenarioConfig 化对象均可。
     FC-001 approved_fc（V3-04 / CHG-20261030-12）：G2b-lite 闭环 + 升正式；
     SA-24 白名单仍不含 FC-001（不进入 P0 验收路径，验收口径独立成表）。
     FC 族条件 v1.1 扩为 none/sensor_drift/load_step/actuator_fault
     （FCEXT_G2B_SPEC_APPROVED §5：FC 新族入 approved_fc）。 */
  function classify(config) {
    if (!config || typeof config !== 'object') return 'extension_preview';
    if (config.systemId === 'FC-001' && config.modelId === 'fc.pem.l0'
      && config.modelVersion === '1.1.0'
      && config.duration_s === 60 && config.dt_s === 0.1
      && config.fault && (config.fault.family === 'none' || config.fault.family === 'sensor_drift'
        || config.fault.family === 'load_step' || config.fault.family === 'actuator_fault')
      && config.initial && config.initial.load_kW === 30 && config.initial.SOC_pct === 60
      && !(config.noise && (config.noise.enabled === true || (config.noise.seed != null && config.noise.level > 0)))) {
      return 'approved_fc';
    }
    if (config.systemId === APPROVED_TL.systemId && config.modelId === APPROVED_TL.modelId
      && config.modelVersion === APPROVED_TL.modelVersion
      && config.governor_model === APPROVED_TL.governor_model
      && config.duration_s === APPROVED_TL.duration_s && config.dt_s === APPROVED_TL.dt_s
      && config.fault && APPROVED_TL.families.indexOf(config.fault.family) !== -1
      && APPROVED_TL.feedback_modes.indexOf(config.feedback_mode) !== -1
      && config.initial && APPROVED_TL.initial_load_kW.indexOf(config.initial.load_kW) !== -1
      && config.initial.SOC_pct === APPROVED_TL.initial_SOC_pct
      && !(config.noise && (config.noise.enabled === true || (config.noise.seed != null && config.noise.level > 0)))) {
      return 'approved_tl';
    }
    var systemId = config.systemId || null;
    var modelId = config.modelId || config.model_id || null;
    var family = config.fault && config.fault.family ? config.fault.family
      : (config.bias_A > 0 ? 'sensor_drift' : (config.fault_time_s != null ? 'none' : null));
    var faulted = family && family !== 'none';
    var magnitude = faulted
      ? (config.fault && config.fault.params && config.fault.params.magnitude)
      : (config.bias_A != null ? config.bias_A : 0);
    var tStart = faulted
      ? (config.fault && config.fault.t_start_s)
      : (config.fault_time_s != null ? config.fault_time_s : null);
    var mode = config.feedback_mode || null;
    var load = config.initial ? config.initial.load_kW : config.initial_load_kW;
    var soc = config.initial ? config.initial.SOC_pct : config.initial_SOC_pct;
    var noiseOn = !!(config.noise && (config.noise.enabled === true || (config.noise.seed != null && config.noise.level > 0)));
    /* 参数钉扎按族取锚（FLEXT_G2B_SPEC_APPROVED §4）：sensor_drift 钉 bias_A=+10 A，
       actuator_fault 钉限幅比例 55%（I_cap = I_ref × 55% = 13.75 A @ load0=30）。 */
    var magnitudeAnchor = family === 'actuator_fault' ? APPROVED.actuator_magnitude_pct : APPROVED.bias_A;

    var ok = systemId === APPROVED.systemId
      && modelId === APPROVED.modelId
      && APPROVED.families.indexOf(family) !== -1
      && APPROVED.feedback_modes.indexOf(mode) !== -1
      && isNumEq(load, APPROVED.initial_load_kW)
      && isNumEq(soc, APPROVED.initial_SOC_pct)
      && isNumEq(config.duration_s, APPROVED.duration_s)
      && isNumEq(config.dt_s, APPROVED.dt_s)
      && !noiseOn
      && (!faulted || (isNumEq(Number(tStart), APPROVED.fault_time_s) && isNumEq(Number(magnitude), magnitudeAnchor)));
    return ok ? 'approved_p0' : 'extension_preview';
  }

  function isApprovedP0(configOrRun) {
    var config = configOrRun && configOrRun.config ? configOrRun.config : configOrRun;
    return classify(config) === 'approved_p0';
  }

  /* 验收门禁：P0 验收/golden 比对路径必须先通过；不通过抛中文错误。
     受控扩展（FL19 RFC §1 / V312 §6 断言 3）：凡 run.manifest.backend 存在（后端 Run），
     即使 config 落在白名单内也不得进入 P0 验收路径——scope 强制 extension_preview
     的执行点之一（classify 本身零改动）。 */
  function assertApprovedP0(configOrRun) {
    if (configOrRun && configOrRun.manifest && configOrRun.manifest.backend) {
      var errB = new Error('[SCOPE] 该运行由数值后端产出（' + configOrRun.manifest.backend.id +
        '），scope=extension_preview：不进入 P0 验收路径（跨实现一致性检查走专用 golden 校验）。');
      errB.name = 'ScopeError';
      errB.code = 'SCOPE-E01';
      errB.next = '后端 Run 的 golden 对照使用 vs_golden_tolerance 检查（V312 §3）';
      throw errB;
    }
    if (!isApprovedP0(configOrRun)) {
      var err = new Error('[SCOPE] 该场景超出 G0 批准范围（扩展预览·未评审）：P0 验收仅接受 FL-001 × 无故障/sensor_drift(+10 A)/actuator_fault(限幅 55%) × @20.0 s × 30 kW/60% × 60 s/0.1 s。');
      err.name = 'ScopeError';
      err.code = 'SCOPE-E01';
      err.next = '改用批准白名单内的配置，或将该 Run 标注为扩展预览且不进入 P0 验收';
      throw err;
    }
    return true;
  }

  FL.scope = {
    APPROVED: APPROVED,
    APPROVED_TL: APPROVED_TL,
    classify: classify,
    isApprovedP0: isApprovedP0,
    assertApprovedP0: assertApprovedP0
  };
})();
