/* owner: core-evidence | module: tests/bundle | contract: NEXT/DATA_CONTRACT_SPEC.md §2.12/§5
   G2 证据包测试（I-06 / T-10/T-11 / 负例矩阵 N-1…N-10）。
   运行：node tests/bundle.test.js；失败非零退出。
   另以子进程调用 python tools/verify_bundle.py 对目录形态做交叉验证（N-2 负例）。 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { bootstrap } = require('./core-load');
const FL = bootstrap();
const core = FL.core;
const bundle = FL.bundle;

let pass = 0;
let fail = 0;
const failures = [];
function ok(cond, name, detail) {
  if (cond) pass++;
  else { fail++; failures.push({ name, detail: detail || '条件为假' }); }
}
function eq(a, b, name) { ok(a === b, name, 'expected ' + JSON.stringify(b) + '，actual ' + JSON.stringify(a)); }
function expectCode(fn, codeExpected, name) {
  try {
    fn();
    ok(false, name, 'expected 抛 ' + codeExpected + '，实际未抛');
  } catch (e) {
    ok(e && e.code === codeExpected, name,
      'expected ' + codeExpected + '，actual ' + (e && e.code) + '（' + (e && e.message) + '）');
  }
}

const run = FL.registry.createRun({
  config: core.createConfig('FL-001', {}),
  runId: 'RUN-BUNDLE1',
  createdAt: '2026-10-28T00:00:00Z'
});
const GOOD = bundle.buildBundleFiles(run);

/* ------------------------------------------------------------------ *
 * 1. 包结构（T-10）：7 数据文件 + SHA256SUMS.txt
 * ------------------------------------------------------------------ */
eq(Object.keys(GOOD).sort().join(','),
  ['SHA256SUMS.txt', 'checks.json', 'config.json', 'events.json', 'manifest.json',
    'metrics.json', 'model_manifest.json', 'timeseries.csv'].sort().join(','),
  'EvidenceBundle v1 文件集齐全（8 文件）');
const manifest = JSON.parse(GOOD['manifest.json']);
eq(manifest.bundle_schema_version, 'v1', 'bundle_schema_version=v1');
eq(manifest.event_encoding_version, 1, 'event_encoding_version=1');
ok(manifest.files.length === 6, 'manifest.files 列出 6 个数据文件（不含 manifest 自身/SHA256SUMS）');
const sumsLines = GOOD['SHA256SUMS.txt'].trim().split('\n');
eq(sumsLines.length, 7, 'SHA256SUMS.txt 含 7 条记录');
const fl = core;
const runHashInSums = sumsLines.some((l) => l.endsWith('manifest.json'));
ok(runHashInSums, 'SHA256SUMS 覆盖 manifest.json');
ok(manifest.integrity.run_hash === run.manifest.run_hash, 'manifest 记录 run_hash');
ok(manifest.created_at !== undefined && manifest.integrity.run_hash,
  'created_at 在场但不参与 run_hash（由 registry 测试覆盖确定性）');

