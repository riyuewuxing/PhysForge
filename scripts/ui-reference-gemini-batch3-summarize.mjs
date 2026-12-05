import fs from 'node:fs';
import path from 'node:path';

const auditRoot = path.resolve('artifacts/ui-reference-gemini-batch3-audit');
const outPath = path.resolve('docs/ui-reference-replica/gemini-batch3-audit.json');

const tags = fs.existsSync(auditRoot)
  ? fs.readdirSync(auditRoot).filter((d) => fs.existsSync(path.join(auditRoot, d, 'report.json'))).sort()
  : [];

const summary = {
  generatedAt: new Date().toISOString(),
  note: 'Sanitized multi-resolution real-browser verification ledger for Gemini Batch 3 (19 models across Packages A, B, C). Local full-resolution PNGs are retained in workspace artifacts/ui-reference-gemini-batch3-audit/ and reproducible via node scripts/ui-reference-gemini-batch3-audit.mjs.',
  runs: {}
};

for (const tag of tags) {
  const report = JSON.parse(fs.readFileSync(path.join(auditRoot, tag, 'report.json'), 'utf8'));
  let frameCount = 0;
  const rows = report.rows.map((r) => {
    const frames = {};
    for (const [k, f] of Object.entries(r.frames ?? {})) {
      if (!f) continue;
      frameCount++;
      frames[k] = {
        file: `artifacts/ui-reference-gemini-batch3-audit/${tag}/${f.file}`,
        sha256: f.sha256,
        dpr: f.geom?.dpr ?? null,
        canvasCss: f.geom?.canvas ? { w: f.geom.canvas.w, h: f.geom.canvas.h } : null,
        backingPx: f.geom?.backing ?? null,
        zoom: f.geom?.zoom ?? null,
        fgBboxCss: f.metrics?.fgBboxCss ?? null,
        occupancyX: f.metrics?.occupancyX ?? null,
        occupancyY: f.metrics?.occupancyY ?? null,
        occupancyArea: f.metrics?.occupancyArea ?? null
      };
    }
    return {
      code: r.code,
      model: r.model,
      preset: r.preset,
      viewport: r.viewport,
      theme: r.theme,
      interactive: r.interactive ?? null,
      issues: r.issues ?? [],
      frames
    };
  });
  summary.runs[tag] = {
    pkg: report.pkg,
    sourceSha: report.sourceSha,
    capturedAt: report.capturedAt,
    rowCount: rows.length,
    frameCount,
    errorCount: (report.errors?.length ?? 0) + rows.filter((r) => r.issues.length > 0).length,
    rows
  };
}

fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log('WROTE_SUMMARY', JSON.stringify({
  outPath: 'docs/ui-reference-replica/gemini-batch3-audit.json',
  runs: Object.fromEntries(Object.entries(summary.runs).map(([k, v]) => [k, { pkg: v.pkg, rowCount: v.rowCount, frameCount: v.frameCount, errorCount: v.errorCount, sourceSha: v.sourceSha }]))
}));
