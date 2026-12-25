/**
 * 2025 修订版普通高中物理课程标准四大核心素养标签
 */
export type CurriculumTag = '物理观念' | '科学思维' | '科学探究' | '科学态度与责任';

/**
 * 教学难度分级
 */
export type DifficultyLevel = '基础新授' | '高三一轮' | '压轴专题';

/**
 * 仿真参数允许的原始值类型
 */
export type ParamValue = number | boolean | string;

/**
 * 仿真参数对象约束
 */
export type ParamRecord = Record<string, ParamValue>;

/**
 * 数值参数声明（滑块/步进输入）
 */
export interface NumberParamSpec<K extends string = string> {
  key: K;
  kind: 'number';
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  description?: string;
}

/**
 * 开关参数声明
 */
export interface BooleanParamSpec<K extends string = string> {
  key: K;
  kind: 'boolean';
  label: string;
  defaultValue: boolean;
  description?: string;
}

/**
 * 枚举选项定义
 */
export interface SelectOption<TVal extends string = string> {
  label: string;
  value: TVal;
}

/**
 * 枚举参数声明
 */
export interface SelectParamSpec<K extends string = string, TVal extends string = string> {
  key: K;
  kind: 'select';
  label: string;
  options: readonly SelectOption<TVal>[];
  defaultValue: TVal;
  /** Opt-in editable string with preset suggestions. The model validates its domain. */
  customTextMaxLength?: number;
  description?: string;
}

/**
 * 类型擦除态通用参数声明联合（供壳层遍历渲染控件使用）
 */
export type AnyParamFieldSpec =
  | NumberParamSpec<string>
  | BooleanParamSpec<string>
  | SelectParamSpec<string, string>;

/**
 * 单条参数声明的强类型映射联合
 */
export type ParamFieldSpec<TParams extends ParamRecord> = {
  [K in keyof TParams & string]: string extends K
    ? never
    : Exclude<TParams[K], undefined> extends number
      ? NumberParamSpec<K>
      : Exclude<TParams[K], undefined> extends boolean
        ? BooleanParamSpec<K>
        : Exclude<TParams[K], undefined> extends string
          ? SelectParamSpec<K, Exclude<TParams[K], undefined>>
          : never;
}[keyof TParams & string];

/**
 * 课堂预设剧本
 */
export interface PresetSpec<TParams extends ParamRecord> {
  id: string;
  name: string;
  description: string;
  params: Partial<TParams>;
  visibleLayers?: string[];
  curriculumNotes?: string;
}

/**
 * 可叠加图层定义
 */
export interface LayerSpec {
  id: string;
  label: string;
  defaultVisible: boolean;
}

/**
 * uPlot 实时示波器通道定义
 */
export interface TelemetryChannelSpec {
  key: string;
  label: string;
  unit: string;
  color: string;
}

/**
 * 主画布视口与坐标映射信息
 */