/* CSV 规范（§3.3） */
const csv = GOOD['timeseries.csv'];
ok(csv.charCodeAt(0) === 0xFEFF, 'CSV 带 BOM');
const csvBody = csv.replace(/^\uFEFF/, '');
ok((csvBody.match(/#/g) || []).length >= 6, 'CSV 前 6 行 # 元数据注释');
ok(csvBody.indexOf('# run_hash=' + run.manifest.run_hash) !== -1, 'CSV 注释含 run_hash');
ok(csvBody.split('\n').filter((l) => l.trim() && l[0] !== '#').length === 602, '表头 + 601 数据行');

/* ------------------------------------------------------------------ *
 * 2. 导入重载（T-10）：哈希→Schema→重算→run_hash 全通过
 * ------------------------------------------------------------------ */
const imp = bundle.importBundle(Object.assign({}, GOOD));
eq(imp.role, 'imported', '导入角色=imported');
eq(imp.manifest.run_hash, run.manifest.run_hash, '重载后 run_hash 一致');
eq(JSON.stringify(imp.timeseries.t), JSON.stringify(run.timeseries.t), '重载 TimeSeries.t 逐点一致');
eq(JSON.stringify(imp.timeseries.signals.I_bat_true_A), JSON.stringify(run.timeseries.signals.I_bat_true_A),
  '重载信号逐点一致（最短往返无损）');
eq(imp.metrics.length, run.metrics.length, '重载指标数量一致');
eq(imp.quality.length, run.quality.length, '重载检查数量一致');
eq(JSON.parse(JSON.stringify(imp.manifest.verification)).model_validation, 'not_performed', '导入保留三级证据声明');
const srcBefore = JSON.stringify(run);
bundle.importBundle(Object.assign({}, GOOD));
eq(JSON.stringify(run), srcBefore, '导入不污染存储中的原 Run（不覆盖，契约 §5.1）');

/* reseal 工具：篡改内容后同步更新 manifest.files 与 SHA256SUMS（模拟“语义一致但内容被改”） */
function reseal(files) {
  const manifestObj = JSON.parse(files['manifest.json']);
  manifestObj.files.forEach((f) => {
    f.sha256 = FL.core.sha256(files[f.path]);
    f.bytes = bundle._bytesOf(files[f.path]);
  });
  files['manifest.json'] = JSON.stringify(manifestObj, null, 2);
  const names = Object.keys(files).filter((n) => n !== 'SHA256SUMS.txt');
  files['SHA256SUMS.txt'] = names.map((n) => FL.core.sha256(files[n]) + '  ' + n).join('\n') + '\n';
  return files;
}

/* resealDeep：在 reseal 之上再重算 run_hash（模拟连内容哈希都重算的“完全一致”伪造，
   只能靠“用导入数据重算 metrics 并比对”这一层语义校验抓出——对应 N-3）。 */
function resealDeep(files) {
  const f = reseal(files);
  const m = JSON.parse(f['manifest.json']);
  const csvParsed = bundle.parseCsv(f['timeseries.csv']);
  const eventsFull = JSON.parse(f['events.json']).events || [];
  const events = eventsFull.map((ev) => {
    const copy = JSON.parse(JSON.stringify(ev));
    delete copy.snapshots;
    return copy;
  });
  const hash = FL.registry.computeRunHashFromParts({
    config_hash: m.config_hash,
    model_hash: m.model_hash,
    engine_version: m.engine_version,
    t: csvParsed.t,
    signals: csvParsed.signals,
    events: events,
    metrics: JSON.parse(f['metrics.json']).metrics || [],
    checks: JSON.parse(f['checks.json']).checks || []
  });
  m.integrity.run_hash = hash;
  f['manifest.json'] = JSON.stringify(m, null, 2);
  return reseal(f);
}

/* ------------------------------------------------------------------ *
 * 3. 负例矩阵（§5.3，≥8 例全过且中文错误）
 * ------------------------------------------------------------------ */
/* N-1 缺文件 */
expectCode(() => {
  const f = Object.assign({}, GOOD); delete f['timeseries.csv']; bundle.importBundle(f);
}, 'CN-E01', 'N-1 缺 timeseries.csv → CN-E01');

/* N-2 改 CSV 一行（哈希不符） */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  f['timeseries.csv'] = f['timeseries.csv'].replace(/,25\b/, ',26');
  bundle.importBundle(f);
}, 'CN-E07', 'N-2 篡改 CSV → 内容校验失败 CN-E07（指出文件）');

/* N-3 改 metrics.json 数值（校验和与 run_hash 全部重封 → 仅剩“重算比对”能抓出） */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  const m = JSON.parse(f['metrics.json']);
  m.metrics[0].value = 0.999;
  f['metrics.json'] = JSON.stringify(m, null, 2);
  bundle.importBundle(resealDeep(f));
}, 'CN-E08', 'N-3 篡改指标+深度重封 → 重算比对失败 CN-E08');

