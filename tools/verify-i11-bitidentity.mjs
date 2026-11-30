/* owner: core-engine | module: tools/verify-i11-bitidentity | contract: RFC_MODEL_INTERFACE_I11_APPROVED.md 移植附录（CHG-20261030-07） */
/* I-11 移植逐位一致性验证：对固定配置矩阵经 FL.registry.createRun 全管线输出
   run_hash 与 series/metrics 哈希快照（run_hash 由 registry 层计算，G0-DEC-07 契约面）。

   用法：
     node tools/verify-i11-bitidentity.mjs [输出文件] [--suite legacy|gt|tl]   # 快照模式（默认，向后兼容）
     node tools/verify-i11-bitidentity.mjs --baseline <基线快照.json> [--out <比对结果.json>] [--suite legacy|gt|tl]
                                                                     # 比对模式：逐位比对 3 字段

   快照模式：生成当前套件配置快照（附代码版本元数据 code.commit_sha/branch/worktree_dirty、node、
             engine_version、generated_at）；给定输出文件则写入，否则打印到 stdout。
   比对模式：生成当前快照并与基线快照逐配置比对 run_hash / signals_sha256 / metrics_sha256
             （legacy = 12 配置 × 3 字段 = 36；gt = 46 配置 × 3 字段 = 138；tl = 9 × 3 = 27）；打印匹配数 + 差异明细；
             --out 给定则写入比对 JSON。退出码 0 = 全等；1 = 存在差异 / 快照读取失败 / 参数错误。
   套件（V190 CHG-20261115-09 增补，S3 track wiring 四轨接线验收面）：legacy = 既有 12 配置
             （默认——既有基线兼容）；gt = legacy + GT-001 4 family × closed_loop/monitor ×
             4 inertia_model + actuator t_clear 两例（+34 = 46 配置）；tl（V1200 B2-0，CHG-20261130-02）=
             TL-001 积分轨独立套件 9 配置（见 TL_MATRIX 注释）。
   移植验收（RFC §4 兼容性契约，适配本基线）：移植前后快照逐字段一致 —— run_hash 逐位不变。 */
'use strict';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { bootstrap } = require(path.join(ROOT, 'tests', 'core-load.js'));

const FL = bootstrap();
const core = FL.core;

/* 比对字段：G0-DEC-07 内容寻址面（run_hash 由 registry 计算；signals/metrics 哈希覆盖数据面）。 */
const FIELDS = ['run_hash', 'signals_sha256', 'metrics_sha256'];

/* 配置矩阵：plant 接管家族（none / sensor_drift）+ 暂缓家族（actuator / load_step）+ 对照（GT-001）。
   暂缓家族与对照走未改动路径，快照恒等是平凡要求；plant 家族是本验证的主体。 */
const MATRIX = [
  { tag: 'FL-001/none/closed_loop', system: 'FL-001', override: { fault: { family: 'none' } } },
  { tag: 'FL-001/none/monitor', system: 'FL-001', override: { fault: { family: 'none' }, feedback_mode: 'monitor' } },
  { tag: 'FL-001/sensor_drift/closed_loop', system: 'FL-001', override: { fault: { family: 'sensor_drift' } } },
  { tag: 'FL-001/sensor_drift/monitor', system: 'FL-001', override: { fault: { family: 'sensor_drift' }, feedback_mode: 'monitor' } },
  { tag: 'FL-001/actuator_fault/closed_loop', system: 'FL-001', override: { fault: { family: 'actuator_fault' } } },
  { tag: 'FC-001/none/closed_loop', system: 'FC-001', override: { fault: { family: 'none' } } },
  { tag: 'FC-001/none/monitor', system: 'FC-001', override: { fault: { family: 'none' }, feedback_mode: 'monitor' } },
  { tag: 'FC-001/sensor_drift/closed_loop', system: 'FC-001', override: { fault: { family: 'sensor_drift' } } },
  { tag: 'FC-001/sensor_drift/monitor', system: 'FC-001', override: { fault: { family: 'sensor_drift' }, feedback_mode: 'monitor' } },
  { tag: 'FC-001/load_step/closed_loop', system: 'FC-001', override: { fault: { family: 'load_step' } } },
  { tag: 'FC-001/actuator_fault/closed_loop', system: 'FC-001', override: { fault: { family: 'actuator_fault' } } },
  { tag: 'GT-001/sensor_drift/closed_loop', system: 'GT-001', override: { fault: { family: 'sensor_drift' } } }
];