export interface Viewport {
  /** True when the host paints and supports the plugin's interactive Canvas handles. */
  canvasControlHandles?: boolean;
  /** Optional presentation palette, never a physics-engine parameter. */
  theme?: 'chalkboard' | 'projector';
  /** Optional observation-frame identity for plugins with frame-dependent history. */
  observationFrameId?: string;
  /** Exact ordinary Ground teaching host for the forced-pendulum theory card. Presentation only. */
  m11ForcedGroundTheoryCard?: boolean;
  /** Fit-computed screen slot for the linear theory card in exact stock Story4. */
  m11ForcedStoryTheoryCard?: { x: number; y: number; scale: number };
  /** Optional real Canvas CSS-pixel horizontal data-chart lane. Independent axes; no physics or apparatus transforms. */
  referenceChartLane?: { left: number; right: number };
  /** Host-reserved screen-space region for readouts; never affects physical coordinates. */
  presentationReadoutArea?: { left: number; right: number; top: number };
  /** Canvas-local CSS pixel rectangles occupied by visible host controls. Presentation only. */
  backgroundSymbolOcclusions?: readonly { left: number; right: number; top: number; bottom: number }[];
  /** Canvas-local CSS pixel rectangles occupied by visible floating overlays (e.g. experiment task banner, presentation title/formula). Presentation only. */
  overlayOcclusions?: readonly { left: number; right: number; top: number; bottom: number }[];
  /** Canvas-local CSS pixel boxes of host annotations, for opt-in label placement only. */
  hostLabelObstacles?: readonly { x: number; y: number; width: number; height: number }[];
  /** Optional host font for B4's Canvas engine status; independent of physical subject labels. */
  b4StatusFontFamily?: string;
  /** Optional standalone-only B4 Canvas body/speed font, set once the embedded face is loaded. */
  b4SubjectFontFamily?: string;
  width: number;
  height: number;
  dpr: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * 物理临界事件（由精确事件定位器捕获并供壳层钉点标注）
 */
export interface PhysicsEvent {
  id: string;
  time: number;
  label: string;
  position?: {
    x: number;
    y: number;
    z?: number;
  };
  metrics?: Record<string, number>;
}

/**
 * 物理守恒律与解析校验报告
 */
export interface InvariantReport {
  name: string;
  measuredError: number;
  tolerance: number;
  passed: boolean;
  unit?: string;
}

/**
 * 物理状态最小时间基线
 */
export interface TimedPhysicsState {
  t: number;
}

/**
 * 物理步进返回契约（含下一状态与本步内捕获到的全部临界事件）
 */
export interface StepResult<TState> {
  nextState: TState;
  events: PhysicsEvent[];
  /** Actual simulated time, in [0, requested dt]. Defaults to requested dt. */
  advancedTime?: number;
  /** Terminal physical event: preserve the last pre-event state and pause. */
  halt?: boolean;
}

/**
 * 纯物理内核接口（零 DOM / Canvas / React 依赖）
 */
export interface SimulationEngine<TParams extends ParamRecord, TState> {
  createInitialState: (params: TParams) => TState;
  step: (state: TState, params: TParams, dt: number) => StepResult<TState>;
  /** Release external resources owned by this state; value snapshots remain readable. */
  disposeState?: (state:TState)=>void;
  computeObservables: (state: TState, params: TParams) => Record<string, number>;
  checkInvariants?: (state: TState, initial: TState, params: TParams) => InvariantReport[];
}

/**
 * 模型教学元数据
 */
export interface SimulationMeta {
  id: string;
  title: string;
  textbookRef: string;
  curriculumTags: readonly CurriculumTag[];
  difficulty: DifficultyLevel;
  version: string;
}

/**
 * 动态公式卡片（供教室外壳 KaTeX 面板展示）
 */
export interface FormulaDisplayItem {
  id: string;
  label: string;
  latex: string;
  substitutedLatex?: string;
}

/**
 * 画布直操控制手柄（在工作台拖拽更新仿真参数，保持与左侧滑块双向同步）
 */
export interface ControlHandle {
  id: string;
  label: string;
  /** 世界坐标系手柄锚点 */
  position: { x: number; y: number };
  handleKind: 'point' | 'vector' | 'angle' | 'radius';
  /** Optional actual world-space object segment, in addition to its anchor. */
  hitSegment?: { from: { x: number; y: number }; to: { x: number; y: number } };
  /** For overlapping sibling anchors only, select the nearest CSS-pixel anchor instead of array order. */
  nearestAnchorGroup?: string;
  /** Hidden physical layer must not leave an invisible interaction target. */
  requiredLayer?: string;
  /** A compact idle marker can rely on an existing diagram label; hover still reveals the value. */
  showLabelWhenIdle?: boolean;
  /** 默认为真；已有场景符号充当手柄时可隐藏静止态标记。 */
  showWhenIdle?: boolean;
  /** 矢量或角度手柄的基准原点（用于绘制牵引虚线与计算夹角） */
  origin?: { x: number; y: number };
  /** 可选矢量显示（若为空则使用 position - origin） */
  color?: string;
  onDrag: (worldPos: { x: number; y: number }) => Record<string, ParamValue>;
}

/**
 * Use at the point where a typed numeric consumer reads a heterogeneous
 * ControlHandle edit. Never turn a missing key, string, boolean, accessor,
 * or non-finite number into a physical reading (not even a default value).
 */
export function readControlNumber(edit: Readonly<ParamRecord>, key: string): number {
  const field = Object.getOwnPropertyDescriptor(edit, key);
  const raw: unknown = field?.value;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    throw new TypeError('Expected an own finite numeric control value: ' + key);
  }
  return raw;
}

/** A direct edit is one undo step. Reject the whole change before applying
 * another field if its numeric members fail the same strict contract. */