/* N-4 时间非单调（重写 CSV + 重封包） */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  const body = f['timeseries.csv'].replace(/^\uFEFF/, '');
  const lines = body.split('\n');
  const hIdx = lines.findIndex((l) => l.startsWith('t_s,'));
  const r1 = lines[hIdx + 1].split(',');
  const r2 = lines[hIdx + 2].split(',');
  lines[hIdx + 2] = [r1[0]].concat(r2.slice(1)).join(','); /* 第二行时间复制第一行 → 非递增 */
  f['timeseries.csv'] = '\uFEFF' + lines.join('\n');
  bundle.importBundle(reseal(f));
}, 'CN-E03', 'N-4 时间非单调 → CN-E03');

/* N-5 NaN（写入 NaN 字面量 + 重封包） */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  const lines = f['timeseries.csv'].replace(/^\uFEFF/, '').split('\n');
  const hIdx = lines.findIndex((l) => l.startsWith('t_s,'));
  const cells = lines[hIdx + 5].split(',');
  cells[1] = 'NaN';
  lines[hIdx + 5] = cells.join(',');
  f['timeseries.csv'] = '\uFEFF' + lines.join('\n');
  bundle.importBundle(reseal(f));
}, 'CN-E04', 'N-5 NaN → CN-E04');

/* N-6 schema 主版本不同 */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  const m = JSON.parse(f['manifest.json']);
  m.schema_version = '2.0.0';
  f['manifest.json'] = JSON.stringify(m, null, 2);
  bundle.importBundle(f);
}, 'CN-E06', 'N-6 schema 主版本 2.0.0 → CN-E06 明确拒绝');
expectCode(() => {
  const f = Object.assign({}, GOOD);
  const m = JSON.parse(f['manifest.json']);
  m.bundle_schema_version = 'v9';
  f['manifest.json'] = JSON.stringify(m, null, 2);
  bundle.importBundle(f);
}, 'CN-E06', 'N-6b bundle 版本未知 → CN-E06');

/* N-7 schema minor 更高（1.1.0）→ 警告 + 接受（ reseal：仅版本声明变化，校验和需重封） */
(function () {
  const f = Object.assign({}, GOOD);
  const m = JSON.parse(f['manifest.json']);
  m.schema_version = '1.1.0';
  f['manifest.json'] = JSON.stringify(m, null, 2);
  const imported = bundle.importBundle(reseal(f));
  ok(Array.isArray(imported.importWarnings) && imported.importWarnings.length > 0,
    'N-7 minor 更高 → 警告并保留（unknown_fields 策略）', JSON.stringify(imported.importWarnings));
})();

/* N-8 超大文件 */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  f['checks.json'] = '{"pad":"' + 'x'.repeat(9 * 1024 * 1024) + '"}';
  bundle.importBundle(f);
}, 'CN-E13', 'N-8 超大文件 → 防护拒绝 CN-E13');

/* N-9 注入字符串：仅作为文本渲染数据，不执行；导入保留原字符 */
(function () {
  const f = Object.assign({}, GOOD);
  const m = JSON.parse(f['manifest.json']);
  m.label = '<script>alert(1)</script>';
  f['manifest.json'] = JSON.stringify(m, null, 2);
  const imported = bundle.importBundle(reseal(f));
  eq(imported.label, '<script>alert(1)</script>', 'N-9 注入串仅作为数据保留（渲染层 textContent，不执行）');
})();

/* N-10 JSON 损坏 */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  f['manifest.json'] = f['manifest.json'].slice(0, 40);
  bundle.importBundle(f);
}, 'CN-E13', 'N-10 JSON 损坏 → CN-E13（含定位）');

