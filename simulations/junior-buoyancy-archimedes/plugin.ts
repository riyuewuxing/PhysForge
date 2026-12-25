import { worldToScreen, type ControlHandle, type DiagramIR, type ForceVectorItem, type FormulaDisplayItem, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import { drawCrispVector, drawHelicalSpring, labFont } from '../textbookVisualKit.js';
import { buoyancyArchimedesEngine, type BuoyancyParams, type BuoyancyState } from './engine.js';
import {
  getBuoyancyWorldGeometry,
  physYToWorldY,
  TANK_BOTTOM_WORLD_Y,
  TANK_DEPTH_M,
  TANK_HALF_W_WORLD,
  TANK_TOP_WORLD_Y,
  worldYToPhysY,
} from './geometry.js';

export const juniorBuoyancyPlugin: SimulationPluginV2<BuoyancyParams, BuoyancyState> = {
  meta: {
    id: 'junior-buoyancy-archimedes',
    title: '阿基米德浮力与排水实验',
    textbookRef: '人教版 八年级下册 第十章 第2–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },
  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模式',
      defaultValue: 'measured',
      options: [
        { label: '测力计控深（验证浸没后恒定）', value: 'measured' },
        { label: '自由浮沉（漂浮/悬浮/下沉）', value: 'free' },
      ],
    },
    { key: 'liquidDensityKgM3', kind: 'number', label: '液体密度 ρ_液', unit: 'kg/m³', min: 600, max: 2000, step: 50, defaultValue: 1000 },
    { key: 'objectDensityKgM3', kind: 'number', label: '物体密度 ρ_物', unit: 'kg/m³', min: 200, max: 4000, step: 50, defaultValue: 2500 },
    { key: 'objectVolumeCm3', kind: 'number', label: '物体体积 V', unit: 'cm³', min: 50, max: 1000, step: 50, defaultValue: 100 },
    { key: 'submergedFraction', kind: 'number', label: '浸入比例 V排/V', min: 0, max: 1, step: 0.05, defaultValue: 1 },
    { key: 'depthM', kind: 'number', label: '中心水深 h', unit: 'm', min: 0.05, max: 0.5, step: 0.01, defaultValue: 0.18 },
  ],
  presets: [
    {
      id: 'water-100cm3-submerged',
      name: '1. 水中排液 100 cm³ (F浮 = 0.98 N)',
      description: '标准验收工况：ρ液=1000 kg/m³、V排=100 cm³、g=9.8 m/s²，测力计读数 G - F浮。',
      params: { mode: 'measured', liquidDensityKgM3: 1000, objectDensityKgM3: 2500, objectVolumeCm3: 100, submergedFraction: 1, depthM: 0.18 },
    },
    {
      id: 'deep-submerge-constant-buoyancy',
      name: '2. 深水完全浸没（浮力与深度无关）',
      description: '将完全浸没的物体下放至 0.45 m，排液体积与浮力均严格保持 0.98 N。',
      params: { mode: 'measured', liquidDensityKgM3: 1000, objectDensityKgM3: 2500, objectVolumeCm3: 100, submergedFraction: 1, depthM: 0.45 },
    },
    {
      id: 'wood-block-floating',
      name: '3. 木块自由漂浮 (ρ物 < ρ液)',
      description: 'ρ物=600 kg/m³ 木块在水中自由浮沉，最终 60% 浸没且 F浮 = G。',
      params: { mode: 'free', liquidDensityKgM3: 1000, objectDensityKgM3: 600, objectVolumeCm3: 500, submergedFraction: 0.5, depthM: 0.1 },
    },
    {
      id: 'neutral-suspension',
      name: '4. 悬浮平衡 (ρ物 = ρ液)',
      description: '物体密度等于液体密度时 F浮 = G，可在液体中任意深度悬浮。',
      params: { mode: 'free', liquidDensityKgM3: 1000, objectDensityKgM3: 1000, objectVolumeCm3: 400, submergedFraction: 1, depthM: 0.25 },
    },
  ],
  engine: buoyancyArchimedesEngine,
  defaultView: createSafeDefaultView({ minX: -2.0, maxX: 2.35, minY: -1.35, maxY: 1.52 }),
  layers: [
    { id: 'tank', label: '水槽与深度标尺', defaultVisible: true },
    { id: 'vectors', label: '浮力/重力/拉力矢量', defaultVisible: true },
    { id: 'readout', label: '测力计与排液读数', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'buoyancyN', label: '浮力 F浮', unit: 'N', color: '#38bdf8' },
    { key: 'normalForceN', label: '支持力 F支', unit: 'N', color: '#34d399' },
    { key: 'scaleReadingN', label: '测力计示数', unit: 'N', color: '#fbbf24' },
    { key: 'displacedVolumeCm3', label: '排液体积 V排', unit: 'cm³', color: '#a78bfa' },
  ],
  formatFormulas: (s, p): FormulaDisplayItem[] => {
    const base: FormulaDisplayItem = {
      id: 'archimedes',
      label: '阿基米德原理',
      latex: 'F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}',
      substitutedLatex: `F_{\\text{浮}} = ${p.liquidDensityKgM3.toFixed(0)} \\times 9.8 \\times ${(s.displacedVolumeCm3 * 1e-6).toExponential(2)} = ${s.buoyancyN.toFixed(2)}\\,\\mathrm{N}`,
    };
    if (p.mode === 'free') {
      return [
        base,
        {
          id: 'free-equilibrium',
          label: '自由浮沉受力合成（未挂测力计）',
          latex: '\\Sigma F = F_{\\text{浮}} + F_{\\text{支}} + F_{\\text{阻}} - G',
          substitutedLatex: `F_{\\text{支}} = ${s.normalForceN.toFixed(2)}\\,\\mathrm{N},\\; F_{\\text{阻}} = ${s.dragForceN.toFixed(2)}\\,\\mathrm{N},\\; \\Sigma F = ${s.netForceN.toFixed(2)}\\,\\mathrm{N}`,
        },
      ];
    }
    if (s.isRopeSlack) {
      return [
        base,
        {
          id: 'scale-reading-slack',
          label: '测力计示数（上吊绳已松弛，仅能受拉）',
          latex: 'F_{\\text{示}} = 0\\;(F_{\\text{浮}} > G\\text{ 或高于悬点}),\\; \\Sigma F = F_{\\text{浮}} + F_{\\text{阻}} - G',
          substitutedLatex: `F_{\\text{示}} = 0.00\\,\\mathrm{N},\\; \\Sigma F = ${s.netForceN.toFixed(2)}\\,\\mathrm{N}\\;(\\text{上浮})`,
        },
      ];
    }
    return [
      base,
      {
        id: 'scale-reading',
        label: '测力计示数（绳绷紧平衡，适用 F浮 ≤ G）',
        latex: 'F_{\\text{示}} = G - F_{\\text{浮}}\\quad (F_{\\text{浮}} \\le G)',
        substitutedLatex: `F_{\\text{示}} = ${s.scaleReadingN.toFixed(2)}\\,\\mathrm{N},\\quad V_{\\text{排}} = ${s.displacedVolumeCm3.toFixed(0)}\\,\\mathrm{cm^3}`,
      },
    ];
  },
  getControlHandles: (s, p): ControlHandle[] => {
    if (p.mode !== 'measured') return [];
    const geom = getBuoyancyWorldGeometry(s.y, p.objectVolumeCm3);
    return [
      {
        id: 'depth-handle',
        label: `水深 h=${s.depthM.toFixed(2)} m`,
        position: { x: 0.72, y: geom.blockCenterWorldY },
        handleKind: 'point',
        requiredLayer: 'tank',
        color: '#38bdf8',
        showWhenIdle: false,
        onDrag: (wp) => {
          if (!Number.isFinite(wp.y)) return { depthM: p.depthM };
          const physY = worldYToPhysY(wp.y);
          const depth = Math.max(0.05, Math.min(0.5, Math.round(-physY * 20) / 20));
          return { depthM: depth };
        },
      },
    ];
  },
  getForceVectors: (s, p): ForceVectorItem[] => {
    const vecs: ForceVectorItem[] = [
      { id: 'fb', label: 'F浮', origin: { x: 0, y: s.y }, force: { x: 0, y: s.buoyancyN }, color: '#38bdf8', unit: 'N' },
      { id: 'mg', label: 'G', origin: { x: 0, y: s.y }, force: { x: 0, y: -s.weightN }, color: '#fbbf24', unit: 'N' },
    ];
    if (p.mode === 'measured' && !s.isRopeSlack && s.scaleReadingN > 1e-6) {
      vecs.push({ id: 'scale', label: 'F示', origin: { x: 0, y: s.y }, force: { x: 0, y: s.scaleReadingN }, color: '#a78bfa', unit: 'N' });
    }
    if (s.normalForceN > 1e-6) {
      vecs.push({ id: 'fn', label: 'F支', origin: { x: 0, y: s.y }, force: { x: 0, y: s.normalForceN }, color: '#34d399', unit: 'N' });
    }
    if (Math.abs(s.dragForceN) > 1e-6) {
      vecs.push({ id: 'fd', label: 'F阻', origin: { x: 0, y: s.y }, force: { x: 0, y: s.dragForceN }, color: '#fb7185', unit: 'N' });
    }
    return vecs;
  },
  exportDiagramIR: (s, p): DiagramIR => {
    const g = getBuoyancyWorldGeometry(s.y, p.objectVolumeCm3);
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2, maxX: 2.35, minY: -1.35, maxY: 1.55 },
      title: '阿基米德浮力与排水实验',
      primitives: [
        { kind: 'line', x1: -TANK_HALF_W_WORLD, y1: TANK_BOTTOM_WORLD_Y, x2: TANK_HALF_W_WORLD, y2: TANK_BOTTOM_WORLD_Y },
        { kind: 'line', x1: -TANK_HALF_W_WORLD, y1: TANK_TOP_WORLD_Y, x2: -TANK_HALF_W_WORLD, y2: TANK_BOTTOM_WORLD_Y },
        { kind: 'line', x1: TANK_HALF_W_WORLD, y1: TANK_TOP_WORLD_Y, x2: TANK_HALF_W_WORLD, y2: TANK_BOTTOM_WORLD_Y },
        { kind: 'line', x1: -TANK_HALF_W_WORLD, y1: g.surfY, x2: TANK_HALF_W_WORLD, y2: g.surfY, dashed: true },
        { kind: 'block', cx: 0, cy: g.blockCenterWorldY, width: g.blockSideWorld, height: g.blockSideWorld, label: `${p.objectVolumeCm3}cm³` },
        { kind: 'text', x: TANK_HALF_W_WORLD + 0.16, y: g.surfY, text: `F浮=${s.buoyancyN.toFixed(2)}N`, align: 'start' },
        { kind: 'text', x: TANK_HALF_W_WORLD + 0.16, y: g.surfY - 0.25, text: `V排=${s.displacedVolumeCm3.toFixed(0)}cm³`, align: 'start' },
      ],
    };
  },
  renderCanvas: (ctx, s, p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';

    // Single uniform world geometry (identical scale for tank depth, water surface, block center & side)
    const geom = getBuoyancyWorldGeometry(s.y, p.objectVolumeCm3);
    const tankTL = worldToScreen(geom.tankLeftX, geom.tankTopY, vp);
    const tankBR = worldToScreen(geom.tankRightX, geom.tankBottomY, vp);
    const surfL = worldToScreen(geom.tankLeftX + 0.02, geom.surfY, vp);
    const surfR = worldToScreen(geom.tankRightX - 0.02, geom.surfY, vp);

    if (activeLayers.has('tank')) {
      // Water body (overflow tank with constant crest y = 0)
      const wg = ctx.createLinearGradient(0, surfL.y, 0, tankBR.y);
      wg.addColorStop(0, paper ? 'rgba(14,165,233,0.28)' : 'rgba(56,189,248,0.26)');
      wg.addColorStop(1, paper ? 'rgba(2,132,199,0.45)' : 'rgba(2,132,199,0.42)');
      ctx.fillStyle = wg;
      ctx.fillRect(surfL.x, surfL.y, surfR.x - surfL.x, tankBR.y - surfL.y);
      ctx.strokeStyle = paper ? '#0284c7' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(surfL.x, surfL.y);
      ctx.lineTo(surfR.x, surfR.y);
      ctx.stroke();

      // Physical depth ruler ticks along inner left wall (0 to -0.6 m)
      ctx.strokeStyle = paper ? 'rgba(15,23,42,0.45)' : 'rgba(226,232,240,0.45)';
      ctx.fillStyle = muted;
      ctx.lineWidth = 1.2;
      ctx.font = labFont(10, vp, 500);
      ctx.textAlign = 'right';
      for (let d = 0; d <= TANK_DEPTH_M + 1e-6; d += 0.2) {
        const tp = worldToScreen(geom.tankLeftX, physYToWorldY(-d), vp);
        ctx.beginPath();
        ctx.moveTo(tp.x, tp.y);
        ctx.lineTo(tp.x + 10, tp.y);
        ctx.stroke();
        ctx.fillText(d === 0 ? '0 m' : `-${d.toFixed(1)}`, tp.x - 6, tp.y + 3);
      }

      // Tank walls
      ctx.strokeStyle = paper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tankTL.x, tankTL.y);
      ctx.lineTo(tankTL.x, tankBR.y);
      ctx.lineTo(tankBR.x, tankBR.y);
      ctx.lineTo(tankBR.x, tankTL.y);
      ctx.stroke();
    }

    const blockTL = worldToScreen(-geom.blockHalfWorld, geom.blockTopWorldY, vp);
    const blockBR = worldToScreen(geom.blockHalfWorld, geom.blockBottomWorldY, vp);
    const blockCenter = worldToScreen(0, geom.blockCenterWorldY, vp);
    const blockW = Math.max(2, blockBR.x - blockTL.x);
    const blockH = Math.max(2, blockBR.y - blockTL.y);

    // Upper spring scale & rope (taut straight line vs slack curve)
    if (p.mode === 'measured') {
      const anchor = worldToScreen(0, geom.scaleAnchorY, vp);
      const scaleBot = worldToScreen(0, geom.scaleBodyBottomY, vp);
      drawHelicalSpring(ctx, anchor.x, anchor.y, scaleBot.y, 8, 8, paper, s.isRopeSlack ? '#fb7185' : '#38bdf8');
      ctx.fillStyle = paper ? '#e2e8f0' : '#1e293b';
      ctx.strokeStyle = s.isRopeSlack ? '#fb7185' : (paper ? '#0f172a' : '#38bdf8');
      ctx.lineWidth = 1.6;
      ctx.fillRect(scaleBot.x - 46, scaleBot.y - 18, 92, 24);
      ctx.strokeRect(scaleBot.x - 46, scaleBot.y - 18, 92, 24);
      ctx.fillStyle = ink;
      ctx.font = labFont(11, vp, 700);
      ctx.textAlign = 'center';
      ctx.fillText(s.isRopeSlack ? 'F示=0 (松弛)' : `F示=${s.scaleReadingN.toFixed(2)} N`, scaleBot.x, scaleBot.y - 2);

      // Draw rope down to block top
      ctx.strokeStyle = s.isRopeSlack ? '#fb7185' : muted;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (s.isRopeSlack) {
        ctx.setLineDash([4, 3]);
        const midY = (scaleBot.y + 6 + blockTL.y) * 0.5;
        ctx.moveTo(scaleBot.x, scaleBot.y + 6);
        ctx.bezierCurveTo(scaleBot.x - 24, midY - 12, scaleBot.x + 24, midY + 12, blockCenter.x, blockTL.y);
      } else {
        ctx.moveTo(scaleBot.x, scaleBot.y + 6);
        ctx.lineTo(blockCenter.x, blockTL.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Object block drawn strictly from uniform world bounds (blockTL -> blockBR)
    ctx.fillStyle = p.objectDensityKgM3 < p.liquidDensityKgM3 ? '#d97706' : '#64748b';
    ctx.strokeStyle = paper ? '#0f172a' : '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.fillRect(blockTL.x, blockTL.y, blockW, blockH);
    ctx.strokeRect(blockTL.x, blockTL.y, blockW, blockH);

    // Volume label: inside if block >= 54px wide, otherwise cleanly outside without colliding with F浮/F支
    ctx.font = labFont(11, vp, 700);
    if (blockW >= 54 && blockH >= 30) {
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(`${p.objectVolumeCm3.toFixed(0)} cm³`, blockCenter.x, blockCenter.y + 4);
    } else {
      ctx.fillStyle = ink;
      if (s.atBottom) {
        ctx.textAlign = 'left';
        ctx.fillText(`${p.objectVolumeCm3.toFixed(0)} cm³`, blockBR.x + 8, blockTL.y - 6);
      } else {
        // Place small-block volume text cleanly below-left of block so it never collides with G=.. on the right
        ctx.textAlign = 'right';
        ctx.fillText(`${p.objectVolumeCm3.toFixed(0)} cm³`, blockTL.x - 10, Math.min(tankBR.y - 6, blockBR.y + 12));
      }
    }

    if (activeLayers.has('vectors')) {
      const fScale = 36 / Math.max(1, Math.max(s.buoyancyN, s.weightN, s.normalForceN) * 0.65);
      if (s.buoyancyN > 0.01) {
        const len = Math.max(22, Math.min(96, s.buoyancyN * fScale));
        drawCrispVector(ctx, blockTL.x - 20, blockCenter.y, blockTL.x - 20, blockCenter.y - len, '#38bdf8', `F浮=${s.buoyancyN.toFixed(2)} N`, paper, vp);
      }
      if (s.normalForceN > 0.005) {
        const nlen = Math.max(22, Math.min(90, s.normalForceN * fScale));
        // Anchor F支 well right of G arrow so neither block nor G label overlaps
        drawCrispVector(ctx, blockBR.x + 76, blockBR.y, blockBR.x + 76, blockBR.y - nlen, '#34d399', `F支=${s.normalForceN.toFixed(2)} N`, paper, vp, 14);
      }
      if (Math.abs(s.dragForceN) > 0.01) {
        const dlen = Math.max(16, Math.min(72, Math.abs(s.dragForceN) * fScale));
        const dir = s.dragForceN >= 0 ? -1 : 1;
        drawCrispVector(ctx, blockTL.x - 46, blockCenter.y, blockTL.x - 46, blockCenter.y + dir * dlen, '#fb7185', `F阻=${s.dragForceN.toFixed(2)} N`, paper, vp);
      }
      const glen = Math.max(22, Math.min(96, s.weightN * fScale));
      drawCrispVector(ctx, blockBR.x + 18, blockCenter.y, blockBR.x + 18, blockCenter.y + glen, '#fbbf24', `G=${s.weightN.toFixed(2)} N`, paper, vp, 16);
    }

    if (activeLayers.has('readout')) {
      const rx = tankBR.x + 18;
      const ry = surfL.y + 18;
      ctx.textAlign = 'left';
      ctx.fillStyle = ink;
      ctx.font = labFont(13, vp, 700);
      const status =
        s.atBottom && s.normalForceN > 0
          ? '触底静止 (F浮 + F支 = G)'
          : p.mode === 'measured' && s.isRopeSlack
            ? s.netForceN > 0.005
              ? '绳松弛：F浮 > G，向上浮起'
              : '绳松弛：漂浮平衡 (F浮 = G)'
            : s.regime === 1
              ? '漂浮倾向 (ρ物<ρ液)'
              : s.regime === -1
                ? '下沉倾向 (ρ物>ρ液)'
                : '悬浮平衡 (ρ物=ρ液)';
      ctx.fillText(`浮力 F浮 = ${s.buoyancyN.toFixed(2)} N`, rx, ry);
      ctx.fillText(`排液 V排 = ${s.displacedVolumeCm3.toFixed(0)} cm³`, rx, ry + 24);
      ctx.fillText(`重力 G = ${s.weightN.toFixed(2)} N`, rx, ry + 48);
      ctx.fillStyle = muted;
      ctx.font = labFont(12, vp, 500);
      if (p.mode === 'free') {
        ctx.fillText(`支持力 F支 = ${s.normalForceN.toFixed(2)} N · 合力 ΣF = ${s.netForceN.toFixed(2)} N`, rx, ry + 74);
        ctx.fillText('自由浮沉模式（未挂测力计）', rx, ry + 98);
        ctx.fillText(status, rx, ry + 122);
      } else {
        ctx.fillText(`中心水深 h = ${s.depthM.toFixed(2)} m · 合力 ΣF = ${s.netForceN.toFixed(2)} N`, rx, ry + 74);
        ctx.fillText(status, rx, ry + 98);
        ctx.fillText(`物体边长 ${(geom.blockSideM * 100).toFixed(1)} cm · 浸入 ${(s.submergedFraction * 100).toFixed(0)}%`, rx, ry + 122);
      }
    }
  },
};

export default juniorBuoyancyPlugin;
