/**
 * Strict, zero-inflation V6 acceptance matrix generator (models x 8 cells)
 * aligned with docs/v6/ACCEPTANCE_AND_HANDOFF.md §7 and R5 §G.
 *
 * Rules enforced:
 *   - Priority: FAIL > NOT_RUN > PASS (N/A only for pre-registered non-applicable dims).
 *   - 物理: PASS ONLY when Vitest JSON proves model's engine.test.ts passed (>=1 assertion, 0 skipped/failed) + spec + finite obs.
 *   - 教学: PASS ONLY with real identity + structured independent quantitative assertions (NO dynamicStepUpdated/staticFormulaLen shortcuts!).
 *   - 二维: Checks ALL 2 themes x 3 viewports (6 unique rows); existing FAIL is NEVER swallowed by missing rows; duplicates flagged.
 *   - 三维适用性: N/A strictly for pure 2D models; NOT_RUN for 3D models until WebGL picking/flattening/device checks run.
 *   - 交互: Exact Set match of executed preset IDs against real audit preset list; rejects bare booleans, duplicates, shrunken denominators.
 *   - 公式与数据: Rejects clipping-only inference; requires formula clipping check PASS + formula coverage + no control overlap.
 *   - 课堂展示: NOT_RUN until full presentation/projection/60fps hardware time-series checks run.
 *   - 离线交付: Strict current-batch HTML SHA-256 before===after===current + zero-HTTP + real behavior check; failures isolated per model.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

export const THREE_D_MODELS = new Set([
  'em-3d-magnetic-fields',
  'em-induction-double-rod',
  'stse-em-devices-suite',
  'stse-tokamak-magnetic-mirror',
  'astro-orbital-mechanics',
  'builder-composite-em-field',
]);

const ALIAS_DIR = {
  'builder-composite-em-field': 'em-bounded-magnetic-field',
  'builder-circuit-mna': 'circuit-dc-capacitor-mna',
  'builder-optics-ray': 'optics-ray-studio',
  'builder-mechanics-lab': 'mech-free-sandbox',
};

const REQUIRED_VIEWPORTS = ['1280x720', '1440x900', '1920x1080'];
const REQUIRED_THEMES = ['chalkboard', 'projector'];
const DIMS = ['物理', '教学', '二维', '三维适用性', '交互', '公式与数据', '课堂展示', '离线交付'];

export function sha256Of(p) {
  if (!fs.existsSync(p)) return null;
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

export function evaluateViewportEvidence(rows, opts = { checkScreenshotExists: false }) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const expected = REQUIRED_VIEWPORTS.flatMap((viewport) => REQUIRED_THEMES.map((theme) => `${viewport}/${theme}`));
  const keyCounts = new Map();
  const failing = [];
  const missingShots = [];
  const layoutConflicts = [];

  for (const row of safeRows) {
    const key = `${row.viewport}/${row.theme}`;
    keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
    const isKnownKey = REQUIRED_VIEWPORTS.includes(row.viewport) && REQUIRED_THEMES.includes(row.theme);
    if (isKnownKey) {
      if (row.meetsShellSizes !== true || row.meetsAreaThreshold !== true || row.stageKind === 'missing') {
        failing.push(row);
      }
      if (row.formulaClipped === true || row.presetCloseOverlap === true) {
        layoutConflicts.push({ key, formulaClipped: Boolean(row.formulaClipped), presetCloseOverlap: Boolean(row.presetCloseOverlap) });
      }
      if (row.noBannerTextOverlap === false || (Array.isArray(row.bannerTextOverlaps) && row.bannerTextOverlaps.length > 0)) {
        layoutConflicts.push({
          key,
          bannerTextOverlaps: (row.bannerTextOverlaps ?? []).map((x) => x.text ?? String(x)),
        });
      }
      if (opts.checkScreenshotExists && row.screenshotPath) {
        const fullShot = path.isAbsolute(row.screenshotPath) ? row.screenshotPath : path.join(repoRoot, row.screenshotPath);
        if (!fs.existsSync(fullShot)) missingShots.push(row.screenshotPath);
      }
    }
  }

  const missing = expected.filter((key) => !keyCounts.has(key));
  const duplicates = [...keyCounts.entries()].filter(([, count]) => count > 1).map(([key, count]) => `${key}x${count}`);

  const hasFail = failing.length > 0 || layoutConflicts.length > 0;
  const bound = missing.length === 0 && duplicates.length === 0 && missingShots.length === 0;
  const status = hasFail ? 'FAIL' : !bound ? 'NOT_RUN' : 'PASS';

  return {
    status,
    bound,
    hasFail,
    ok: status === 'PASS',
    missing,
    duplicates,
    failing,
    layoutConflicts,
    missingShots,
    rows: safeRows,
  };
}

export function hasFullPresetCoverage(record, expectedPresetIds) {
  if (!Array.isArray(expectedPresetIds) || expectedPresetIds.length === 0) return false;
  if (!record || typeof record !== 'object') return false;
  // Reject bare boolean shortcuts or shrunken denominators!
  const coveredRaw = Array.isArray(record.coveredPresetIds)
    ? record.coveredPresetIds
    : Array.isArray(record.testedPresetIds)
      ? record.testedPresetIds
      : null;
  if (!coveredRaw || coveredRaw.length === 0) return false;
  const coveredSet = new Set(coveredRaw);
  // Reject duplicates masquerading as full coverage
  if (coveredSet.size !== coveredRaw.length) return false;
  const expectedSet = new Set(expectedPresetIds);
  if (expectedSet.size !== expectedPresetIds.length) return false;
  for (const id of expectedSet) {
    if (!coveredSet.has(id)) return false;
  }
  return coveredSet.size === expectedSet.size;
}

export function verifyQuantAssertions(assertions) {
  if (!Array.isArray(assertions) || assertions.length === 0) {
    return { valid: false, passed: false, reason: 'EMPTY_ASSERTIONS' };
  }
  for (const a of assertions) {
    if (!a || typeof a !== 'object') return { valid: false, passed: false, reason: 'INVALID_ASSERTION' };
    if (typeof a.expected !== 'number' || typeof a.actual !== 'number' || typeof a.absTol !== 'number') {
      return { valid: false, passed: false, reason: `NON_NUMERIC:${a.key ?? 'unknown'}` };
    }
    if (!Number.isFinite(a.expected) || !Number.isFinite(a.actual) || !Number.isFinite(a.absTol) || a.absTol < 0) {
      return { valid: false, passed: false, reason: `NON_FINITE:${a.key ?? 'unknown'}` };
    }
    if (typeof a.unit !== 'string' || !a.unit.trim()) {
      return { valid: false, passed: false, reason: `MISSING_UNIT:${a.key ?? 'unknown'}` };
    }
    const op = typeof a.op === 'string' ? a.op : 'approx';
    if (op === '>') {
      if (!(a.actual > a.expected)) {
        return { valid: true, passed: false, reason: `OUT_OF_BOUND:${a.key}:actual=${a.actual}!>${a.expected}` };
      }
    } else if (op === '>=') {
      if (!(a.actual >= a.expected - a.absTol)) {
        return { valid: true, passed: false, reason: `OUT_OF_BOUND:${a.key}:actual=${a.actual}!>=${a.expected}(tol=${a.absTol})` };
      }
    } else if (op === '<') {
      if (!(a.actual < a.expected)) {
        return { valid: true, passed: false, reason: `OUT_OF_BOUND:${a.key}:actual=${a.actual}!<${a.expected}` };
      }
    } else if (op === '<=') {
      if (!(a.actual <= a.expected + a.absTol)) {
        return { valid: true, passed: false, reason: `OUT_OF_BOUND:${a.key}:actual=${a.actual}!<=${a.expected}(tol=${a.absTol})` };
      }
    } else {
      const diff = Math.abs(a.actual - a.expected);
      if (diff > a.absTol) {
        return { valid: true, passed: false, reason: `OUT_OF_TOL:${a.key}:diff=${diff}>${a.absTol}` };
      }
    }
  }
  return { valid: true, passed: true, reason: 'ALL_OK' };
}

export function evaluateQuantitativeTeaching(experiment) {
  if (!experiment || typeof experiment !== 'object') return { status: 'NOT_RUN', reason: 'MISSING_EXPERIMENT' };
  if (experiment.okIdentity === false) return { status: 'FAIL', reason: 'IDENTITY_MISMATCH' };
  if (experiment.quantStatus === 'FAIL') return { status: 'FAIL', reason: 'REPORTED_QUANT_FAIL' };
  // Never accept dynamicStepUpdated=true or staticFormulaLen=... shortcuts!
  const detail = String(experiment.quantDetail ?? '');
  if (/^dynamicStepUpdated=/.test(detail) || /^staticFormulaLen=/.test(detail)) {
    if (!Array.isArray(experiment.quantAssertions) || experiment.quantAssertions.length === 0) {
      return { status: 'NOT_RUN', reason: 'SMOKE_ONLY_NOT_QUANT' };
    }
  }
  if (Array.isArray(experiment.quantAssertions) && experiment.quantAssertions.length > 0) {
    const check = verifyQuantAssertions(experiment.quantAssertions);
    if (!check.valid) return { status: 'FAIL', reason: check.reason };
    if (!check.passed) return { status: 'FAIL', reason: check.reason };
    if (experiment.quantCoverage === 'partial') {
      return { status: 'NOT_RUN', reason: experiment.quantCoverageNote || 'PARTIAL_COVERAGE_NOT_FULL_F_TABLE' };
    }
    return { status: 'PASS', reason: 'ASSERTIONS_PASS' };
  }
  return { status: 'NOT_RUN', reason: 'NO_STRUCTURED_ASSERTIONS' };
}

export function evaluateOfflineCell(sfPath, off, offlineRunBound, currentSliceSha) {
  if (!fs.existsSync(sfPath) && !off) {
    return { status: 'NOT_RUN', reason: '本候选尚未生成并离线实测该模型单文件（禁止回退旧批次证据）' };
  }
  if (off && offlineRunBound) {
    const digestBound = Boolean(
      currentSliceSha &&
      typeof off.sha256Before === 'string' &&
      typeof off.sha256After === 'string' &&
      off.sha256Before === off.sha256After &&
      off.sha256Stable === true &&
      off.sha256After === currentSliceSha
    );
    if (!digestBound) {
      return {
        status: 'FAIL',
        reason: `本候选单文件 SHA256 冲突或缺失 (before=${off.sha256Before ?? 'missing'}, after=${off.sha256After ?? 'missing'}, current=${currentSliceSha ?? 'missing'})`,
      };
    }
    if (off.ok !== true) {
      const extraFailures = [
        ...(off.errors ?? []),
        ...(off.j06Override?.massEval?.failures ?? []),
        ...(off.j06Override?.flowEval?.failures ?? []),
        ...(off.j06Override?.switchContinuityEval?.failures ?? []),
        ...(off.j06Override?.rampCapEval?.failures ?? []),
        ...(off.j06Override?.decel2NEval?.failures ?? []),
      ];
      return { status: 'FAIL', reason: `本候选单文件离线校验失败 (${extraFailures.join('; ') || 'ok=false'})` };
    }
    return { status: 'PASS', reason: `本候选单文件 (${off.bytes} B) 已通过 file:// 禁外网真实播放校验` };
  }
  if (!off && fs.existsSync(sfPath)) {
    return { status: 'NOT_RUN', reason: '本候选单文件存在，但离线报告未包含该切片（禁止回退旧批次证据）' };
  }
  return { status: 'NOT_RUN', reason: '离线报告未绑定当前候选，保留为 NOT_RUN' };
}

export function evaluateThreeDCell(id, td, hwGpu) {
  if (!THREE_D_MODELS.has(id)) {
    return { status: 'N/A', evidence: '纯二维/平面模型，无 3D 渲染后端', source: null };
  }
  if (td && td.ok === false) {
    return { status: 'FAIL', evidence: `自动化 3D 功能验证失败 (${(td.failures ?? []).join(', ')})`, source: 'threeD' };
  }
  if (td && td.hardwareGpuVerified === true && td.isSoftwareRenderer === true) {
    return { status: 'FAIL', evidence: `检测到软件渲染后端 (${td.rendererBackend}) 冒充硬件 GPU`, source: 'threeD' };
  }
  const hwModel = hwGpu?.models?.[id] ?? (hwGpu?.modelId === id ? hwGpu : null);
  const hwOk = Boolean(
    hwGpu?.hardwareGpuVerified === true &&
    hwGpu?.isSoftwareRenderer === false &&
    hwModel?.status === 'PASS' &&
    td?.ok === true
  );
  if (hwOk) {
    return { status: 'PASS', evidence: `自动化 3D 功能与真机硬件 GPU 均通过 (${hwGpu.rendererBackend})`, source: 'hwGpu' };
  }
  if (td) {
    return {
      status: 'NOT_RUN',
      evidence: `自动化 3D 功能（软件渲染 ${td.rendererBackend}）PASS（懒加载/双主题/交互/2D往返/10轮无泄漏）；真机硬件 GPU 60 fps 尚未实测，保持 NOT_RUN`,
      source: 'threeD',
    };
  }
  return { status: 'NOT_RUN', evidence: '含 3D 视图能力，待 WebGL 拾取、2D 展平与真实设备实测', source: null };
}

export function evaluateFormulaDataCell(fdRec, legacyConflict, legacyFailReason) {
  if (fdRec) {
    if (fdRec.ok === true && !legacyConflict) {
      return {
        status: 'PASS',
        evidence: `公式ID(${fdRec.actualFormulaIds?.length ?? 0})与同快照数值一致、零KaTeX错误、导出SVG(${fdRec.svgPrimitiveCount ?? 0}图元)有效${fdRec.scopeApplicable ? `、示波器(${fdRec.scopeOverHeightPx}px)` : ''}`,
      };
    }
    const reasons = [...(fdRec.failures ?? [])];
    if (legacyConflict && legacyFailReason) reasons.push(legacyFailReason);
    return { status: 'FAIL', evidence: `公式与数据校验失败 (${reasons.join('; ') || 'failed'})` };
  }
  if (legacyConflict) {
    return { status: 'FAIL', evidence: legacyFailReason || '检测到公式裁切或预设/关闭按钮重叠' };
  }
  return { status: 'NOT_RUN', evidence: '待运行 verify-r20-formula-data.mjs 核验完整公式 ID 集与同快照对齐' };
}

export function evaluateInteractionCell(intRec) {
  if (!intRec) return null;
  if (intRec.ok === true) {
    return {
      status: 'PASS',
      evidence: `预设集合(${intRec.coveredPresetCount}/${intRec.expectedPresetCount})、控件编辑(${intRec.editedKey ?? 'control'})同步与复位、启停状态机(${intRec.playbackReason})${intRec.handlesDeclared ? `、手柄契约(${intRec.handleCount})` : '、3D空间拖拽'}${intRec.actionsDeclared ? '、动作按钮幂等' : ''}全通过`,
    };
  }
  return { status: 'FAIL', evidence: `交互校验失败 (${(intRec.failures ?? []).join('; ') || 'failed'})` };
}

export function evaluateTeachingR20Cell(teachRec) {
  if (!teachRec) return null;
  if (teachRec.status === 'PASS') {
    return {
      status: 'PASS',
      evidence: `教学定量验算与四栏导读通过 (${teachRec.coverageKind}, ${teachRec.textbook ?? ''}, assertions=${teachRec.quantAssertions?.length ?? 0})`,
    };
  }
  if (teachRec.status === 'FAIL') {
    return { status: 'FAIL', evidence: `教学校验失败 (${(teachRec.failures ?? []).join('; ') || 'failed'})` };
  }
  return { status: 'NOT_RUN', evidence: '尚无教研包或独立定量 F 表对照，保持 NOT_RUN' };
}

export function evaluateClassroomPresentationCell(cpRec, cpReport) {
  // ACCEPTANCE_AND_HANDOFF.md §7: automation NEVER substitutes for human/multimodal 4-flagship sign-off.
  if (!cpRec) {
    return { status: 'NOT_RUN', evidence: '未执行完整投影/演说/真实硬件 60 fps 时间序列采样与四旗舰人工终审' };
  }
  if (cpRec.ok !== true) {
    return { status: 'FAIL', evidence: `课堂展示自动化审计失败 (${(cpRec.failures ?? []).join('; ') || 'failed'})` };
  }
  const summary = cpReport ? `${cpReport.passedModels}/${cpReport.models}` : '1/1';
  return {
    status: 'NOT_RUN',
    evidence: `自动化演说/投影/工具审计 PASS (${summary}${cpRec.toolCycleRequired ? ', 含直尺/量角器/板书/导出全往返' : ''})；待人工/多模态并排签收四旗舰金图后转绿`,
  };
}

function runNegativeSelftest() {
  // A-03: smoke-only clock tick with no structured assertions must NOT PASS teaching
  const a03SmokeRejected = evaluateQuantitativeTeaching({
    code: 'J01',
    okIdentity: true,
    quantStatus: 'PASS',
    quantDetail: 'dynamicStepUpdated=true',
  }).status === 'NOT_RUN';
  const a03WrongValueRejected = evaluateQuantitativeTeaching({
    code: 'J08',
    okIdentity: true,
    quantStatus: 'PASS',
    quantAssertions: [{ key: 'currentA', unit: 'A', expected: 0.35, actual: 0.1, absTol: 0.005 }],
  }).status === 'FAIL';

  // A-04: missing projector row alongside an existing FAIL must stay FAIL + list missing
  const a04Result = evaluateViewportEvidence([
    { viewport: '1280x720', theme: 'chalkboard', stageKind: 'canvas', meetsShellSizes: true, meetsAreaThreshold: false },
  ]);
  const a04FailPreserved = a04Result.status === 'FAIL' && a04Result.missing.includes('1280x720/projector');
  const a04DupRejected = evaluateViewportEvidence([
    { viewport: '1280x720', theme: 'chalkboard', stageKind: 'canvas', meetsShellSizes: true, meetsAreaThreshold: true },
    { viewport: '1280x720', theme: 'chalkboard', stageKind: 'canvas', meetsShellSizes: true, meetsAreaThreshold: true },
  ]).duplicates.length > 0;

  // A-05: duplicate preset ID masquerading as 2 presets & bare allPresetsCovered boolean MUST be rejected
  const a05BoolRejected = !hasFullPresetCoverage({ allPresetsCovered: true }, ['p1', 'p2']);
  const a05DupRejected = !hasFullPresetCoverage({ coveredPresetIds: ['p1', 'p1'] }, ['p1', 'p2']);
  const a05ShrunkRejected = !hasFullPresetCoverage({ coveredPresetIds: ['p1'], totalPresetCount: 1, coveredPresetCount: 1 }, ['p1', 'p2']);
  const a05ExactOk = hasFullPresetCoverage({ coveredPresetIds: ['p2', 'p1'] }, ['p1', 'p2']);

  // A-06: SHA-256 mismatch rejected AND passing sibling stays PASS
  const tmpFake = path.join(repoRoot, 'scripts/v6-matrix-728.mjs'); // guaranteed existing file
  const realSha = sha256Of(tmpFake);
  const a06MismatchRejected =
    evaluateOfflineCell(tmpFake, { sha256Before: 'aaa', sha256After: 'aaa', sha256Stable: true, ok: true, bytes: 10 }, true, realSha).status === 'FAIL';
  const a06GoodUnaffected =
    evaluateOfflineCell(tmpFake, { sha256Before: realSha, sha256After: realSha, sha256Stable: true, ok: true, bytes: 10 }, true, realSha).status === 'PASS';

  // A-07: formula clipping / preset-close overlap / banner text overlap fails even when area passes
  const a07ClipRejected = evaluateViewportEvidence([
    { viewport: '1280x720', theme: 'chalkboard', stageKind: 'canvas', meetsShellSizes: true, meetsAreaThreshold: true, formulaClipped: true },
  ]).status === 'FAIL';
  const a07OverlapRejected = evaluateViewportEvidence([
    { viewport: '1280x720', theme: 'chalkboard', stageKind: 'canvas', meetsShellSizes: true, meetsAreaThreshold: true, presetCloseOverlap: true },
  ]).status === 'FAIL';
  const r5BannerOverlapRejected = evaluateViewportEvidence([
    {
      viewport: '1280x720',
      theme: 'chalkboard',
      stageKind: 'canvas',
      meetsShellSizes: true,
      meetsAreaThreshold: true,
      noBannerTextOverlap: false,
      bannerTextOverlaps: [{ text: '概率密度 |ψ|²（独立纵轴）' }],
    },
  ]).status === 'FAIL';
  const r5MissingActualRejected = evaluateQuantitativeTeaching({
    code: 'J10',
    okIdentity: true,
    quantStatus: 'PASS',
    quantAssertions: [{ key: 'imageDistCm', unit: 'cm', expected: 60, absTol: 0.5 }],
  }).status === 'FAIL';
  const r504PartialCoverageNotPass = evaluateQuantitativeTeaching({
    code: 'C09',
    okIdentity: true,
    quantStatus: 'PASS',
    quantCoverage: 'partial',
    quantCoverageNote: 'C09 仅执行 2 步守恒检查，不能代替原单 F 表对照',
    quantAssertions: [{ key: 'c09EnergyConserved', unit: '1', expected: -1.0, actual: -1.0, absTol: 0.002 }],
  }).status === 'NOT_RUN';
  const r505BoundFreezeRejected = evaluateQuantitativeTeaching({
    code: 'J06',
    okIdentity: true,
    quantStatus: 'FAIL',
    quantAssertions: [{ key: 'j06LiveEndAdvancesTime', op: '>', unit: 's', expected: 0.1, actual: 0, absTol: 0 }],
  }).status === 'FAIL';
  const r505BoundZeroStaticRejected = evaluateQuantitativeTeaching({
    code: 'J06',
    okIdentity: true,
    quantStatus: 'PASS',
    quantAssertions: [{ key: 'j06StaticDirectTimeAdvanced', op: '>', unit: 's', expected: 0.25, actual: 0, absTol: 0 }],
  }).status === 'FAIL';
  const r505OfflineDetailPreserved = evaluateOfflineCell(
    tmpFake,
    {
      sha256Before: realSha,
      sha256After: realSha,
      sha256Stable: true,
      ok: false,
      bytes: 10,
      j06Override: {
        flowEval: { failures: ['j06LiveEndUniformDisp'] },
        switchContinuityEval: { failures: ['j06ExactSwitchSnapshotMissing'] },
      },
    },
    true,
    realSha
  );

  const preflightMergeCheck = (() => {
    const fRows = [
      { id: 'optics-wave-interference', pid: 'grating-missing-order-3', viewport: '1280x720', theme: 'chalkboard', meetsAreaThreshold: false, meetsShellSizes: true },
      { id: 'builder-circuit-mna', pid: 'divider-lamp-measurement', viewport: '1280x720', theme: 'projector', meetsAreaThreshold: true, meetsShellSizes: true },
    ];
    const map = new Map();
    const collect = (rows) => {
      if (!Array.isArray(rows)) return;
      for (const r of rows) {
        const mid = r.modelId ?? r.id;
        if (!mid) continue;
        if (
          r.ok === false ||
          r.meetsAreaThreshold === false ||
          r.meetsShellSizes === false ||
          r.formulaClipped === true ||
          r.presetCloseOverlap === true ||
          r.noBannerTextOverlap === false ||
          (Array.isArray(r.bannerTextOverlaps) && r.bannerTextOverlaps.length > 0)
        ) {
          if (!map.has(mid)) map.set(mid, []);
          map.get(mid).push(`${r.pid ?? ''}:${r.viewport ?? ''}`);
        }
      }
    };
    collect(fRows);
    collect([{ id: 'em-transformer-grid', pid: 'grid-zero-power', ok: false }]);
    const presetFormulaFail = [{ formulaContentCheck: { status: 'FAIL' } }].some((pd) => pd?.formulaContentCheck?.status === 'FAIL');
    return map.has('optics-wave-interference') && map.has('em-transformer-grid') && !map.has('builder-circuit-mna') && presetFormulaFail;
  })();

  const checks = {
    a03SmokeRejected,
    a03WrongValueRejected,
    a04FailPreserved,
    a04DupRejected,
    a05BoolRejected,
    a05DupRejected,
    a05ShrunkRejected,
    a05ExactOk,
    a06MismatchRejected,
    a06GoodUnaffected,
    a07ClipRejected,
    a07OverlapRejected,
    r5BannerOverlapRejected,
    r5MissingActualRejected,
    r504PartialCoverageNotPass,
    r505BoundFreezeRejected,
    r505BoundZeroStaticRejected,
    r505OfflineDetailPreserved: r505OfflineDetailPreserved.status === 'FAIL' && r505OfflineDetailPreserved.reason.includes('j06LiveEndUniformDisp'),
    exactSwitchFailurePreserved: r505OfflineDetailPreserved.reason.includes('j06ExactSwitchSnapshotMissing'),
    r11PreflightOverridesDefaultPass: preflightMergeCheck,
    r20ThreeDSixCanonicalAligned:
      THREE_D_MODELS.size === 6 &&
      THREE_D_MODELS.has('builder-composite-em-field') &&
      !THREE_D_MODELS.has('em-charged-particle-3d') &&
      !THREE_D_MODELS.has('stse-magnetron-mirror-tokamak'),
    r20Software3DStaysNotRun:
      evaluateThreeDCell('builder-composite-em-field', { ok: true, isSoftwareRenderer: true, hardwareGpuVerified: false, rendererBackend: 'SwiftShader' }, null).status === 'NOT_RUN',
    r20SoftwareSpoofHardwareRejected:
      evaluateThreeDCell('builder-composite-em-field', { ok: true, isSoftwareRenderer: true, hardwareGpuVerified: true, rendererBackend: 'SwiftShader' }, null).status === 'FAIL',
    r20FormulaDataDriftRejected:
      evaluateFormulaDataCell(
        { ok: false, failures: ['SNAPSHOT_DRIFT:idx=0'] },
        null,
        null
      ).status === 'FAIL',
    r20InteractionFrozenRejected:
      evaluateInteractionCell({ ok: false, failures: ['PARAM_EDIT_FROZEN'] }).status === 'FAIL',
    r20TeachingUncoveredStaysNotRun:
      evaluateTeachingR20Cell({ status: 'NOT_RUN', coverageKind: 'none' }).status === 'NOT_RUN',
    r20TeachingQuantFailRejected:
      evaluateTeachingR20Cell({ status: 'FAIL', failures: ['QUANT_DEVIATION:yBall'] }).status === 'FAIL',
    r22ClassroomAutoPassStaysNotRunUntilHumanSignoff:
      evaluateClassroomPresentationCell({ ok: true, toolCycleRequired: true }, { passedModels: 93, models: 93 }).status === 'NOT_RUN',
    r22ClassroomAutoFailRejected:
      evaluateClassroomPresentationCell({ ok: false, failures: ['EXIT_PRESENTATION_STATE_LEAK'] }, { passedModels: 92, models: 93 }).status === 'FAIL',
  };
  const allOk = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ mode: 'negative-selftest', allOk, checks }, null, 2));
  process.exit(allOk ? 1 : 0);
}

function main() {
  if (process.argv.includes('--negative-selftest')) {
    runNegativeSelftest();
    return;
  }

  const batchArg = process.argv.find((arg) => arg.startsWith('--batch='));
  const batch = batchArg ? batchArg.slice('--batch='.length).trim() : '';
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
    throw new Error(`Missing or invalid --batch=<name> value: "${batch}"`);
  }
  const allowOverwrite = process.argv.includes('--allow-overwrite');
  const strict = process.argv.includes('--strict');

  const v6BatchDir = path.join(repoRoot, 'artifacts/v6', batch);
  const uiBatchDir = path.join(repoRoot, 'artifacts/ui-audit/v6', batch);
  const auditPath = path.join(v6BatchDir, 'matrix-91x8-and-449.json');
  const vitestPath = path.join(v6BatchDir, 'vitest-results.json');
  const reportPath = path.join(uiBatchDir, 'report.json');
  const allModelsPath = path.join(uiBatchDir, 'all-models-report.json');
  const preflightPath = path.join(uiBatchDir, 'preflight/report.json');
  const offlinePath = path.join(v6BatchDir, 'singlefile-offline-check.json');
  const threeDPath = path.join(v6BatchDir, 'r19-3d-models.json');
  const hwGpuPath = path.join(v6BatchDir, 'hardware-gpu-60fps.json');
  const r20FormulaPath = path.join(v6BatchDir, 'r20-formula-data.json');
  const r20IntPath = path.join(v6BatchDir, 'r20-interaction.json');
  const r20TeachPath = path.join(v6BatchDir, 'r20-teaching.json');
  const r22CpPath = path.join(v6BatchDir, 'r22-classroom-presentation.json');
  const outPath = path.join(v6BatchDir, 'matrix-93x8.json');

  if (!fs.existsSync(auditPath)) {
    throw new Error(`Missing ${path.relative(repoRoot, auditPath)} for batch ${batch}`);
  }
  if (fs.existsSync(outPath) && !allowOverwrite) {
    throw new Error(`Refusing to overwrite existing matrix ${path.relative(repoRoot, outPath)}. Use a new --batch or pass --allow-overwrite.`);
  }

  const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
  if (!Array.isArray(audit.matrix) || audit.matrix.length === 0) {
    throw new Error(`Invalid or empty audit.matrix in ${path.relative(repoRoot, auditPath)}`);
  }

  const expectedPresetsByModel = new Map();
  if (Array.isArray(audit.presets)) {
    for (const p of audit.presets) {
      if (!expectedPresetsByModel.has(p.id)) expectedPresetsByModel.set(p.id, []);
      expectedPresetsByModel.get(p.id).push(p.preset);
    }
  }

  const auditSha = sha256Of(auditPath);
  const vitest = fs.existsSync(vitestPath) ? JSON.parse(fs.readFileSync(vitestPath, 'utf8')) : null;
  const vitestSha = sha256Of(vitestPath);
  const report = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null;
  const reportSha = sha256Of(reportPath);
  const allModels = fs.existsSync(allModelsPath) ? JSON.parse(fs.readFileSync(allModelsPath, 'utf8')) : null;
  const allModelsSha = sha256Of(allModelsPath);
  const preflight = fs.existsSync(preflightPath) ? JSON.parse(fs.readFileSync(preflightPath, 'utf8')) : null;
  const preflightSha = sha256Of(preflightPath);
  const offline = fs.existsSync(offlinePath) ? JSON.parse(fs.readFileSync(offlinePath, 'utf8')) : null;
  const offlineSha = sha256Of(offlinePath);
  const threeDReport = fs.existsSync(threeDPath) ? JSON.parse(fs.readFileSync(threeDPath, 'utf8')) : null;
  const threeDSha = sha256Of(threeDPath);
  const hwGpuReport = fs.existsSync(hwGpuPath) ? JSON.parse(fs.readFileSync(hwGpuPath, 'utf8')) : null;
  const hwGpuSha = sha256Of(hwGpuPath);
  const r20Formula = fs.existsSync(r20FormulaPath) ? JSON.parse(fs.readFileSync(r20FormulaPath, 'utf8')) : null;
  const r20FormulaSha = sha256Of(r20FormulaPath);
  const r20Int = fs.existsSync(r20IntPath) ? JSON.parse(fs.readFileSync(r20IntPath, 'utf8')) : null;
  const r20IntSha = sha256Of(r20IntPath);
  const r20Teach = fs.existsSync(r20TeachPath) ? JSON.parse(fs.readFileSync(r20TeachPath, 'utf8')) : null;
  const r20TeachSha = sha256Of(r20TeachPath);
  const r22Cp = fs.existsSync(r22CpPath) ? JSON.parse(fs.readFileSync(r22CpPath, 'utf8')) : null;
  const r22CpSha = sha256Of(r22CpPath);
  const r20FormulaById = new Map((r20Formula?.results ?? []).map((r) => [r.modelId, r]));
  const r20IntById = new Map((r20Int?.results ?? []).map((r) => [r.modelId, r]));
  const r20TeachById = new Map((r20Teach?.results ?? []).map((r) => [r.modelId, r]));
  const r22CpById = new Map((r22Cp?.results ?? []).map((r) => [r.modelId, r]));
  const threeDByModel = new Map();
  if (Array.isArray(threeDReport?.results)) {
    for (const r of threeDReport.results) threeDByModel.set(r.modelId, r);
  }

  const offlineRunBound = Boolean(
    offline &&
    Number.isInteger(offline.total) &&
    offline.total > 0 &&
    Array.isArray(offline.results) &&
    offline.results.length === offline.total &&
    offline.results.every((result) =>
      typeof result.file === 'string' &&
      typeof result.sha256Before === 'string' &&
      typeof result.sha256After === 'string' &&
      typeof result.sha256Stable === 'boolean' &&
      result.sha256Stable === (result.sha256Before === result.sha256After) &&
      typeof result.ok === 'boolean'
    )
  );

  const vitestByDir = new Map();
  if (vitest?.testResults) {
    for (const tr of vitest.testResults) {
      const norm = String(tr.name).replace(/\\/g, '/');
      const m = norm.match(/\/simulations\/([^/]+)\/engine\.test\.ts$/);
      if (m) vitestByDir.set(m[1], tr);
    }
  }

  const offlineByModel = new Map();
  if (offline?.results) {
    for (const r of offline.results) {
      offlineByModel.set(String(r.file).replace(/\.html$/, ''), r);
    }
  }

  const reportByModel = new Map();
  if (report?.experimentResults) {
    for (const r of report.experimentResults) {
      if (!reportByModel.has(r.expectedModel)) reportByModel.set(r.expectedModel, []);
      reportByModel.get(r.expectedModel).push(r);
    }
  }

  const viewportByCode = new Map();
  const matrix3Viewport = Array.isArray(report?.matrix3Viewport) ? report.matrix3Viewport : [];
  for (const row of matrix3Viewport) {
    if (!viewportByCode.has(row.code)) viewportByCode.set(row.code, []);
    viewportByCode.get(row.code).push(row);
  }

  const allModelsById = new Map();
  if (Array.isArray(allModels?.modelReports)) {
    for (const mr of allModels.modelReports) {
      allModelsById.set(mr.modelId, mr);
    }
  }

  const preflightFailsById = new Map();
  const collectPreflightRows = (rows) => {
    if (!Array.isArray(rows)) return;
    for (const r of rows) {
      const mid = r.modelId ?? r.id;
      if (!mid) continue;
      const failed =
        r.ok === false ||
        r.meetsAreaThreshold === false ||
        r.meetsShellSizes === false ||
        r.formulaClipped === true ||
        r.presetCloseOverlap === true ||
        r.noBannerTextOverlap === false ||
        (Array.isArray(r.bannerTextOverlaps) && r.bannerTextOverlaps.length > 0);
      if (failed) {
        if (!preflightFailsById.has(mid)) preflightFailsById.set(mid, []);
        preflightFailsById.get(mid).push(`${r.pid ?? r.presetId ?? ''}:${r.viewport ?? ''}x${r.theme ?? ''}`);
      }
    }
  };
  collectPreflightRows(preflight?.layouts ?? preflight?.layoutRows);
  collectPreflightRows(preflight?.opticsExtraLayouts ?? preflight?.extraOpticsRows);
  collectPreflightRows(preflight?.rows);

  const cells = [];
  const counts = { PASS: 0, FAIL: 0, NOT_RUN: 0, 'N/A': 0 };

  for (const row of audit.matrix) {
    const id = row.id;
    const dirId = ALIAS_DIR[id] ?? id;
    const vt = vitestByDir.get(dirId);
    const exps = reportByModel.get(id) ?? [];
    const off = offlineByModel.get(id);
    const sfPath = path.join(v6BatchDir, 'singlefile', `${id}.html`);
    const modelPresetIds = expectedPresetsByModel.get(id) ?? [];

    for (const dim of DIMS) {
      let status = 'NOT_RUN';
      let evidence = '本候选尚未执行该维度的完整验证';
      let artifactPath = null;
      let sha256 = null;

      if (dim === '物理') {
        const assertions = vt?.assertionResults ?? [];
        const skippedCount = assertions.filter((a) => a.status === 'skipped' || a.status === 'pending').length;
        const failedCount = assertions.filter((a) => a.status === 'failed').length;
        if (vt && (vt.status === 'failed' || failedCount > 0)) {
          status = 'FAIL';
          evidence = `Vitest engine.test.ts failed (${failedCount} failed assertions)`;
          artifactPath = `artifacts/v6/${batch}/vitest-results.json`;
          sha256 = vitestSha;
        } else if (vt && vt.status === 'passed' && assertions.length > 0 && skippedCount === 0 && row.dim1_spec && row.dim4_obs_finite) {
          status = 'PASS';
          evidence = `Vitest engine.test.ts passed (${assertions.length} assertions, 0 skipped) + spec + 有限观测量`;
          artifactPath = `artifacts/v6/${batch}/vitest-results.json`;
          sha256 = vitestSha;
        } else {
          status = 'NOT_RUN';
          evidence = '缺少本候选逐模型 Vitest JSON 实跑结果或存在跳过/缺失 spec/obs';
        }
      } else if (dim === '教学') {
        const t20 = r20TeachById.get(id);
        const t20Eval = evaluateTeachingR20Cell(t20);
        if (exps.length > 0) {
          const evals = exps.map((e) => ({ code: e.code, ...evaluateQuantitativeTeaching(e) }));
          const legacyFail = evals.some((x) => x.status === 'FAIL');
          const legacyPass = evals.every((x) => x.status === 'PASS');
          if (legacyFail || t20Eval?.status === 'FAIL') {
            status = 'FAIL';
            evidence = `教学定量断言失败 (${evals.map((x) => `${x.code}:${x.status}:${x.reason}`).join(',')}${t20Eval?.status === 'FAIL' ? `;${t20Eval.evidence}` : ''})`;
            artifactPath = t20Eval?.status === 'FAIL' ? `artifacts/v6/${batch}/r20-teaching.json` : `artifacts/ui-audit/v6/${batch}/report.json`;
            sha256 = t20Eval?.status === 'FAIL' ? r20TeachSha : reportSha;
          } else if (t20Eval?.status === 'PASS') {
            status = 'PASS';
            evidence = `${t20Eval.evidence} | ${evals.map((x) => `${x.code}:${x.status}`).join(',')}`;
            artifactPath = `artifacts/v6/${batch}/r20-teaching.json`;
            sha256 = r20TeachSha;
          } else if (legacyPass) {
            status = 'PASS';
            evidence = `教学定量断言 (${evals.map((x) => `${x.code}:${x.status}:${x.reason}`).join(',')})`;
            artifactPath = `artifacts/ui-audit/v6/${batch}/report.json`;
            sha256 = reportSha;
          } else {
            status = 'NOT_RUN';
            evidence = `教学定量断言 (${evals.map((x) => `${x.code}:${x.status}:${x.reason}`).join(',')})`;
            artifactPath = `artifacts/ui-audit/v6/${batch}/report.json`;
            sha256 = reportSha;
          }
        } else if (t20Eval) {
          status = t20Eval.status;
          evidence = t20Eval.evidence;
          if (status !== 'NOT_RUN' && r20TeachSha) {
            artifactPath = `artifacts/v6/${batch}/r20-teaching.json`;
            sha256 = r20TeachSha;
          }
        }
      } else if (dim === '二维') {
        const mr = allModelsById.get(id);
        const pfFails = preflightFailsById.get(id) ?? [];
        if (exps.length > 0) {
          const checks = exps.map((e) => ({ code: e.code, ...evaluateViewportEvidence(viewportByCode.get(e.code)) }));
          status = checks.some((c) => c.status === 'FAIL') || pfFails.length > 0
            ? 'FAIL'
            : checks.every((c) => c.status === 'PASS')
              ? 'PASS'
              : 'NOT_RUN';
          evidence = `双主题三视口矩形并集核验 (${checks
            .map((c) => `${c.code}:${c.status},missing=${c.missing.join('|') || 'none'},dup=${c.duplicates.join('|') || 'none'},fail=${c.failing.length},conflict=${c.layoutConflicts.length}`)
            .join(';')}${pfFails.length > 0 ? `;preflightFail=${pfFails.slice(0, 4).join(',')}` : ''})`;
          if (pfFails.length > 0 && preflightSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/preflight/report.json`;
            sha256 = preflightSha;
          } else if (reportSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/report.json`;
            sha256 = reportSha;
          }
        } else if (mr) {
          const check = evaluateViewportEvidence(mr.vpRows);
          status = !mr.idOk || mr.errors?.length > 0 || mr.blockedExternal?.length > 0 || pfFails.length > 0 ? 'FAIL' : check.status;
          evidence = `全量模型双主题三视口核验 (${id}:${status},idOk=${mr.idOk},missing=${check.missing.join('|') || 'none'},dup=${check.duplicates.join('|') || 'none'},fail=${check.failing.length},conflict=${check.layoutConflicts.length},err=${mr.errors?.length ?? 0}${pfFails.length > 0 ? `,preflightFail=${pfFails.slice(0, 4).join(',')}` : ''})`;
          if (pfFails.length > 0 && preflightSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/preflight/report.json`;
            sha256 = preflightSha;
          } else if (allModelsSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/all-models-report.json`;
            sha256 = allModelsSha;
          }
        }
      } else if (dim === '三维适用性') {
        const td = threeDByModel.get(id);
        const eval3d = evaluateThreeDCell(id, td, hwGpuReport);
        status = eval3d.status;
        evidence = eval3d.evidence;
        if (eval3d.source === 'hwGpu' && hwGpuSha) {
          artifactPath = `artifacts/v6/${batch}/hardware-gpu-60fps.json`;
          sha256 = hwGpuSha;
        } else if (eval3d.source === 'threeD' && threeDSha) {
          artifactPath = `artifacts/v6/${batch}/r19-3d-models.json`;
          sha256 = threeDSha;
        }
      } else if (dim === '交互') {
        const mr = allModelsById.get(id);
        const covRecord = allModels?.presetCoverage?.[id];
        const i20 = r20IntById.get(id);
        const i20Eval = evaluateInteractionCell(i20);
        const legacyFail = exps.length > 0
          ? (() => {
              const vpChecks = exps.map((e) => evaluateViewportEvidence(viewportByCode.get(e.code)));
              const qChecks = exps.map((e) => evaluateQuantitativeTeaching(e));
              return exps.some((e) => !e.okIdentity) || vpChecks.some((c) => c.status === 'FAIL') || qChecks.some((q) => q.status === 'FAIL') || (covRecord?.presetErrors?.length ?? 0) > 0;
            })()
          : mr
            ? !mr.idOk || evaluateViewportEvidence(mr.vpRows).status === 'FAIL' || (covRecord?.presetErrors?.length ?? 0) > 0 || (mr.errors?.length ?? 0) > 0
            : false;

        if (legacyFail || i20Eval?.status === 'FAIL') {
          status = 'FAIL';
          evidence = i20Eval?.status === 'FAIL' ? i20Eval.evidence : '既有浏览器/预设覆盖存在失败项';
          artifactPath = i20Eval?.status === 'FAIL' ? `artifacts/v6/${batch}/r20-interaction.json` : (exps.length > 0 ? `artifacts/ui-audit/v6/${batch}/report.json` : `artifacts/ui-audit/v6/${batch}/all-models-report.json`);
          sha256 = i20Eval?.status === 'FAIL' ? r20IntSha : (exps.length > 0 ? reportSha : allModelsSha);
        } else if (i20Eval?.status === 'PASS') {
          status = 'PASS';
          evidence = i20Eval.evidence;
          artifactPath = `artifacts/v6/${batch}/r20-interaction.json`;
          sha256 = r20IntSha;
        } else if (exps.length > 0) {
          const vpChecks = exps.map((e) => evaluateViewportEvidence(viewportByCode.get(e.code)));
          const qChecks = exps.map((e) => evaluateQuantitativeTeaching(e));
          const presetOk = exps.every((e) => hasFullPresetCoverage(e.presetCoverage ?? report?.presetCoverage?.[id] ?? covRecord, modelPresetIds));
          status = 'NOT_RUN';
          evidence = `交互覆盖 (${exps.map((e, i) => `${e.code}:presetFull=${presetOk},vp=${vpChecks[i].status},quant=${qChecks[i].status}`).join(',')},handles=NOT_RUN)`;
          if (reportSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/report.json`;
            sha256 = reportSha;
          }
        } else if (mr) {
          const presetOk = hasFullPresetCoverage(covRecord, modelPresetIds);
          const vpCheck = evaluateViewportEvidence(mr.vpRows);
          status = 'NOT_RUN';
          evidence = `全量预设切换覆盖 (presetFull=${presetOk},covered=${covRecord?.coveredPresetIds?.length ?? 0}/${modelPresetIds.length},vp=${vpCheck.status},handles=NOT_RUN)`;
          if (allModelsSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/all-models-report.json`;
            sha256 = allModelsSha;
          }
        }
      } else if (dim === '公式与数据') {
        const mr = allModelsById.get(id);
        const f20 = r20FormulaById.get(id);
        const presetFormulas = Object.values(allModels?.presetCoverage?.[id]?.presetFormulas ?? {});
        const badPresetFormula = presetFormulas.some((pd) => pd?.formulaContentCheck?.status === 'FAIL');
        const badContentDetail = Array.isArray(mr?.presetDetails) && mr.presetDetails.some((pd) => pd?.formulaContentCheck?.status === 'FAIL');
        const badFinite = mr?.formulaSummary?.allFiniteText === false;
        const vpConflict = exps.length > 0
          ? exps.some((e) => evaluateViewportEvidence(viewportByCode.get(e.code)).layoutConflicts.length > 0)
          : mr
            ? evaluateViewportEvidence(mr.vpRows).layoutConflicts.length > 0
            : false;
        const fmClip = id === 'mech-block-conveyor' && report?.fullscreenMetrics
          ? report.fullscreenMetrics.hClipped !== 0 || report.fullscreenMetrics.vClipped !== 0 || (report.fullscreenMetrics.cardCoveredLabels?.length ?? 0) > 0
          : false;
        const legacyConflict = badPresetFormula || badContentDetail || badFinite || vpConflict || fmClip;
        const legacyReason = badPresetFormula || badContentDetail
          ? '检测到预设公式语义/数值内容校验失败'
          : badFinite
            ? '检测到公式文本包含 NaN/Infinity'
            : fmClip
              ? '全屏公式裁切或覆盖标签'
              : vpConflict
                ? '检测到公式裁切或预设/关闭按钮重叠'
                : null;
        if (f20) {
          const fEval = evaluateFormulaDataCell(f20, legacyConflict, legacyReason);
          status = fEval.status;
          evidence = fEval.evidence;
          artifactPath = `artifacts/v6/${batch}/r20-formula-data.json`;
          sha256 = r20FormulaSha;
        } else if (legacyConflict) {
          status = 'FAIL';
          evidence = legacyReason;
          artifactPath = exps.length > 0 ? `artifacts/ui-audit/v6/${batch}/report.json` : `artifacts/ui-audit/v6/${batch}/all-models-report.json`;
          sha256 = exps.length > 0 ? reportSha : allModelsSha;
        } else if (id === 'mech-block-conveyor' && report?.fullscreenMetrics) {
          const fm = report.fullscreenMetrics;
          status = 'NOT_RUN';
          evidence = `全屏公式裁切=PASS (h=${fm.hClipped}, v=${fm.vClipped}, covered=${fm.cardCoveredLabels?.join(',') || 'none'})；完整公式 ID 集待核`;
          if (reportSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/report.json`;
            sha256 = reportSha;
          }
        } else if (exps.length > 0) {
          status = 'NOT_RUN';
          evidence = '单项公式待完整 ID 集与同快照对齐审计';
          if (reportSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/report.json`;
            sha256 = reportSha;
          }
        } else if (mr) {
          status = 'NOT_RUN';
          evidence = `公式有限=${mr.formulaSummary?.allFiniteText !== false} (rows=${mr.formulaSummary?.rowCount ?? 0})，完整公式 ID 集待核`;
          if (allModelsSha) {
            artifactPath = `artifacts/ui-audit/v6/${batch}/all-models-report.json`;
            sha256 = allModelsSha;
          }
        }
      } else if (dim === '课堂展示') {
        const cpRec = r22CpById.get(id);
        const cpEval = evaluateClassroomPresentationCell(cpRec, r22Cp);
        status = cpEval.status;
        evidence = cpEval.evidence;
        if (cpRec && r22CpSha) {
          artifactPath = `artifacts/v6/${batch}/r22-classroom-presentation.json`;
          sha256 = r22CpSha;
        }
      } else if (dim === '离线交付') {
        const currentSliceSha = fs.existsSync(sfPath) ? sha256Of(sfPath) : null;
        const offRes = evaluateOfflineCell(sfPath, off, offlineRunBound, currentSliceSha);
        status = offRes.status;
        evidence = offRes.reason;
        if (fs.existsSync(sfPath)) {
          artifactPath = `artifacts/v6/${batch}/singlefile/${id}.html`;
          sha256 = currentSliceSha;
        }
      }

      counts[status]++;
      cells.push({ modelId: id, dimension: dim, status, evidence, artifactPath, sha256 });
    }
  }

  const expectedTotal = audit.matrix.length * DIMS.length;
  const actualSum = counts.PASS + counts.FAIL + counts.NOT_RUN + counts['N/A'];
  if (actualSum !== expectedTotal || cells.length !== expectedTotal) {
    throw new Error(`Matrix denominator invariant broken: sum=${actualSum}, cells=${cells.length}, expected=${expectedTotal}`);
  }

  const summary = {
    schemaVersion: 2,
    generatedAtUtc: new Date().toISOString(),
    batch,
    models: audit.matrix.length,
    presetCount: Array.isArray(audit.presets) ? audit.presets.length : 0,
    dimensions: DIMS.length,
    totalCells: cells.length,
    auditSourceSha: auditSha,
    vitestSourceSha: vitestSha,
    reportSha,
    allModelsSha,
    offlineSourceSha: offlineSha,
    binding: {
      audit: Boolean(auditSha),
      vitest: Boolean(vitestSha),
      browserReport: Boolean(reportSha),
      allModelsReport: Boolean(allModelsSha),
      offlineRunBound,
      matrix3ViewportRows: matrix3Viewport.length,
      allModelsCount: allModels?.modelReports?.length ?? 0,
    },
    counts,
    cells,
  };
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ batch, models: summary.models, presetCount: summary.presetCount, totalCells: summary.totalCells, counts }, null, 2));
  if (strict && (counts.FAIL > 0 || counts.NOT_RUN > 0)) {
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