/* 缺 manifest.run_hash（N-2 变体：结构合法但身份缺失） */
expectCode(() => {
  const f = Object.assign({}, GOOD);
  const m = JSON.parse(f['manifest.json']);
  m.integrity.run_hash = '';
  f['manifest.json'] = JSON.stringify(m, null, 2);
  bundle.importBundle(reseal(f));
}, 'CN-E07', '缺 run_hash → CN-E07');

/* ------------------------------------------------------------------ *
 * 4. 目录形态交叉验证：python tools/verify_bundle.py（好包 exit 0 / 坏包非零）
 * ------------------------------------------------------------------ */
(function () {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'faultlab-bundle-'));
  const outDir = path.join(tmp, 'RUN-BUNDLE1');
  fs.mkdirSync(outDir);
  Object.keys(GOOD).forEach((name) => fs.writeFileSync(path.join(outDir, name), GOOD[name], 'utf8'));
  const py = spawnSync('python', ['tools/verify_bundle.py', outDir], { encoding: 'utf8' });
  ok(py.status === 0, 'verify_bundle.py 好包 exit 0', (py.stdout || '') + (py.stderr || ''));
  ok((py.stdout || '').indexOf('run_hash') !== -1 || (py.stdout || '').indexOf('"ok": true') !== -1,
    'verify_bundle.py 输出机器可读结果');

  const badDir = path.join(tmp, 'RUN-TAMPERED');
  fs.mkdirSync(badDir);
  const bad = Object.assign({}, GOOD);
  bad['timeseries.csv'] = bad['timeseries.csv'].replace(/,25\b/, ',26');
  Object.keys(bad).forEach((name) => fs.writeFileSync(path.join(badDir, name), bad[name], 'utf8'));
  const py2 = spawnSync('python', ['tools/verify_bundle.py', badDir], { encoding: 'utf8' });
  ok(py2.status !== 0, 'verify_bundle.py 篡改包非零退出');

  /* V1200 B2-0c D-7（CHG-20261130-03）：七系统默认 Run 证据包均过第三方校验器（PV-001 / WT-001 无 SOC
     声明 ⇒ 不要求 initial_SOC_pct——旧实现 B-08 误报）；声明 SOC 的系统缺该键仍拒 */
  ['FL-001', 'FC-001', 'GT-001', 'PV-001', 'WT-001', 'MG-001', 'TL-001'].forEach((sys) => {
    const r = FL.registry.createRun({ config: core.createConfig(sys, {}), runId: 'PY-' + sys, createdAt: '2026-11-30T00:00:00Z' });
    const files = bundle.buildBundleFiles(r);
    const dir = path.join(tmp, 'PY-' + sys);
    fs.mkdirSync(dir);
    Object.keys(files).forEach((name) => fs.writeFileSync(path.join(dir, name), files[name], 'utf8'));
    const pr = spawnSync('python', ['tools/verify_bundle.py', dir], { encoding: 'utf8' });
    ok(pr.status === 0, 'D-7：verify_bundle.py ' + sys + ' 默认 Run 包 exit 0', (pr.stdout || '').slice(-400) + (pr.stderr || ''));
  });
  (() => {
    const dir = path.join(tmp, 'PY-FL-noSOC');
    fs.mkdirSync(dir);
    const f = Object.assign({}, GOOD);
    const c = JSON.parse(f['config.json']);
    delete c.initial_SOC_pct;
    f['config.json'] = JSON.stringify(c, null, 2);
    Object.keys(reseal(f)).forEach((name) => fs.writeFileSync(path.join(dir, name), f[name], 'utf8'));
    const pr = spawnSync('python', ['tools/verify_bundle.py', dir], { encoding: 'utf8' });
    ok(pr.status !== 0 && (pr.stdout || '').indexOf('initial_SOC_pct') !== -1,
      'D-7：FL-001（声明 SOC）缺 initial_SOC_pct 仍拒（B-08）', (pr.stdout || '').slice(-300));
  })();
  fs.rmSync(tmp, { recursive: true, force: true });
})();

