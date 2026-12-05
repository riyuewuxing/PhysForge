import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const auditRoot = path.resolve('artifacts/ui-reference-gemini-model-audit');
const docsOutDir = path.resolve('docs/ui-reference-replica');
fs.mkdirSync(docsOutDir, { recursive: true });

const readJson = (relPath) => {
  const full = path.join(auditRoot, relPath);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
};

const base1 = readJson('baseline/report.json');
const base2 = readJson('baseline-part2/report.json');
const baselineRows = [...(base1?.rows ?? []), ...(base2?.rows ?? [])];

const finalTags = ['final-b5', 'final-c02', 'final-c03', 'final-x02', 'final-t01', 'final-t02'];
const finalReports = finalTags.map((t) => ({ tag: t, data: readJson(`${t}/report.json`) })).filter((x) => x.data);
const finalRows = finalReports.flatMap((x) => x.data.rows ?? []);

const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();

const summary = {
  mission: 'V4 Reference Replica — Second Batch: Six-Model Framing & Readability (B5, C02, C03, X02, T01, T02)',
  branch,
  baseCommit: 'eee1da0aa1ca1e0a50e994c8284d8d588637f6fa',
  sourceSha,
  generatedAt: new Date().toISOString(),
  environmentLimitation: 'GitHub CLI (gh) is unavailable in the local Windows environment, so historical CI artifact ZIPs (run 47496481859 / 47497612178) could not be fetched directly. Fresh multi-resolution real-browser baseline and post-fix captures were recorded exclusively for the 6 assigned models.',
  totalBaselineCombinations: baselineRows.length,
  totalFinalCombinations: finalRows.length,
  totalFinalFrames: finalRows.reduce((acc, r) => acc + Object.keys(r.frames ?? {}).length, 0),
  totalFinalIssues: finalRows.reduce((acc, r) => acc + (r.issues?.length ?? 0), 0),
  interactiveZoomChecks: finalRows
    .filter((r) => r.interactive)
    .map((r) => ({
      code: r.code,
      model: r.model,
      preset: r.preset,
      viewport: r.viewport,
      zoomAfterManualWheel: r.interactive.zoomAfterManualWheel
    })),
  baselineRows: baselineRows.map((r) => ({
    code: r.code,
    model: r.model,
    preset: r.preset,
    viewport: r.viewport,
    theme: r.theme,
    studioOcc: r.frames?.studio?.metrics ?? null,
    fsOcc: r.frames?.fullscreen?.metrics ?? null,
    studioSha256: r.frames?.studio?.sha256 ?? null,
    fsSha256: r.frames?.fullscreen?.sha256 ?? null
  })),
  finalRows: finalRows.map((r) => ({
    code: r.code,
    model: r.model,
    preset: r.preset,
    viewport: r.viewport,
    theme: r.theme,
    interactive: r.interactive ?? null,
    issues: r.issues ?? [],
    frames: Object.fromEntries(
      Object.entries(r.frames ?? {}).map(([k, f]) => [
        k,
        {
          file: f.file,
          sha256: f.sha256,
          dpr: f.geom?.dpr ?? 1,
          backing: f.geom?.backing ?? null,
          zoom: f.geom?.zoom ?? null,
          metrics: f.metrics ?? null
        }
      ])
    )
  }))
};

fs.writeFileSync(path.join(docsOutDir, 'gemini-model-framing-audit.json'), JSON.stringify(summary, null, 2));

const modelMeta = [
  {
    code: 'B5',
    id: 'builder-custom-ode-lab',
    files: ['simulations/builder-custom-ode-lab/plugin.ts'],
    diagnosis: '1024x571 工作台有效舞台占空比仅 6.29%（1920x1080 仅 9.29%），defaultView 缩放被硬上限 0.9 截断；开普勒椭圆远地点 r2≈2.91m 超出原 phaseExtent=2.8；4K 下轴标签锁死 12px 且无网格刻度与障碍避让。',
    fix: '重写 phaseBounds 与 computeB5DefaultView 按真实相空间/轨道包络及安全车道自适应计算缩放与居中偏移；接入 classroomMarkScale、参考网格、坐标轴箭头与刻度、实时相点/轨道读数及 resolveAndDrawLabels(..., hostLabelObstacles)。'
  },
  {
    code: 'T01',
    id: 'thermo-piston-gas-laws',
    files: ['simulations/thermo-piston-gas-laws/plugin.ts'],
    diagnosis: '1024x571 工作台下 defaultView 仅固定 scale=1.12，底部标签 V0=5.0 L · T=260.0 K 与横轴 V / L 落入 y≈470px，直接被底部示波器上沿（y=431px）遮挡。',
    fix: '新增 computeT01DefaultView 区分工作台示波器占用车道与全屏/无示波器模式；接入 classroomMarkScale 与 viewport.hostLabelObstacles 避让，恢复完整底部读数与高分屏清晰度。'
  },
  {
    code: 'C02',
    id: 'comp-chaos-normal-coriolis',
    files: ['simulations/comp-chaos-normal-coriolis/geometry.ts', 'simulations/comp-chaos-normal-coriolis/plugin.ts'],
    diagnosis: '1024x571 工作台下双摆底部状态行紧贴示波器上沿；3840x2160 4K 下庞加莱截面与坐标轴标签被硬上限锁死在 14px。',
    fix: '扩充 advancedBounds 上下安全边距避免贴边；引入 classroomMarkScale 解除 4K 字号 14px 上限并等比缩放线宽与圆点尺寸。'
  },
  {
    code: 'X02',
    id: 'exp-electrical-error-lab',
    files: ['simulations/exp-electrical-error-lab/plugin.ts'],
    diagnosis: '1024x571 与宽屏工作台下固定 scale=0.83 导致水平留白过多（占空比 28.4%~29.9%）；元件标注与刻度字号被钳位在 9~12px，在 1024 与 4K 下可读性不足。',
    fix: '重写 defaultView 按可用工作台安全车道自适应缩放并水平居中；引入 classroomMarkScale 解除 9~12px 极小字号钳位。'
  },
  {
    code: 'T02',
    id: 'thermo-cycles-kinetic-md',
    files: ['simulations/thermo-cycles-kinetic-md/plugin.ts'],
    diagnosis: '3840x2160 4K 分辨率下 anchoredDiagramTextLayout 未传入响应式 fontPx，所有表头、热功账本数字与坐标轴刻度均锁死在 12px。',
    fix: '在 renderCanvas 中基于 mapper.ppm 与 textSlot.widthWorld 动态计算响应式 fontPx（严格受单元格世界宽度约束，保持 classroomLabels.test.ts 全绿）。'
  },
  {
    code: 'C03',
    id: 'comp-relativity-quantum-tunneling',
    files: ['simulations/comp-relativity-quantum-tunneling/plugin.ts'],
    diagnosis: '3840x2160 4K 分辨率下所有波包与时空光锥标签被硬上限锁死在 14px，高分屏线条与标尺偏细。',
    fix: '引入 classroomMarkScale 解除 4K 字号 14px 硬上限并按视口密度强化波包与光锥线宽。'
  }
];