export function checkedControlEdits(
  edit: Readonly<ParamRecord>,
  schema: readonly { readonly key: string; readonly kind: string }[]
): ParamRecord | null {
  const checked: ParamRecord = {};
  for (const field of schema) {
    if (!Object.prototype.hasOwnProperty.call(edit, field.key)) continue;
    if (field.kind === 'number') {
      try { checked[field.key] = readControlNumber(edit, field.key); }
      catch (error) { if (error instanceof TypeError) return null; throw error; }
    } else {
      const raw: unknown = Object.getOwnPropertyDescriptor(edit, field.key)?.value;
      if (typeof raw !== (field.kind === 'boolean' ? 'boolean' : 'string')) return null;
      if (typeof raw === 'boolean' || typeof raw === 'string') checked[field.key] = raw;
    }
  }
  return checked;
}

/**
 * Auto-FBD 受力矢量项（供外壳统一绘制箭头、正交分解虚线与碰撞排斥标签）
 */
export interface ForceVectorItem {
  id: string;
  label: string;
  origin: { x: number; y: number };
  force: { x: number; y: number };
  color?: string;
  category?: 'gravity' | 'normal' | 'friction' | 'tension' | 'electric' | 'magnetic' | 'net' | 'other';
  unit?: string;
}

/**
 * 随动参考系声明（惯性参考系变换 v' = v - v_ref, r' = r - r_ref）
 */
export interface ReferenceFrameSpec<TParams extends ParamRecord = ParamRecord, TState = unknown> {
  id: string;
  label: string;
  description?: string;
  getOrigin: (state: TState, params: TParams, activeLayers?: ReadonlySet<string>) => { x: number; y: number };
  getVelocity?: (state: TState, params: TParams, activeLayers?: ReadonlySet<string>) => { x: number; y: number };
}

/**
 * 黑白打印级试卷矢量配图中间表示 (DiagramIR)
 */
export type DiagramPrimitive =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; dashed?: boolean; strokeWidth?: number }
  | { kind: 'arrow'; x1: number; y1: number; x2: number; y2: number; label?: string; dashed?: boolean; svgLabelFontSize?: number }
  | { kind: 'circle'; cx: number; cy: number; r: number; fill?: boolean; dashed?: boolean }
  | { kind: 'arc'; cx: number; cy: number; r: number; startAngle: number; endAngle: number; dashed?: boolean }
  | { kind: 'arcAngle'; cx: number; cy: number; r: number; startAngle: number; endAngle: number; label?: string; dashed?: boolean }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; hatch?: boolean; dashed?: boolean }
  | { kind: 'hatchedGround'; x1: number; y1: number; x2: number; y2: number; depth?: number }
  | { kind: 'spring'; x1: number; y1: number; x2: number; y2: number; coils?: number; amplitude?: number }
  | { kind: 'block'; cx: number; cy: number; width: number; height: number; angleDeg?: number; label?: string; svgLabelFontSize?: number }
  | { kind: 'polyline'; points: readonly { x: number; y: number }[]; dashed?: boolean; closed?: boolean }
  | { kind: 'trajectory'; points: readonly { x: number; y: number }[]; dashed?: boolean; strokeWidth?: number }
  | { kind: 'text'; x: number; y: number; text: string; align?: 'start' | 'middle' | 'end'; /** Optional SVG/PNG print font in SVG user units; legacy text defaults to 12. */ svgFontSize?: number }
  | { kind: 'mathLabel'; x: number; y: number; text: string; align?: 'start' | 'middle' | 'end'; fontSize?: number }
  | { kind: 'fieldSymbol'; x: number; y: number; symbol: 'cross' | 'dot' }
  | { kind: 'fieldMarker'; x: number; y: number; symbol: 'cross' | 'dot' | 'plus' | 'minus'; radius?: number }
  | {
      kind: 'circuitElement';
      element: 'resistor' | 'capacitor' | 'battery' | 'ammeter' | 'voltmeter' | 'lamp' | 'diode' | 'switch';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      label?: string;
    };

export interface DiagramExportOptions {
  showVelocityVectors?: boolean;
  showTrajectory?: boolean;
  showForceLabels?: boolean;
  monochrome?: boolean;
}

export interface DiagramIR {
  width: number;
  height: number;
  viewBox: { minX: number; minY: number; maxX: number; maxY: number };
  title: string;
  primitives: readonly DiagramPrimitive[];
  metadata?: Record<string, string>;
}

/**
 * 可序列化教学场景描述 (SceneDSL)
 */
export interface SceneDSL {
  schemaVersion: '2.0';
  modelId: string;
  presetId?: string;
  title?: string;
  params: ParamRecord;
  visibleLayers?: string[];
  activeFrameId?: string;
  notes?: string;
}