/* ------------------------------------------------------------------ *
 * （V1200 B2-0c D-6：本段原位于汇总 / 退出判定之后——断言失败不致测试失败；已移至汇总之前）
 * G9 勘误②：fmu_sha256 additive 条件字段（FCFMU-G2b-04 / CHG-20261118-01）：
 * 仅当 Run manifest 携带 backend.fmu_sha256 时写入 manifest；不入 run_hash
 * （V312 C-2 先例同构）——既有 Run 的包输出逐字节不变（五哈希零变化证明）。
 * ------------------------------------------------------------------ */
(() => {
  const base = JSON.parse(GOOD['manifest.json']);
  eq(base.fmu_sha256, undefined, 'fmu: 既有 Run（无 backend）manifest 无 fmu_sha256 字段——逐字节不变');
  const fmuRunBase = FL.registry.createRun({
    config: core.createConfig('FL-001', {}),
    runId: 'RUN-BUNDLE-FMU',
    createdAt: '2026-10-28T00:00:00Z'
  });
  /* registry manifest 冻结（不可变纪律）——浅克隆携带 backend 块（buildBundleFiles 只读） */
  const fmuRun = Object.assign({}, fmuRunBase, {
    manifest: Object.assign({}, fmuRunBase.manifest, {
      backend: { method_id: 'fc001_fmu_l1_rk4_dt0.01',
        fmu_sha256: '5f60ca78c0a799d7fd50dd4f98fa535ed1ceda2979e618f3e1883400bc34b89d' }
    })
  });
  const fm = JSON.parse(bundle.buildBundleFiles(fmuRun)['manifest.json']);
  eq(fm.fmu_sha256, '5f60ca78c0a799d7fd50dd4f98fa535ed1ceda2979e618f3e1883400bc34b89d',
    'fmu: backend.fmu_sha256 Run → manifest.fmu_sha256 条件写入');
  eq(fm.integrity.run_hash, base.integrity.run_hash || fm.integrity.run_hash,
    'fmu: run_hash 不受 fmu_sha256 影响（不入 run_hash——V312 C-2）');
})();

/* ------------------------------------------------------------------ *
 * V1200 B2-0c（CHG-20261130-03）：证据包往返修复回归——D-1…D-6（V1200_WAVE_DESIGN §5.6）。
 *   A. 全系统往返矩阵：七系统 × 全族 × 两模式 + 轨变体 + t_clear 三例——导入通过、run_hash 不变、
 *      config 关键面（fault / initial / 轨键）逐键还原（D-1 actuator 幅值、D-2 清除事件快照、
 *      D-3 检查以记录指标重跑、D-4 跨口径求积界、D-5 initial / tracks 还原）；
 *   B. 旧包（无 tracks 实现字段）轨键推断 + importWarnings；
 *   C. 负例：D-2 快照时刻错位仍拒收（CN-E05）；D-4 指标篡改超出一采样步能量界仍拒收（CN-E08）；
 *   D. B2-0b TL v1 夹具（b2f5dc4 导出——第二批前 integral 轨）导入回归。
 * ------------------------------------------------------------------ */
