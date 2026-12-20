import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { finalizeB4Html } from '../apps/singlefile-exporter/b4-compression.mjs';
import { assertB4StandaloneHanHtmlLimit, embedB4StandaloneHan } from '../apps/singlefile-exporter/b4-standalone-han.mjs';

const read = (extension: string) => fs.readFileSync(
  new URL('../apps/singlefile-exporter/typography/b4-standalone-han' + extension, import.meta.url));
const manifest = JSON.parse(read('.json').toString('utf8'));
const approvedNew = '后场恢或显景曲木样沙真示积箱系维设采靶预';
const points = (s: string) => [...s].filter(c => /\p{Script=Han}|[（）：、。，]/u.test(c))
  .map(c => 'U+' + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4,'0'));
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const font = read('.woff2');
const base = '<!doctype html><html><head></head><body>' +
  '<main data-testid="singlefile-shell" data-model-id="builder-mechanics-lab"><canvas data-testid="sf-canvas"></canvas></main>' +
  '</body></html>';
const totalLimit = 2_500_000;

describe('B4 standalone visible workbench operation inventory', () => {
  it('adds only the audited twenty glyphs for the visible operation and paused empty message', () => {
    expect(manifest.tier).toBe('core-and-visible-operation');
    expect(manifest.glyphs).toHaveLength(178);
    const glyphs = new Set<string>(manifest.glyphs);
    expect(glyphs.size).toBe(178);
    const { visibleOperationalLabels, visibleSelectedScenarioLabels } = manifest.authoredInventory;
    expect(visibleOperationalLabels).toEqual({
      presetHeading:'课堂预设速切',
      pausedScopeEmpty:'运行或单步后显示真实采样曲线',
      scenario:'沙箱力学积木场景',
      restitution:'恢复系数 e',
      massRatio:'靶球/靶块质量 m₂',
      gravity:'重力加速度 g',
    });
    expect(visibleSelectedScenarioLabels).toEqual({
      'elastic-collision':'一维刚体弹性/非弹性碰撞',
      'incline-slide':'斜面滑块下滑碰撞',
      'spring-oscillator':'气垫导轨轻弹簧振子',
      'newtons-cradle':'牛顿摆多球动量传递',
      'atwood-constrained':'阿特伍德机解析约束 (Udwadia-Kalaba)',
    });
    expect(manifest.visibleOperationDelta).toEqual(points(approvedNew));
    for (const text of Object.values<string>({...visibleOperationalLabels,...visibleSelectedScenarioLabels}))
      expect(points(text).every(cp => glyphs.has(cp))).toBe(true);
    // Not a broad parameter, formula-title, channel or clipboard expansion.
    expect(points('摩擦倾角劲势监测统').some(cp => glyphs.has(cp))).toBe(false);
    expect(manifest.visibleOperationInventoryBasis.viewport).toEqual([1280,720]);
    expect(hash(font)).toBe('b6836149ca97c136a522d8b5c175483ecc69bfff9c55a5555664eebe4ae784c1');
    expect(font.length).toBe(55_360);
  });

  it('embeds the standalone-only face and unchanged primary notice under an exclusive raw byte cap', () => {
    const output = embedB4StandaloneHan(base);
    expect(manifest.rawMaxBytes).toBe(55_360);
    expect(output).toContain('data:font/woff2;base64,' + font.toString('base64'));
    expect(output).toContain('[data-testid="singlefile-shell"][data-model-id="builder-mechanics-lab"]');
    expect(output).not.toContain('PhysForge B4 Classroom Han');
    expect(hash(read('.OFL.txt'))).toBe('6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2');
    const katexFaces = Array.from({ length: 20 }, (_, index) => {
      const fakeWoff2 = Buffer.from([0x77, 0x4f, 0x46, 0x32, index, 0, 1, 2]).toString('base64');
      return '@font-face{font-family:KaTeX_Test_' + index +
        ';src:url(data:font/woff2;base64,' + fakeWoff2 + ')format("woff2"),' +
        'url(data:font/woff;base64,' + fakeWoff2 + ')format("woff"),' +
        'url(data:font/ttf;base64,' + fakeWoff2 + ')format("truetype");' +
        'font-style:normal;font-weight:400}';
    }).join('');
    const withKatex = base.replace('</head>', '<style rel="stylesheet" crossorigin>/*! tailwindcss v4 */@layer base{}' + katexFaces + '</style></head>');
    const packed = finalizeB4Html(embedB4StandaloneHan(withKatex));
    const full = Buffer.byteLength(packed, 'utf8');
    const maxValid = withKatex.replace('</body>', 'x'.repeat(totalLimit - full - 1) + '</body>');
    expect(Buffer.byteLength(assertB4StandaloneHanHtmlLimit(finalizeB4Html(embedB4StandaloneHan(maxValid))), 'utf8')).toBe(totalLimit - 1);
    const invalid = maxValid.replace('</body>', 'x</body>');
    expect(() => assertB4StandaloneHanHtmlLimit(finalizeB4Html(embedB4StandaloneHan(invalid)))).toThrow(/must be <2,500,000 bytes/);
  });
});