/* GT 扩展矩阵（S3 track wiring 四轨接线验收面，V190_WAVE_DESIGN DEC-1，CHG-20261115-09）：
   GT-001 4 family × closed_loop/monitor × 4 inertia_model（swing/linear/thermo/thermo_comb）
   + actuator t_clear 释放支两例（cappedAt 释放分支——swing/thermo 各一）。
   legacy 套件（默认）行为不变（12 配置——既有基线兼容）；gt 套件 = legacy + GT 扩展。
   适配器消费面（bAt/demandAt/fGovAt/govStep/cappedAt）改前/改后快照逐字段全等 = 位级验收。 */
const GT_MATRIX = (() => {
  const items = [];
  for (const family of ['none', 'sensor_drift', 'load_step', 'actuator_fault']) {
    for (const feedback of ['closed_loop', 'monitor']) {
      for (const inertia of ['swing', 'linear', 'thermo', 'thermo_comb']) {
        const override = { inertia_model: inertia };
        if (family !== 'none') override.fault = { family };
        if (feedback === 'monitor') override.feedback_mode = 'monitor';
        items.push({ tag: 'GT-001/' + family + '/' + feedback + '/' + inertia, system: 'GT-001', override });
      }
    }
  }
  items.push({ tag: 'GT-001/actuator_fault/closed_loop/tclear35/swing', system: 'GT-001',
    override: { fault: { family: 'actuator_fault', t_clear_s: 35 }, inertia_model: 'swing' } });
  items.push({ tag: 'GT-001/actuator_fault/closed_loop/tclear35/thermo', system: 'GT-001',
    override: { fault: { family: 'actuator_fault', t_clear_s: 35 }, inertia_model: 'thermo' } });
  return items;
})();

/* TL 套件（V1200 第二批 B2-0，TL001_V2_G2B_SPEC_APPROVED v1.0 §5 哈希行 / R-B2-07，CHG-20261130-02）：
   TL-001 积分调速器轨（缺省轨）的 additive 守卫面——gt_tl_joint_v1 golden 中**引擎可复现的 7 局**
   （joint_gt_standalone 仅 oracle 侧，引擎无线路开断配置面）+ 系统默认配置 + 显式 integral 孪生配置
   （= 默认配置加 governor_model:'integral'——R-B2-01 ④ 探针：缺省 ≡ 显式 integral 逐位相等）。
   基线在第二批首个产品代码提交之前的提交（b2f5dc4）生成；第二批前后逐位全等 = 既有 TL 输入零哈希变化。
   独立套件（不含 legacy——legacy / gt 套件另行比对）。 */
const TL_MATRIX = (() => {
  const joint = [
    ['joint_healthy', { initial: { load_kW: 30 }, fault: { family: 'none' } }],
    ['joint_load_step', { initial: { load_kW: 30 }, fault: { family: 'load_step', params: { magnitude: 10 }, t_start_s: 20 } }],
    ['joint_sensor_drift', { initial: { load_kW: 30 }, fault: { family: 'sensor_drift', params: { magnitude: 0.3 }, t_start_s: 20 } }],
    ['joint_actuator_fault', { initial: { load_kW: 30 }, fault: { family: 'actuator_fault', params: { magnitude: 50 }, t_start_s: 20 } }],
    ['joint_actuator_clear', { initial: { load_kW: 30 }, fault: { family: 'actuator_fault', params: { magnitude: 50 }, t_start_s: 20, t_clear_s: 35 } }],
    ['joint_monitor_only', { initial: { load_kW: 30 }, fault: { family: 'sensor_drift', params: { magnitude: 0.3 }, t_start_s: 20 }, feedback_mode: 'monitor' }],
    ['joint_line_fault', { initial: { load_kW: 20 }, fault: { family: 'line_fault', params: { magnitude: 0.5 }, t_start_s: 20 } }]
  ];
  const items = joint.map(([key, override]) => ({ tag: 'TL-001/' + key, system: 'TL-001', override }));
  items.push({ tag: 'TL-001/default', system: 'TL-001', override: {} });
  items.push({ tag: 'TL-001/default/explicit_integral', system: 'TL-001', override: { governor_model: 'integral' } });
  return items;
})();

const SUITES = { legacy: MATRIX, gt: MATRIX.concat(GT_MATRIX), tl: TL_MATRIX };
const SUITE_PURPOSE = {
  legacy: '',
  gt: '——GT 四轨接线扩展套件（V190 CHG-20261115-09）',
  tl: '——TL 积分轨 additive 守卫套件（V1200 B2-0，CHG-20261130-02）'
};

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/* --------------------------------------- 子进程输出捕获（无管道环境兼容）
   受限沙箱可能禁止 child_process 的管道 stdio（pipe 在 Windows 会 EPERM），导致无法用
   spawnSync(..., { encoding: 'utf8' }) 读取 git 输出。这里把子进程 stdout/stderr 重定向到
   继承的临时文件描述符，再读回文本 —— 语义等价、零第三方依赖，普通环境同样适用。 */