/**
 * Three.js 原生命令式挂载句柄（严禁依赖 R3F，必须支持无泄漏 dispose）
 */
export interface ThreeSceneBridge<TParams extends ParamRecord = ParamRecord, TState = unknown> {
  sync: (state: TState, params: TParams, activeLayers: ReadonlySet<string>) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

/**
 * 运行中物理动作声明（在不重置物理时钟与前段历史的前提下施加瞬时物理事件）
 */
export interface RuntimeActionSpec {
  id: string;
  label: string;
  variant?: 'default' | 'danger' | 'primary';
  description?: string;
}

/**
 * 参数更新来源，用于区分用户编辑（可由支持保持测量记录的模型复用状态）与预设/复位/切课
 */
export type ParamEditSource =
  | 'edit'
  | 'undo'
  | 'redo'
  | 'live-formula'
  | 'preset'
  | 'load'
  | 'reset'
  | 'story';

export interface ParamEditMeta {
  readonly modelId: string;
  readonly resetNonce: number;
  readonly source: ParamEditSource;
  readonly changedKeys: readonly string[];
}

export type ParamEditDispatchResult<TState> =
  | { readonly mode: 'reuse'; readonly nextState: TState }
  | { readonly mode: 'reset' };

export interface ScopedActionCommand {
  readonly id: string;
  readonly nonce: number;
  readonly modelId?: string;
  readonly epoch?: number;
}

export function isEditableParamSource(source: ParamEditSource): boolean {
  return source === 'edit' || source === 'undo' || source === 'redo' || source === 'live-formula';
}

export function computeChangedParamKeys(
  prev: Readonly<ParamRecord>,
  next: Readonly<ParamRecord>,
  schema: readonly AnyParamFieldSpec[]
): string[] {
  const changed: string[] = [];
  for (const field of schema) {
    if (prev[field.key] !== next[field.key]) {
      changed.push(field.key);
    }
  }
  return changed;
}

export function dispatchParamEdit<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>,
  currentState: TState | null,
  prevParams: TParams | null,
  nextParams: TParams,
  changedKeys: readonly string[],
  source: ParamEditSource
): ParamEditDispatchResult<TState> {
  if (
    currentState === null ||
    prevParams === null ||
    changedKeys.length === 0 ||
    !isEditableParamSource(source) ||
    typeof plugin.applyParamEdit !== 'function'
  ) {
    return { mode: 'reset' };
  }
  return plugin.applyParamEdit(currentState, prevParams, nextParams, changedKeys);
}

/**
 * PhysForge 统一仿真插件契约（V1.0 基线）
 */
export interface SimulationPlugin<TParams extends ParamRecord, TState> {
  meta: SimulationMeta;
  paramSchema: readonly (string extends keyof TParams ? AnyParamFieldSpec : ParamFieldSpec<TParams>)[];
  presets: readonly PresetSpec<TParams>[];
  engine: SimulationEngine<TParams, TState>;
  /** 可选：运行中可施加的物理动作（如剪断轻绳、闭合开关等） */
  actions?: readonly RuntimeActionSpec[];
  /** 可选：在当前物理时刻施加动作并返回连续新状态与事件（禁止重置 state.t） */
  applyAction?: (
    state: TState,
    params: TParams,
    actionId: string
  ) => { nextState: TState; events: PhysicsEvent[]; handled: boolean };
  /** 可选：参数编辑时决定复用现有测量状态或显式重建（仅在用户编辑/撤销/重做/活公式时触发） */
  applyParamEdit?: (
    state: TState,
    prevParams: TParams,
    nextParams: TParams,
    changedKeys: readonly string[]
  ) => ParamEditDispatchResult<TState>;
  /** A steady apparatus can be edited but a playhead would be misleading.
   * This presentation lock does NOT certify a zero-step engine or relax the
   * separate headless timeSemantics contract. Re-read on every parameter set. */
  classroomStatic?: (params:TParams)=>boolean;
  /** Explicit opt-in for static analytic comparisons; omitted means time-evolving. */
  timeSemantics?: 'static-analytic' | ((params:TParams)=>'static-analytic'|'evolving');
  layers: readonly LayerSpec[];
  telemetryChannels: readonly TelemetryChannelSpec[];
  /** Mode-only presentation override; persisted parameter schema remains authoritative. */
  getParamFields?: (params:TParams)=>readonly AnyParamFieldSpec[];
  getTelemetryChannels?: (params:TParams)=>readonly TelemetryChannelSpec[];
  renderCanvas: (
    ctx: CanvasRenderingContext2D,
    state: TState,
    params: TParams,
    viewport: Viewport,
    activeLayers: ReadonlySet<string>
  ) => void;
  formatFormulas?: (state: TState, params: TParams) => FormulaDisplayItem[];
}