(() => {
  const TRACKS = ['inertia_model', 'thermal_model', 'capacity_model', 'electrochem_model', 'governor_model'];
  function mkRun(sys, ov, id) {
    return FL.registry.createRun({ config: core.createConfig(sys, ov), runId: id, createdAt: '2026-11-30T00:00:00Z' });
  }
  function roundTrip(tag, sys, ov) {
    let run = null;
    try { run = mkRun(sys, ov, 'RT-' + tag.replace(/[^A-Za-z0-9]+/g, '_')); } catch (e) {
      ok(false, 'B2-0c 往返 ' + tag + '：createRun', e.message); return null;
    }
    let imp = null;
    try { imp = bundle.importBundle(bundle.buildBundleFiles(run), { freeze: false }); } catch (e) {
      ok(false, 'B2-0c 往返 ' + tag + '：导入通过', (e && e.code) + ' ' + (e && e.message)); return null;
    }
    eq(imp.manifest.run_hash, run.manifest.run_hash, 'B2-0c 往返 ' + tag + '：run_hash 不变');
    eq(JSON.stringify(imp.config.fault), JSON.stringify(run.config.fault), 'B2-0c 往返 ' + tag + '：fault 还原');
    Object.keys(run.config.initial).forEach((k) => {
      eq(imp.config.initial[k], run.config.initial[k], 'B2-0c 往返 ' + tag + '：initial.' + k + ' 还原（D-5）');
    });
    TRACKS.forEach((k) => {
      if (run.config[k] !== undefined) eq(imp.config[k], run.config[k], 'B2-0c 往返 ' + tag + '：' + k + ' 还原（D-5）');
    });
    eq(imp.importWarnings, undefined, 'B2-0c 往返 ' + tag + '：新包无还原警告');
    return { run, imp };
  }

  /* A. 全系统往返矩阵 */
  let nCases = 0;
  ['FL-001', 'FC-001', 'GT-001', 'PV-001', 'WT-001', 'MG-001', 'TL-001'].forEach((sys) => {
    const def = FL.systems._raw.get(sys);
    const fams = ['none'].concat(Array.from(new Set(def.faults.map((f) => f.family))));
    fams.forEach((fam) => ['closed_loop', 'monitor'].forEach((fb) => {
      /* line_trip 仅 droop 轨可用（TL001_V2 §2——V1200 B2-2） */
      const ov = { fault: { family: fam }, feedback_mode: fb };
      if (fam === 'line_trip') ov.governor_model = 'droop';
      roundTrip(sys + '/' + fam + '/' + fb, sys, ov);
      nCases++;
    }));
  });
  [
    ['GT-001/actuator/t_clear35', 'GT-001', { fault: { family: 'actuator_fault', t_clear_s: 35 } }],
    ['TL-001/actuator/t_clear35', 'TL-001', { fault: { family: 'actuator_fault', t_clear_s: 35 } }],
    ['MG-001/island/t_clear35', 'MG-001', { fault: { family: 'island_event', t_clear_s: 35 } }],
    ['GT-001/sensor/swing', 'GT-001', { fault: { family: 'sensor_drift' }, inertia_model: 'swing' }],
    ['GT-001/sensor/linear', 'GT-001', { fault: { family: 'sensor_drift' }, inertia_model: 'linear' }],
    ['GT-001/sensor/thermo_comb', 'GT-001', { fault: { family: 'sensor_drift' }, inertia_model: 'thermo_comb' }],
    ['FL-001/thermal_on', 'FL-001', { fault: { family: 'sensor_drift' }, thermal_model: 'on' }],
    ['FL-001/thermal+capacity_on', 'FL-001', { fault: { family: 'sensor_drift' }, thermal_model: 'on', capacity_model: 'on' }],
    ['FC-001/electrochem_on', 'FC-001', { fault: { family: 'sensor_drift' }, electrochem_model: 'on' }],
    ['PV-001/G0_600', 'PV-001', { fault: { family: 'sensor_drift' }, initial: { G0_W_m2: 600 } }],
    ['WT-001/v0_7', 'WT-001', { fault: { family: 'sensor_drift' }, initial: { v0_ms: 7 } }],
    ['MG-001/p_sched_-3', 'MG-001', { fault: { family: 'none' }, initial: { p_sched_kW: -3 } }],
    /* V1200 B2-2（R-B2-03）：droop 包往返——轨键不丢（tracks + 条件投影双落点） */
    ['TL-001/droop/sensor_drift', 'TL-001', { fault: { family: 'sensor_drift' }, governor_model: 'droop' }],
    ['TL-001/droop/line_fault', 'TL-001', { fault: { family: 'line_fault' }, governor_model: 'droop' }],
    ['TL-001/droop/actuator_t_clear35', 'TL-001', { fault: { family: 'actuator_fault', t_clear_s: 35 }, governor_model: 'droop' }],
    ['TL-001/integral_explicit', 'TL-001', { fault: { family: 'sensor_drift' }, governor_model: 'integral' }]
  ].forEach((c) => { roundTrip(c[0], c[1], c[2]); nCases++; });
  /* droop 包：config.json 契约投影带 governor_model（条件投影 ①）；显式 integral 包投影不带键 */
  (() => {
    const d = mkRun('TL-001', { fault: { family: 'line_trip' }, governor_model: 'droop' }, 'GOV-D');
    const cd = JSON.parse(bundle.buildBundleFiles(d)['config.json']);
    eq(cd.governor_model, 'droop', 'B2-2 droop 包：config.json 投影 governor_model = droop');
    eq(cd.tracks && cd.tracks.governor_model, 'droop', 'B2-2 droop 包：config.json tracks.governor_model = droop');
    const i = mkRun('TL-001', { fault: { family: 'line_fault' }, governor_model: 'integral' }, 'GOV-I');
    const ci = JSON.parse(bundle.buildBundleFiles(i)['config.json']);
    eq(ci.governor_model, undefined, 'B2-2 显式 integral 包：投影不带 governor_model（与缺省同 config_hash）');
    /* 剥离 tracks 后 droop 包仍由投影字段还原轨键 */
    const f = bundle.buildBundleFiles(d);
    const c = JSON.parse(f['config.json']);
    delete c.tracks;
    f['config.json'] = JSON.stringify(c, null, 2);
    let imp = null;
    try { imp = bundle.importBundle(reseal(f), { freeze: false }); } catch (e) { ok(false, 'B2-2 droop 包无 tracks 导入', e.message); }
    if (imp) eq(imp.config.governor_model, 'droop', 'B2-2 droop 包无 tracks：由投影字段还原 governor_model = droop');
  })();
  ok(nCases >= 60, 'B2-0c 往返矩阵规模 ≥ 60（实际 ' + nCases + '）');

  /* B. 旧包（无 tracks）轨键推断：剥离 config.json tracks 后重封 */
  function stripTracks(files) {
    const f = Object.assign({}, files);
    const c = JSON.parse(f['config.json']);
    delete c.tracks;
    f['config.json'] = JSON.stringify(c, null, 2);
    return reseal(f);
  }
  [
    ['FL thermal on', 'FL-001', { thermal_model: 'on' }, { thermal_model: 'on', capacity_model: 'off' }],
    ['FL thermal+capacity on', 'FL-001', { thermal_model: 'on', capacity_model: 'on' }, { thermal_model: 'on', capacity_model: 'on' }],
    ['FL 默认', 'FL-001', {}, { thermal_model: 'off', capacity_model: 'off' }],
    ['FC electrochem on', 'FC-001', { electrochem_model: 'on' }, { electrochem_model: 'on' }]
  ].forEach(([tag, sys, ov, expect]) => {
    const run = mkRun(sys, Object.assign({ fault: { family: 'sensor_drift' } }, ov), 'OLD-' + tag.replace(/[^A-Za-z0-9]+/g, '_'));
    let imp = null;
    try { imp = bundle.importBundle(stripTracks(bundle.buildBundleFiles(run)), { freeze: false }); } catch (e) {
      ok(false, 'B2-0c 旧包推断 ' + tag + '：导入通过', (e && e.code) + ' ' + (e && e.message)); return;
    }
    Object.keys(expect).forEach((k) => eq(imp.config[k], expect[k], 'B2-0c 旧包推断 ' + tag + '：' + k + ' = ' + expect[k]));
    ok(Array.isArray(imp.importWarnings) && imp.importWarnings.some((w) => w.indexOf('旧版证据包未携带模型轨键') !== -1),
      'B2-0c 旧包推断 ' + tag + '：importWarnings 登记推断', JSON.stringify(imp.importWarnings));
  });

  /* C. 负例 */
  (() => {
    const run = mkRun('TL-001', {}, 'NEG-D2');
    const f = bundle.buildBundleFiles(run);
    const ev = JSON.parse(f['events.json']);
    const clear = ev.events.find((e) => e.event_type === 'line_clear');
    ok(!!clear && Array.isArray(clear.snapshots), 'D-2 负例：TL 默认 Run 含 line_clear 事件快照');
    if (clear && Array.isArray(clear.snapshots)) {
      clear.snapshots.forEach((sn) => { sn.t_s = 20; });
      f['events.json'] = JSON.stringify(ev, null, 2);
      expectCode(() => bundle.importBundle(resealDeep(f)), 'CN-E05', 'D-2 负例：清除事件快照 t_s 错位到故障起点 → CN-E05');
    }
  })();
  (() => {
    const run = mkRun('GT-001', { fault: { family: 'load_step' } }, 'NEG-D4');
    const f = bundle.buildBundleFiles(run);
    const mw = JSON.parse(f['metrics.json']);
    const m = mw.metrics.find((x) => x.metric_id === 'E_load_kWh');
    m.value += 0.01; /* ≫ 一采样步能量界（0.1·40/3600 ≈ 1.1e-3） */
    f['metrics.json'] = JSON.stringify(mw, null, 2);
    expectCode(() => bundle.importBundle(resealDeep(f)), 'CN-E08', 'D-4 负例：E_load_kWh 篡改 +0.01 kWh（超一采样步能量界）→ CN-E08');
  })();

  /* D. B2-0b TL v1 夹具（b2f5dc4 导出） */
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'tl-v1-bundles-b2f5dc4.json'), 'utf8'));
  eq(fx.generated_at_commit, 'b2f5dc43141dcea18fe6ce754b3c7862ecf2f5a8', 'TL v1 夹具：生成提交 = b2f5dc4（第二批前）');
  /* 期望 run_hash 与 I-11 tl 基线（evidence/g8/i11-bitidentity/tl-baseline-v1200pre-b2f5dc4.json）同值 */
  const EXPECT = {
    joint_sensor_drift: '13e1ccd922441fb4346d1e0f69094112352e76b8dd75f039802452251a0e6c79',
    joint_line_fault: 'b16b4fc73fd4c94a233beb186ce07c101cd31ef2410cc87998a37b7bea2ce22f'
  };
  Object.keys(EXPECT).forEach((key) => {
    const b = fx.bundles[key];
    ok(!!b, 'TL v1 夹具：含 ' + key);
    if (!b) return;
    eq(b.run_hash, EXPECT[key], 'TL v1 夹具 ' + key + '：记录 run_hash = I-11 tl 基线');
    let impTl = null;
    try { impTl = bundle.importBundle(Object.assign({}, b.files)); } catch (e) {
      ok(false, 'TL v1 夹具 ' + key + '：导入通过', (e && e.code) + ' ' + (e && e.message));
    }
    if (!impTl) return;
    eq(impTl.systemId, 'TL-001', 'TL v1 夹具 ' + key + '：systemId = TL-001');
    eq(impTl.manifest.run_hash, EXPECT[key], 'TL v1 夹具 ' + key + '：导入重算 run_hash 不变');
    eq(impTl.config.governor_model, undefined, 'TL v1 夹具 ' + key + '：导入配置不带 governor_model（缺省 = integral 轨）');
  });
})();

/* ------------------------------------------------------------------ */
console.log('\n================================================');
console.log('PASS ' + pass + ' / FAIL ' + fail + (fail ? '  ✗' : '  ✓'));
if (fail) {
  console.log('---- 失败明细（前 30）----');
  failures.slice(0, 30).forEach((f, i) => console.log('  [' + i + '] ' + f.name + '\n      ' + f.detail));
  console.log('================================================');
  process.exit(1);
}

console.log('EvidenceBundle v1 导出/导入/负例测试全部通过。');
void fl;