function capture(cmd, argsArr, cwd) {
  const file = path.join(os.tmpdir(), 'fl-i11-capture-' + process.pid + '-' + Date.now()
    + '-' + Math.random().toString(36).slice(2) + '.log');
  let fd = null;
  try {
    fd = fs.openSync(file, 'w');
    const res = spawnSync(cmd, argsArr, { cwd, stdio: ['ignore', fd, fd], windowsHide: true });
    const out = fs.readFileSync(file, 'utf8');
    return { status: res.status, stdout: out, error: res.error || null };
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch (e) { /* 忽略 */ }
    }
    try { fs.unlinkSync(file); } catch (e) { /* 忽略 */ }
  }
}

function git(argsArr) {
  const res = capture('git', argsArr, ROOT);
  if (res.error || res.status !== 0) return null;
  return (res.stdout || '').trim();
}

/* 代码版本元数据（证据可追溯）：commit_sha / branch / worktree_dirty（仅跟踪文件）。 */
function codeInfo() {
  const status = git(['status', '--porcelain', '--untracked-files=no']);
  return {
    commit_sha: git(['rev-parse', 'HEAD']),
    branch: git(['rev-parse', '--abbrev-ref', 'HEAD']),
    worktree_dirty: status === null ? null : status.length > 0
  };
}

function baseReport(purpose) {
  return {
    purpose,
    code: codeInfo(),
    node: process.version,
    engine_version: core.ENGINE_VERSION,
    generated_at: new Date().toISOString()
  };
}

/* 生成当前快照（runs 键顺序与所选套件矩阵一致，便于人工核对）。 */
function buildSnapshot(suiteName) {
  const suite = SUITES[suiteName] || MATRIX;
  const report = baseReport('I-11 plant 接口移植逐位一致性快照（CHG-20261030-07）'
    + (SUITE_PURPOSE[suiteName] || ''));
  const runs = {};
  for (const item of suite) {
    const cfg = core.createConfig(item.system, item.override);
    const run = FL.registry.createRun({
      config: cfg,
      runId: 'I11BIT-' + item.tag.replace(/[^A-Za-z0-9]+/g, '_'),
      createdAt: '2026-10-30T00:00:00.000Z'
    });
    runs[item.tag] = {
      run_hash: run.run_hash,
      signals_sha256: sha256(JSON.stringify(run.timeseries.signals)),
      metrics_sha256: sha256(JSON.stringify(run.metrics))
    };
  }
  report.runs = runs;
  return report;
}

/* --------------------------------------------------------------- 命令行 */
const USAGE = [
  '用法：',
  '  node tools/verify-i11-bitidentity.mjs [输出文件] [--suite legacy|gt|tl]        # 快照（默认 legacy）',
  '  node tools/verify-i11-bitidentity.mjs --baseline <基线快照.json> [--out <比对结果.json>] [--suite legacy|gt|tl]',
  '',
  '  套件：legacy = 既有 12 配置（默认——既有基线兼容）；gt = legacy + GT-001 四轨接线扩展 34 配置',
  '  （4 family × closed_loop/monitor × 4 inertia_model + actuator t_clear 两例 = 46 配置 × 3 字段）；',
  '  tl = TL-001 积分轨独立套件 9 配置（gt_tl_joint_v1 引擎 7 局 + 默认 + 显式 integral 孪生 = 27 字段）。'
].join('\n');

function parseArgs(argv) {
  const opts = { baseline: null, out: null, suite: 'legacy' };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--baseline' || arg === '--out' || arg === '--suite') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        return { error: '参数 ' + arg + ' 缺少取值' };
      }
      opts[arg.slice(2)] = value;
      i += 1;
    } else if (arg.startsWith('-')) {
      return { error: '未知参数 ' + arg };
    } else {
      positional.push(arg);
    }
  }
  if (!SUITES[opts.suite]) return { error: '未知套件 ' + opts.suite + '（可选：' + Object.keys(SUITES).join('|') + '）' };
  if (positional.length > 1) return { error: '多余参数：' + positional.slice(1).join(' ') };
  return { opts, out: opts.out || positional[0] || null };
}

function fail(message) {
  console.error('[FAIL] ' + message);
  return 1;
}

/* 快照模式（默认，向后兼容：node tools/... [输出文件]）。 */
function runSnapshot(outPath, suiteName) {
  const report = buildSnapshot(suiteName);
  const text = JSON.stringify(report, null, 2) + '\n';
  if (outPath) {
    try {
      fs.writeFileSync(outPath, text);
    } catch (e) {
      return fail('快照写入失败 ' + outPath + '：' + e.message);
    }
    console.log('快照已写入 ' + outPath);
  } else {
    process.stdout.write(text);
  }
  console.log('共 ' + Object.keys(report.runs).length + ' 个配置快照完成（engine_version='
    + core.ENGINE_VERSION + '）');
  console.log('代码版本 ' + (report.code.commit_sha || '未知') + ' @ ' + (report.code.branch || '未知')
    + '（worktree_dirty=' + String(report.code.worktree_dirty) + '）');
  return 0;
}