/**
 * PhysForge V2.0 仿真插件扩展契约（100% 向后兼容 V1.0 插件）
 */
export interface PluginDefaultViewSpec<TParams extends ParamRecord = ParamRecord> {
  /** Opt-in minimum absolute zoom for models using large physical world coordinates. */
  minScale?: number;
  /** Relative scale against the standard 0.24 * min(W, H) world mapping. */
  scale?: number | ((params: TParams, viewport: { width: number; height: number }) => number);
  /** Pixel offset as a fraction of viewport width from the standard 0.45W origin. */
  offsetRatioX?: number | ((params: TParams, viewport: { width: number; height: number }) => number);
  /** Pixel offset as a fraction of viewport height from the standard 0.50H origin. */
  offsetRatioY?: number | ((params: TParams, viewport: { width: number; height: number }) => number);
}

/** Explicit numeric or discrete inputs at a visible apparatus anchor (world coordinates).
 * Group controls edit initial conditions only; their values are never inferred from geometry. */
export interface DirectScalarGroup {
  readonly id: string;
  readonly label: string;
  readonly keys: readonly string[];
  readonly position: { readonly x: number; readonly y: number };
  readonly requiredLayer: string;
  /** Optional pre-measured host-local CSS pixel lane, never a change to physical position. */
  readonly ownerLane?: {readonly x:number;readonly y:number;readonly top:number;readonly bottom:number;readonly editorWidth?:number};
}

export interface DirectScalarPixelRect {
  readonly left: number; readonly top: number; readonly right: number; readonly bottom: number;
}

/** Host identity and current canvas-local CSS-pixel geometry for opt-in owners. */
export interface DirectScalarLayoutContext {
  readonly host: 'file-origin' | 'web';
  /** Provided only for current manual owner layout. Clip excludes overflow and browser chrome.
   * Occupied combines host chrome and conservative hit areas of other model handles. */
  readonly ownerViewport?: {
    readonly clip: DirectScalarPixelRect;
    readonly occupied: readonly DirectScalarPixelRect[];
  };
}

export interface SimulationPluginV2<TParams extends ParamRecord = ParamRecord, TState = unknown>
  extends SimulationPlugin<TParams, TState> {
  defaultView?: PluginDefaultViewSpec<TParams>;
  renderMode?: 'canvas2d' | 'three3d' | 'hybrid';
  getDirectScalarGroups?: (params: TParams, viewport?: Viewport, layoutContext?: DirectScalarLayoutContext) => readonly DirectScalarGroup[];
  /** Optional view-only adapter loaded with the opt-in plugin, not the startup application. */
  getManualDirectScalarLayout?: (params:TParams, viewport:Viewport, canvas:HTMLCanvasElement,
    host:DirectScalarLayoutContext['host'], handles:readonly ControlHandle[], right?:number) => DirectScalarLayoutContext|undefined;
  getControlHandles?: (state: TState, params: TParams, viewport?: Viewport) => ControlHandle[];
  getForceVectors?: (state: TState, params: TParams, activeLayers?: ReadonlySet<string>) => ForceVectorItem[];
  referenceFrames?: readonly ReferenceFrameSpec<TParams, TState>[];
  sceneSerializer?: {
    exportScene: (state: TState, params: TParams) => SceneDSL;
    importScene: (dsl: SceneDSL) => Partial<TParams>;
  };
  exportDiagramIR?: (state: TState, params: TParams, options?: DiagramExportOptions) => DiagramIR;
  mountThreeScene?: (container: HTMLElement) => ThreeSceneBridge<TParams, TState>;
}

/**
 * 判断插件实例是否声明了任意 V2 交互或导出能力
 */
export function isSimulationPluginV2<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): plugin is SimulationPluginV2<TParams, TState> {
  const candidate = plugin as SimulationPluginV2<TParams, TState>;
  return (
    typeof candidate.getControlHandles === 'function' ||
    typeof candidate.getDirectScalarGroups === 'function' ||
    typeof candidate.getForceVectors === 'function' ||
    Array.isArray(candidate.referenceFrames) ||
    typeof candidate.sceneSerializer === 'object' ||
    typeof candidate.exportDiagramIR === 'function' ||
    typeof candidate.mountThreeScene === 'function' ||
    candidate.defaultView !== undefined ||
    candidate.renderMode === 'three3d' ||
    candidate.renderMode === 'hybrid'
  );
}