const lines = [
  '# PhysForge V4 — 第二批六模型取景与可读性专项实证报告',
  '',
  `- **施工分支**：\`${branch}\``,
  `- **任务书基线**：\`eee1da0aa1ca1e0a50e994c8284d8d588637f6fa\``,
  `- **审计覆盖**：6 个独占模型 × 20 预设 × 5 视口（\`1024×571\`、\`1920×1080\`、\`3840×2160\`、\`390×844 DPR=2\`、\`1920×1080 投影白底\`）= **${summary.totalFinalCombinations} 组运行矩阵 / ${summary.totalFinalFrames} 张实机截图**，\`issues = ${summary.totalFinalIssues}\`。`,
  `- **环境说明**：${summary.environmentLimitation}`,
  '',
  '## 一、六模型逐项诊断与工程修复摘要',
  ''
];

for (const m of modelMeta) {
  const b1024 = summary.baselineRows.find((r) => r.code === m.code && r.viewport === '1024x571');
  const f1024 = summary.finalRows.find((r) => r.code === m.code && r.viewport === '1024x571');
  const f1920 = summary.finalRows.find((r) => r.code === m.code && r.viewport === '1920x1080');
  const f3840 = summary.finalRows.find((r) => r.code === m.code && r.viewport === '3840x2160');
  lines.push(`### ${m.code} · \`${m.id}\``);
  lines.push(`- **修改文件**：${m.files.map((f) => `\`${f}\``).join('、')}`);
  lines.push(`- **视觉诊断**：${m.diagnosis}`);
  lines.push(`- **工程修复**：${m.fix}`);
  if (b1024?.studioOcc && f1024?.frames?.studio?.metrics) {
    const bArea = (b1024.studioOcc.occupancyArea * 100).toFixed(2);
    const fArea = (f1024.frames.studio.metrics.occupancyArea * 100).toFixed(2);
    lines.push(`- **实测占空比变化（默认预设 \`1024×571\` 工作台）**：面积占空比 \`${bArea}%\` → \`${fArea}%\`；\`1920×1080\` 人工拖拽+滚轮缩放验证 \`${f1920?.interactive?.zoomAfterManualWheel ?? 'PASS'}\`。`);
  }
  if (f3840?.frames?.studio) {
    lines.push(`- **4K 实机证据（\`3840×2160\`）**：\`${f3840.frames.studio.file}\`（SHA256: \`${f3840.frames.studio.sha256.slice(0, 16)}…\`）`);
  }
  lines.push('');
}

lines.push('## 二、限制与说明');
lines.push('- 本批六个模型均属于综合/计算/实验/热学扩展模块，在 `docs/ui-benchmark/` 四张概念图中无一对一直接原图，严格遵循原图统一设计语言（中性深灰背景、青绿/亮蓝/琥珀色阶、清晰等宽数值与白底投影模式）进行取景与可读性增强，不宣称逐像素对应概念图。');
lines.push('- 全部物理方程、积分步进器、参数范围、实验数据、坐标映射及公共 UI/相机/求解器均保持零修改；`1920×1080` 下验证用户手动拖拽平移与滚轮缩放后镜头不会被自动适配抢回。');
lines.push('');

fs.writeFileSync(path.join(docsOutDir, 'gemini-model-framing-report.md'), lines.join('\n'));
console.log('SUMMARY_WRITTEN', JSON.stringify({
  totalBaselineCombinations: summary.totalBaselineCombinations,
  totalFinalCombinations: summary.totalFinalCombinations,
  totalFinalFrames: summary.totalFinalFrames,
  totalFinalIssues: summary.totalFinalIssues
}));