function readBaseline(baselinePath) {
  let text;
  try {
    text = fs.readFileSync(baselinePath, 'utf8');
  } catch (e) {
    throw new Error('无法读取基线快照 ' + baselinePath + '：' + e.message);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error('基线快照 JSON 解析失败 ' + baselinePath + '：' + e.message);
  }
  if (!data || typeof data !== 'object' || !data.runs || typeof data.runs !== 'object') {
    throw new Error('基线快照缺少 runs 对象：' + baselinePath);
  }
  return data;
}

function shortSha(meta) {
  return meta && meta.code && meta.code.commit_sha ? meta.code.commit_sha.slice(0, 7) : '未知';
}

/* 比对模式：套件配置 × 3 字段逐位比对（legacy = 12×3 = 36；gt = 46×3 = 138）；
   任一项不等或结构漂移即失败。 */
function runComparison(baselinePath, outPath, suiteName) {
  const suite = SUITES[suiteName] || MATRIX;
  const baseline = readBaseline(baselinePath);
  const current = buildSnapshot(suiteName);
  const diffs = [];
  const missing = [];
  const extra = [];
  const matchedConfigs = [];
  let fieldsMatched = 0;

  for (const item of suite) {
    const hasBase = Object.prototype.hasOwnProperty.call(baseline.runs, item.tag);
    const base = hasBase ? baseline.runs[item.tag] : null;
    if (!hasBase) missing.push(item.tag);
    let configOk = Boolean(hasBase);
    for (const field of FIELDS) {
      const baseValue = hasBase && base[field] !== undefined ? base[field] : null;
      const currentValue = current.runs[item.tag][field];
      if (hasBase && baseValue === currentValue) {
        fieldsMatched += 1;
      } else {
        configOk = false;
        diffs.push({ config: item.tag, field, baseline: baseValue, current: currentValue });
      }
    }
    if (configOk) matchedConfigs.push(item.tag);
  }
  for (const tag of Object.keys(baseline.runs)) {
    if (!suite.some((item) => item.tag === tag)) extra.push(tag);
  }

  const fieldsCompared = suite.length * FIELDS.length;
  const match = fieldsMatched === fieldsCompared && missing.length === 0 && extra.length === 0;
  const report = {
    purpose: 'I-11 plant 接口移植逐位一致性比对（CHG-20261030-07）'
      + (SUITE_PURPOSE[suiteName] || ''),
    generated_at: current.generated_at,
    baseline_path: baselinePath,
    baseline: {
      code: baseline.code || null,
      engine_version: baseline.engine_version || null,
      node: baseline.node || null
    },
    current: {
      code: current.code,
      engine_version: current.engine_version,
      node: current.node
    },
    fields: FIELDS,
    configs_total: suite.length,
    configs_matched: matchedConfigs.length,
    fields_compared: fieldsCompared,
    fields_matched: fieldsMatched,
    missing_in_baseline: missing,
    extra_in_baseline: extra,
    match,
    diffs
  };

  if (outPath) {
    try {
      fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
    } catch (e) {
      return fail('比对结果写入失败 ' + outPath + '：' + e.message);
    }
  } else {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  }

  const log = match ? console.log : console.error;
  log((match ? '[OK] ' : '[FAIL] ') + '逐位一致性比对：' + matchedConfigs.length + '/' + suite.length
    + ' 配置 · ' + fieldsMatched + '/' + fieldsCompared + ' 字段匹配（基线 ' + shortSha(baseline)
    + ' → 当前 ' + shortSha(current) + '）');
  if (outPath) log('比对结果已写入 ' + outPath);
  if (missing.length) log('基线缺少配置：' + missing.join('、'));
  if (extra.length) log('基线多余配置：' + extra.join('、'));
  if (diffs.length) {
    log('差异明细（' + diffs.length + '）：');
    for (const diff of diffs) {
      log(' - ' + diff.config + ' · ' + diff.field + '：基线=' + String(diff.baseline)
        + ' 当前=' + String(diff.current));
    }
  }
  return match ? 0 : 1;
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) {
    console.error('[FAIL] ' + parsed.error);
    console.error(USAGE);
    return 1;
  }
  const { opts, out } = parsed;
  if (opts.baseline) return runComparison(opts.baseline, out, opts.suite);
  return runSnapshot(out, opts.suite);
}

try {
  process.exitCode = main();
} catch (e) {
  console.error('[FAIL] ' + (e && e.message ? e.message : String(e)));
  process.exitCode = 1;
}