/**
 * 对数值进行闭区间钳位
 */
function clampNumber(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * 提取并钳位插件参数，保证缺失字段回退默认值且数值参数在合法范围内、无 NaN/Infinity
 */
export function resolvePluginParams<TParams extends ParamRecord>(
  schema: readonly (string extends keyof TParams ? AnyParamFieldSpec : ParamFieldSpec<TParams>)[],
  overrides?: Partial<NoInfer<TParams>>
): TParams {
  const resolved: Record<string, ParamValue> = {};

  for (const field of schema as readonly AnyParamFieldSpec[]) {
    const rawOverride = overrides?.[field.key];

    if (field.kind === 'number') {
      const candidate =
        typeof rawOverride === 'number' && Number.isFinite(rawOverride)
          ? rawOverride
          : field.defaultValue;
      resolved[field.key] = clampNumber(candidate, field.min, field.max);
      continue;
    }

    if (field.kind === 'boolean') {
      resolved[field.key] = typeof rawOverride === 'boolean' ? rawOverride : field.defaultValue;
      continue;
    }

    // field.kind === 'select'
    const allowedValues = new Set<string>(field.options.map((opt) => opt.value));
    if (typeof rawOverride === 'string' && (field.customTextMaxLength !== undefined || allowedValues.has(rawOverride))) {
      resolved[field.key] = rawOverride;
    } else {
      resolved[field.key] = field.defaultValue;
    }
  }

  return resolved as TParams;
}

/**
 * 注册并校验仿真插件定义的结构完整性（同时兼容 V1.0 与 V2.0 插件契约）
 */
export function defineSimulationPlugin<TParams extends ParamRecord, TState>(
  plugin: SimulationPluginV2<TParams, TState>
): SimulationPluginV2<TParams, TState> {
  if (!plugin.meta.id.trim()) {
    throw new Error('SimulationPlugin meta.id must be a non-empty string.');
  }
  if (plugin.meta.curriculumTags.length === 0) {
    throw new Error(`SimulationPlugin "${plugin.meta.id}" must declare at least one curriculumTag.`);
  }

  const seenParamKeys = new Set<string>();
  for (const field of plugin.paramSchema as readonly AnyParamFieldSpec[]) {
    if (seenParamKeys.has(field.key)) {
      throw new Error(`Duplicate paramSchema key "${field.key}" in plugin "${plugin.meta.id}".`);
    }
    seenParamKeys.add(field.key);

    if (field.kind === 'number') {
      if (!Number.isFinite(field.min) || !Number.isFinite(field.max) || field.min > field.max) {
        throw new Error(`Invalid min/max bounds for number param "${field.key}".`);
      }
      if (!Number.isFinite(field.step) || field.step <= 0) {
        throw new Error(`Invalid step (> 0 required) for number param "${field.key}".`);
      }
      if (field.defaultValue < field.min || field.defaultValue > field.max) {
        throw new Error(`Default value out of bounds for number param "${field.key}".`);
      }
    } else if (field.kind === 'select') {
      if (field.options.length === 0) {
        throw new Error(`Select param "${field.key}" must provide at least one option.`);
      }
      const valid = field.options.some((opt) => opt.value === field.defaultValue);
      if (!valid) {
        throw new Error(`Default value "${field.defaultValue}" not in options for "${field.key}".`);
      }
    }
  }

  const seenPresetIds = new Set<string>();
  for (const preset of plugin.presets) {
    if (seenPresetIds.has(preset.id)) {
      throw new Error(`Duplicate preset id "${preset.id}" in plugin "${plugin.meta.id}".`);
    }
    seenPresetIds.add(preset.id);
  }

  const seenLayerIds = new Set<string>();
  for (const layer of plugin.layers) {
    if (seenLayerIds.has(layer.id)) {
      throw new Error(`Duplicate layer id "${layer.id}" in plugin "${plugin.meta.id}".`);
    }
    seenLayerIds.add(layer.id);
  }

  return plugin;
}

export * from './visualKit.js';
export * from './controlHandles.js';

export * from './v3Types.js';
export * from './storyRunner.js';
export * from './physicalTimeline.js';
export * from './intervalMeasure.js';
export * from './paramFormat.js';
export * from './paramControl.js';
export * from './sliceHelpers.js';
