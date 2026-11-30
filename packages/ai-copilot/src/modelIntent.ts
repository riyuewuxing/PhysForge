import {z} from 'zod';
import type {ParamRecord,SceneDSL} from '@physforge/sim-sdk';

export const intentKinds=['horizontal-conveyor','rc-charge','rc-discharge','small-angle-pendulum','photoelectric','two-car-kinematics','incline-projectile-impact','ac-sine-resistive','ac-half-wave-resistive','compton-free-electron','lc-undamped','pendulum-period','pendulum-first-upward','rc-lab-charge','rc-lab-equivalent-charge','rc-lab-discharge','optics-grating-first-order','optics-wedge-spacing','optics-newton-first-dark','ripple-grid-geometry','ripple-si-frequency','ripple-field-clock','cart-force-balance','emf-voltmeter-loading','emf-ammeter-loading','half-bias-exact','synthetic-ticker-tape'] as const;
export type IntentKind=typeof intentKinds[number];
export interface IntentField{
  readonly key:string;readonly label:string;readonly unit:string;readonly min:number;readonly max:number;
  readonly example:number;
}
export interface IntentTemplate{
  readonly title:string;readonly modelId:string;readonly fields:readonly IntentField[];readonly assumptions:readonly string[];
}
const field=(key:string,label:string,unit:string,min:number,max:number,example:number):IntentField=>({key,label,unit,min,max,example});
const rcFields=[field('emf','电源电动势','V',0,24,12),field('internalR','电源内阻','Ω',0,5,1),
  field('r1','电阻','Ω',1,20,9),field('capacitance','电容','F',.01,.5,.05),field('time','目标时刻','s',.001,20,.5)];
const pendulumFields=[field('lengthL','摆长','m',.4,3,1),field('gravityG','重力加速度','m/s²',1.6,20,9.8),field('initialAngleDeg','初始摆角','°',.1,90,60)];
const labC=field('capacitance','电容','F',1e-6,.5,10e-6),labR=field('r1','外接电阻','Ω',1,10000,1000),labT=field('time','目标时刻','s',.001,20,.01);
const visibleWavelength=field('wavelength','入射波长','nm',400,700,589);
const filmIndex=field('refractiveIndex','薄膜折射率','1',1,1.8,1);
const gridSpacing=field('gridSpacing','固定网格步长','m',.05,.05,.05);
const waveSpeed=field('waveSpeed','波速','m/s',.5,2,2);
const emfFields=[field('emf','电源真电动势','V',1.5,12,12),field('internalResistance','电源真内阻','Ω',.2,4,4)];
const acFields=[field('turnsN','线圈匝数','匝',1,30,10),field('magneticB','磁感应强度','T',0,2,.5),
  field('coilAreaS','线圈面积','m²',.05,.5,.2),field('freqHz','旋转频率','Hz',.01,5,2),
  field('loadR','负载电阻','Ω',2,30,10),field('time','目标时刻','s',.001,20,.375)];
export const INTENT_TEMPLATES:Readonly<Record<IntentKind,IntentTemplate>>={
  'horizontal-conveyor':{title:'水平传送带 · 指定时刻',modelId:'mech-block-conveyor',fields:[
    field('massBlock','物块质量','kg',.5,10,2),field('muBlockCarrier','动摩擦因数','1',0,.8,.25),
    field('beltVelocity','传送带速度','m/s',-6,6,4),field('blockInitialV','物块初速度','m/s',-6,8,0),
    field('time','目标时刻','s',.001,20,.25)
  ],assumptions:['水平、无限长、恒速传送带；g=9.8 m/s²；静摩擦系数等于动摩擦系数。','滑动时匀加速，达到共速后保持带速；只验证物块速度与位移。']},
  'rc-charge':{title:'RC 串联充电 · 指定时刻',modelId:'builder-circuit-mna',fields:rcFields,
    assumptions:['理想线性电容和恒定电源；电容初始电压为 0；内阻与 R 串联。']},
  'rc-discharge':{title:'RC 电容放电 · 指定时刻',modelId:'builder-circuit-mna',fields:rcFields.filter(f=>f.key!=='internalR'),
    assumptions:['初始电容电压为录入的电动势数值；断开电源，仅通过 R 放电；电流采用充电正方向。']},
  'small-angle-pendulum':{title:'无阻尼单摆 · 周期事件',modelId:'mech-shm-resonance',fields:[
    field('lengthL','摆长','m',.4,3,1),field('gravityG','重力加速度','m/s²',1.6,20,9.8),
    field('massM','摆球质量','kg',.5,5,1),field('initialAngleDeg','初始摆角','°',.1,10,5)
  ],assumptions:['从静止释放；无阻尼、无驱动；0.1° ≤ θ₀ ≤ 10°。','用有限振幅椭圆积分周期作独立参考，并等待相邻同向过零事件；不是把小角近似冒充精确周期。']},
  'pendulum-period':{title:'非线性无阻尼单摆 · 实测周期',modelId:'mech-shm-resonance',fields:pendulumFields,
    assumptions:['正初角、从静止释放、无阻尼无驱动，0.1° ≤ θ₀ ≤ 90°；采用理想刚性杆单摆。','摆球质量固定为 1 kg，仅用于能量审计，不影响角运动或周期；不声称题干提供了质量。','用完整椭圆积分参考与相邻向上过零实测周期互校。']},
  'pendulum-first-upward':{title:'非线性无阻尼单摆 · 首次向上过零',modelId:'mech-shm-resonance',fields:pendulumFields.map(f=>f.key==='initialAngleDeg'?{...f,example:5}:f),
    assumptions:['从正初角静止释放，无阻尼无驱动；向上穿零定义为 θ=0 且角速度为正，不是首次向下穿零。','质量固定 1 kg，仅用于能量审计；精确参考为 3T/4，其中 T 取完整椭圆积分。']},
  'rc-lab-charge':{title:'RC 实验量程 · 电源内阻与外阻串联充电',modelId:'builder-circuit-mna',
    fields:[field('emf','电源电动势','V',0,24,9),field('internalR','电源内阻','Ω',0,10000,1000),labR,labC,labT],
    assumptions:['理想线性电容，从零电压充电；电源内阻与外阻均明确给出，R总=r+R₁。','支持微法和千欧量程，所有参数归一为 SI 后载入原 B2 引擎。']},
  'rc-lab-equivalent-charge':{title:'RC 实验量程 · 已知总串联电阻充电',modelId:'builder-circuit-mna',
    fields:[field('emf','电源电动势','V',0,24,9),field('totalResistance','总串联电阻','Ω',1,10000,2000),labC,{...labT,example:.02}],
    assumptions:['从零电压充电；总电阻作为一个等效串联电阻，场景 r=0、R₁=R总，仅为等效表示。','不推断实际电源内阻、路端电压或单个元件功率。']},
  'rc-lab-discharge':{title:'RC 实验量程 · 电容初压放电',modelId:'builder-circuit-mna',
    fields:[field('initialCapVoltage','电容初始电压','V',0,24,5),{...labR,example:2000},labC,labT],
    assumptions:['电源断开，电容通过外阻放电；场景的 emf 字段仅存储初始电容电压，源电流必须为零。','以流入电容为电流正方向；不把负放电电流改成绝对值。']},
  'optics-grating-first-order':{title:'夫琅禾费光栅 · 第一主极大',modelId:'optics-wave-interference',
    fields:[{...visibleWavelength,example:500},field('slitWidth','单缝宽度','μm',1,50,50),field('gratingPitch','光栅节距','μm',4,200,200),field('slitCount','相干缝数','1',2,12,4)],
    assumptions:['等宽、等间距、等振幅相干缝，d≥a，传播级次 |sinθ|≤1；q=sinθ。','只验证一级相位同向位置和归一化光强；不是有限距离屏照度，不保证一级未被单缝包络消光。']},
  'optics-wedge-spacing':{title:'平面劈尖 · 理想暗纹间距',modelId:'optics-wave-interference',
    fields:[visibleWavelength,field('wedgeAngle','正楔角','°',.000001,.03,.01),filmIndex],
    assumptions:['平面薄膜、近法线、等幅反射、相对半波损失 π；不含凹凸缺陷。','零楔角没有有限周期条纹间距。']},
  'optics-newton-first-dark':{title:'牛顿环 · 第一正半径暗环',modelId:'optics-wave-interference',
    fields:[visibleWavelength,field('lensRadius','曲率半径','m',.5,5,2),filmIndex],
    assumptions:['近法线反射、相对半波损失 π、中心接触；第一正暗环 h=λ/(2n)，采用球面精确弓高。','空气膜 n=1 也须核对，不把近轴近似写成严格恒等式。']},
  'ripple-grid-geometry':{title:'W02 双缝 · 网格几何与入射频率',modelId:'wave-2d-ripple-fdtd',
    fields:[field('wavelengthCells','波长网格数','1',6,20,10),gridSpacing,waveSpeed,field('slitSeparationCells','双缝中心距网格数','1',14,52,30)],
    assumptions:['固定 DX=0.05 m，屏与障碍相距 110 格；只校验初态几何、入射波长和频率。','开口宽 5 格与振幅 1 是演示设置，不是题干测得值；不认证屏强度或远场峰。']},
  'ripple-si-frequency':{title:'W02 入射波 · SI 波长与频率',modelId:'wave-2d-ripple-fdtd',
    fields:[field('wavelength','SI 波长','m',.3,1,.5),waveSpeed,gridSpacing],
    assumptions:['固定 DX=0.05 m，波长必须是合法整数格倍数；用示例双缝 30 格中心距、5 格宽与振幅 1 承载入射波。','只验证入射频率、波长，非屏强度。']},
  'ripple-field-clock':{title:'W02 · 实际内部步数与场时钟',modelId:'wave-2d-ripple-fdtd',
    fields:[field('requestedTime','实际推进时长','s',1/240,5,1),field('outerTick','固定外部物理 tick','s',1/240,1/240,1/240)],
    assumptions:['固定 240 Hz 外部物理 tick；采用 10 格波长、2 m/s、30 格中心距、5 格宽、振幅 1 的示例双缝。','此工况无需 CFL 进一步细分；实际内部步数和场时钟来自 FDTD 状态，而非示波器采样。','仅接受整 tick 时长，不认证屏峰或远场公式。']},
  'synthetic-ticker-tape':{title:'50 Hz 合成纸带 · 六段逐差',modelId:'exp-mechanics-error-lab',fields:[
    field('initialSpeed','固定初速度','m/s',.15,.15,.15),field('acceleration','给定匀加速度','m/s²',0,5,2.5),field('interval','每五点固定间隔','s',.1,.1,.1),field('targetTime','末点时刻','s',.6,.6,.6),field('readingNoise','零读数噪声','m',0,0,0)],
    assumptions:['七个合成理论点，六个区间；v₀=0.15 m/s，50 Hz 每 5 tick 取一点，T=0.1 s。','无噪声；仅验证六段逐差与实际末点，不推断物体质量、力或真实测量。']},
  'cart-force-balance':{title:'小车—悬挂物 · 已正向运动的加速度',modelId:'exp-mechanics-error-lab',
    fields:[field('cartMass','小车质量','kg',.1,1.5,.5),field('hangerMass','悬挂物质量','kg',0,.5,.2),field('trackTilt','正向下倾角','°',0,10,3),field('frictionForce','恒定反向阻力','N',0,.3,.05),field('gravity','固定课堂重力加速度','m/s²',9.8,9.8,9.8)],
    assumptions:['小车已沿正方向运动，理想轻绳、滑轮；轨道正方向下倾，恒阻力反向。','本模型 g=9.8 m/s²；负加速度保留符号，不是静止释放、静摩擦模型。纸带为零噪声合成演示。']},
  'emf-voltmeter-loading':{title:'测电源 E/r · 电压表并接电源',modelId:'exp-electrical-error-lab',
    fields:[...emfFields,field('voltmeterResistance','电压表内阻','Ω',20,3000,1000)],
    assumptions:['电压表并接电源，电流表读外负载支路电流；实际 MNA 多负载拟合与独立截距/斜率对照。','未给电流表内阻采用演示值 0.4 Ω，不影响该接法的理想 U-I 截距与斜率。']},
  'emf-ammeter-loading':{title:'测电源 E/r · 电流表串入主回路',modelId:'exp-electrical-error-lab',
    fields:[...emfFields,field('ammeterResistance','电流表内阻','Ω',.05,2,.5)],
    assumptions:['电流表串在源总回路，电压表测外部并联负载电压；拟合 E 与 r+RA。','未给电压表内阻采用演示值 150 Ω，不影响该接法的理想 U-I 截距与斜率。']},
  'half-bias-exact':{title:'电流表半偏法 · 精确 R₁ 与 R₂',modelId:'exp-electrical-error-lab',
    fields:[field('supplyVoltage','理想电源电压','V',1.5,12,6),field('fullScaleCurrent','固定满偏电流','A',.001,.001,.001),field('galvanometerResistance','表头真内阻','Ω',20,300,120)],
    assumptions:['理想电源、满偏电流固定 1 mA；先开 S₂ 满偏，保持 R₁ 不变，闭合 R₂ 后表头电流为一半。','真实 MNA 半偏求根与 R₁=E/If−Rg、R₂=R₁Rg/(R₁+Rg) 对照；不是 R₂≈Rg。']},
  photoelectric:{title:'光电效应 · 静态解析',modelId:'modern-photoelectric-compton',fields:[
    field('wavelengthNm','入射波长','nm',200,750,405),field('customWorkFunctionEv','逸出功','eV',1,6.5,2.36)
  ],assumptions:['单色光、给定逸出功；相对光强取正值 1，仅验证阈值、最大初动能与遏止电压。','阈下不提供遏止电压数值，不把经验光电流当作独立解析答案。']},
  'two-car-kinematics':{title:'双车追及与刹停 · 指定时刻',modelId:'mech-kinematics-chase',fields:[
    field('vA0','A 车初速度','m/s',0,35,12),field('aA','A 车加速度','m/s²',-10,8,-4),
    field('reactionTime','A 车反应时间','s',0,1.5,1),field('xB0','B 车初始位置','m',5,80,16),
    field('vB0','B 车初速度','m/s',0,25,6),field('aB','B 车加速度','m/s²',-8,6,-2),
    field('time','目标时刻','s',.001,20,5)
  ],assumptions:['一维同向质点运动，A 从 x=0 出发，反应期保持初速度；B 从录入位置开始立即执行恒加速度。','负加速度减速至零后锁止，不倒车；穿越只表示质点相遇，不建模实际碰撞。只验证指定时刻的速度、位置和间距，不认证首次相遇或最小间距。']},
  'incline-projectile-impact':{title:'平抛落斜面 · 首次撞击',modelId:'mech-projectile-coupling',fields:[
    field('v0','水平抛出速率','m/s',1,14,6),field('inclineDeg','斜面向下倾角','°',15,60,45),
    field('mass','质点质量','kg',.5,5,1)
  ],assumptions:['从倾斜平面顶端水平抛出，斜面向下延伸，忽略空气阻力，g=9.8 m/s²。','首次返回斜面（不含发射点）即终止；验证撞击时刻、位置和撞前速率，不认证撞后运动。']},
  'ac-sine-resistive':{title:'正弦交流发电 · 纯电阻',modelId:'em-ac-generator-rms',fields:acFields,
    assumptions:['理想线圈从中性面开始匀速转动，匀强磁场，纯电阻负载，无内阻和其他能量损耗。','验证指定时刻电动势、电压、电流，以及完整周期有效值和从零开始的累计焦耳热。']},
  'ac-half-wave-resistive':{title:'正弦发电半波整流 · 纯电阻',modelId:'em-ac-generator-rms',fields:acFields,
    assumptions:['理想线圈从中性面开始匀速转动；理想半波整流仅保留正半周期，无整流损耗。','发电机电动势与负载电压不同；有效值基于完整周期，累计热量从零时刻积分。']},
  'compton-free-electron':{title:'康普顿散射 · 静止自由电子',modelId:'modern-photoelectric-compton',fields:[
    field('xrayWavelengthNm','入射光子波长','nm',.01,.2,.071),field('scatterAngleDeg','光子散射角','°',0,180,90)
  ],assumptions:['单个光子与初始静止的自由电子弹性散射，入射方向 +x、散射光子沿 +y 半平面；不考虑束缚能与介质。','独立检查波长、能量、反冲动量与有向角；零角散射无反冲，反冲方向未定义。']},
  'lc-undamped':{title:'理想 LC 自由振荡 · 指定时刻',modelId:'em-lc-rlc-oscillation',fields:[
    field('inductanceH','电感','H',.05,1,.25),field('capacitanceF','电容','F',.02,.5,.1),
    field('initialChargeC','上极板初始有向电荷','C',-1,1,.5),field('time','目标时刻','s',.001,5,.2)
  ],assumptions:['理想串联 LC，初始电流为零，无电阻、无外部电源，电流正方向定义为 dq/dt。','参考解为 q=q₀cos(ωt)、i=−ωq₀sin(ωt)，检查电压、能量和自然周期；不认证实际电路损耗或受迫响应。']}
};

const Quantity=z.strictObject({value:z.number().finite(),unit:z.string().max(32)});
export const ModelIntentSchema=z.strictObject({
  schemaVersion:z.literal('1.0'),kind:z.enum(intentKinds),
  quantities:z.record(z.string().min(1).max(64),Quantity),
  confirmed:z.literal(true)
});
export type ModelIntent=z.infer<typeof ModelIntentSchema>;
export interface VerificationSpec{
  readonly version:'1.0';
  readonly target:{readonly kind:'time';readonly seconds:number}|{readonly kind:'event';readonly eventPrefix:'period-'|'m04-impact'|'first-upward-zero';readonly deadlineSeconds:number;readonly expectedEventTimeSeconds?:number;readonly eventTimeToleranceSeconds?:number}|{readonly kind:'static'}|{readonly kind:'initial'};
  readonly dtSeconds:number;
  readonly checks:readonly {readonly observable:string;readonly expected:number|null;readonly unit:string;readonly tolerance:number;readonly formula:string;readonly eventValue?:'time'|'position-x'|'position-y'}[];
}
export interface CompiledIntent{
  readonly intent:ModelIntent;readonly scene:SceneDSL;readonly verification:VerificationSpec;
  readonly assumptions:readonly string[];
}

function convert(value:number,unit:string,want:string):number{
  if(unit===want)return value;
  // Small explicit dimensional vocabulary, not inferred from magnitudes.
  const factors:Readonly<Record<string,Readonly<Record<string,number>>>>={
    m:{cm:.01,mm:.001,'μm':1e-6,'µm':1e-6,nm:1e-9},'μm':{m:1e6,mm:1000,'µm':1,nm:.001},kg:{g:.001},s:{ms:.001},F:{mF:.001,'μF':1e-6,'µF':1e-6,uF:1e-6},
    'Ω':{'kΩ':1000,'mΩ':.001},nm:{m:1e9,'μm':1000,'µm':1000,pm:.001},'m/s':{'km/h':1/3.6},
    '°':{rad:180/Math.PI},eV:{J:1/1.602176634e-19},V:{mV:.001},A:{mA:.001,'μA':1e-6,'µA':1e-6},
    'm/s²':{'m/s^2':1,'cm/s²':.01},'m²':{'cm²':.0001,'mm²':.000001,'m^2':1,'cm^2':.0001},T:{mT:.001},'匝':{'1':1},H:{mH:.001},C:{mC:.001,'μC':1e-6,'µC':1e-6,uC:1e-6}
  };
  const table=factors[want];
  if(!table||!Object.hasOwn(table,unit))throw Error('单位不兼容：'+unit+' → '+want);
  const result=value*table[unit]!;
  if(!Number.isFinite(result))throw Error('单位换算溢出。');
  return result;
}
/** The reference is application-owned, never supplied by the candidate LLM.
 * Every relevant physical quantity is explicitly confirmed; unrelated engine
 * defaults are listed separately by the verifier. */
export function compileModelIntent(raw:unknown):CompiledIntent{
  const intent=ModelIntentSchema.parse(raw),template=INTENT_TEMPLATES[intent.kind];
  const keys=new Set(template.fields.map(f=>f.key));
  for(const key of Object.keys(intent.quantities))if(!keys.has(key))throw Error('未知或不适用的物理量：'+key);
  const values:Record<string,number>={};
  for(const f of template.fields){
    const q=intent.quantities[f.key];
    if(!q)throw Error('缺少必要条件：'+f.label);
    const n=convert(q.value,q.unit,f.unit);
    if(n<f.min||n>f.max)throw Error(f.label+' 超出受控范围 ['+f.min+', '+f.max+'] '+f.unit);
    values[f.key]=n;
  }
  const get=(key:string)=>values[key]!;
  let params:ParamRecord={},target:VerificationSpec['target']={kind:'static'};
  const checks:VerificationSpec['checks'][number][]=[];
  const check=(observable:string,expected:number|null,unit:string,tolerance:number,formula:string,eventValue?:VerificationSpec['checks'][number]['eventValue'])=>checks.push({observable,expected,unit,tolerance,formula,...(eventValue?{eventValue}:{})});
  if(intent.kind==='horizontal-conveyor'){
    const t=get('time'),v0=get('blockInitialV'),belt=get('beltVelocity'),a=get('muBlockCarrier')*9.8*Math.sign(belt-v0);
    const sliding=a===0?t:Math.min(t,Math.abs((belt-v0)/a));
    const speed=v0+a*sliding,position=v0*sliding+.5*a*sliding**2+speed*(t-sliding);
    params={systemMode:'conveyor',massBlock:get('massBlock'),muBlockCarrier:get('muBlockCarrier'),
      beltVelocity:belt,blockInitialV:v0,inclineDeg:0,carrierLengthM:0};
    target={kind:'time',seconds:t};
    check('vBlock',speed,'m/s',1e-8,'v=v₀+a·min(t,t共速)');
    check('xBlock',position,'m',1e-8,'分段积分：滑动阶段匀变速，共速后匀速');
  }else if(intent.kind==='rc-charge'||intent.kind==='rc-discharge'||intent.kind==='rc-lab-charge'||intent.kind==='rc-lab-equivalent-charge'||intent.kind==='rc-lab-discharge'){
    const lab=intent.kind.startsWith('rc-lab-'),equivalent=intent.kind==='rc-lab-equivalent-charge';
    const charge=intent.kind==='rc-charge'||intent.kind==='rc-lab-charge'||equivalent;
    const E=get(intent.kind==='rc-lab-discharge'?'initialCapVoltage':'emf'),R=get(equivalent?'totalResistance':'r1'),r=charge&&!equivalent?get('internalR'):0,C=get('capacitance'),t=get('time');
    const tau=(R+r)*C,factor=Math.exp(-t/tau),u=charge?E*(-Math.expm1(-t/tau)):E*factor;
    const current=(charge?1:-1)*E*factor/(R+r);
    params={topology:'rc-transient',switchClosed:charge,emf:E,internalR:r,r1:R,capacitance:C};
    target={kind:'time',seconds:t};
    if(lab)check('timeConstant',tau,'s',1e-12,'τ=(R+r)C；放电 r=0');
    check('capVoltage',u,'V',lab?1e-9:1e-8,'U=U∞+(U₀−U∞)exp(−t/RC)');
    check('capCurrent',current,'A',lab?1e-12:1e-8,'I=(U∞−U)/(R+r)');
    check('capCharge',C*u,'C',lab?1e-9:1e-8,'Q=CU');
    if(intent.kind==='rc-lab-discharge')check('sourceCurrent',0,'A',0,'断开电源，I源=0');
  }else if(intent.kind==='small-angle-pendulum'||intent.kind==='pendulum-period'||intent.kind==='pendulum-first-upward'){
    const L=get('lengthL'),g=get('gravityG'),angle=get('initialAngleDeg');
    params={mode:'pendulum-compare',lengthL:L,gravityG:g,massM:intent.kind==='small-angle-pendulum'?get('massM'):1,initialAngleDeg:angle,dampingGamma:0,driveAccelAmp:0};
    // Composite Simpson integration of complete elliptic K(k), independent of
    // the simulation's RK4 and zero-crossing code.
    const k=Math.sin(angle*Math.PI/360),n=256,h=Math.PI/(2*n);
    let sum=0;for(let i=0;i<=n;i++)sum+=(i===0||i===n?1:i%2?4:2)/Math.sqrt(1-k*k*Math.sin(i*h)**2);
    const period=4*Math.sqrt(L/g)*sum*h/3;
    // From rest at positive amplitude, the first upward zero is 3T/4;
    // the second (period measurement event) is 7T/4.
    if(intent.kind==='pendulum-first-upward'){
      target={kind:'event',eventPrefix:'first-upward-zero',deadlineSeconds:period,
        expectedEventTimeSeconds:.75*period,eventTimeToleranceSeconds:4e-6};
      check('upwardZeroCrossingTime',.75*period,'s',2e-6,'t=3T/4，T=4√(L/g) K(sin(θ₀/2))','time');
    }else{
      target={kind:'event',eventPrefix:'period-',deadlineSeconds:2.1*period,
        expectedEventTimeSeconds:1.75*period,eventTimeToleranceSeconds:4e-6};
      check('measuredPeriod',period,'s',2e-6,'T=4√(L/g) K(sin(θ₀/2))');
    }
  }else if(intent.kind==='optics-grating-first-order'){
    const lambda=get('wavelength'),a=get('slitWidth'),d=get('gratingPitch'),N=get('slitCount');
    if(!Number.isInteger(N)||d<a)throw Error('无效光栅几何：缝数须为整数且节距 d≥a。');
    const q=lambda*1e-3/d,beta=Math.PI*a/d;
    if(q>1)throw Error('第一主极大不在传播角域。');
    params={mode:'single-slit-grating',wavelengthNm:lambda,slitWidthMicron:a,gratingPitchMicron:d,slitCountN:N};
    target={kind:'initial'};
    check('firstOrderQ',q,'1',1e-12,'q=λ/d');
    check('firstOrderIntensity',(Math.sin(beta)/beta)**2,'1',1e-12,'I/I₀=sinc²(πa/d)');
  }else if(intent.kind==='optics-wedge-spacing'||intent.kind==='optics-newton-first-dark'){
    const lambda=get('wavelength'),n=get('refractiveIndex'),wedge=intent.kind==='optics-wedge-spacing';
    target={kind:'initial'};
    if(wedge){
      const angle=get('wedgeAngle');
      params={mode:'thin-film-wedge',wavelengthNm:lambda,refractiveIndexN2:n,wedgeAngleDeg:angle,defectMode:'flat',halfWaveLoss:true};
      check('fringeSpacingM',lambda*1e-9/(2*n*Math.tan(angle*Math.PI/180)),'m',1.7e-9,'Δx=λ/(2n tanα)');
    }else{
      const R=get('lensRadius'),h=lambda*1e-9/(2*n);
      params={mode:'newtons-rings',wavelengthNm:lambda,refractiveIndexN2:n,lensRadiusR:R,halfWaveLoss:true};
      check('firstDarkRadiusM',Math.sqrt(h*(2*R-h)),'m',1.1e-9,'r₁=√(2Rh−h²), h=λ/(2n)');
    }
  }else if(intent.kind==='ripple-grid-geometry'||intent.kind==='ripple-si-frequency'||intent.kind==='ripple-field-clock'){
    const clock=intent.kind==='ripple-field-clock',grid=intent.kind==='ripple-grid-geometry',dx=.05;
    const rawCells=clock?10:grid?get('wavelengthCells'):get('wavelength')/dx,c=clock?2:get('waveSpeed'),sep=grid?get('slitSeparationCells'):30;
    const cells=Math.round(rawCells);
    if(Math.abs(cells-rawCells)>1e-12||cells<6||cells>20||!Number.isInteger(sep)||sep<=5)throw Error('波长和中心距必须为合法整数网格；双缝不能重叠。');
    params={mode:'double-slit',wavelengthCells:cells,waveSpeed:c,slitSepCells:sep,slitWidthCells:5,amplitude:1};
    if(clock){
      const time=get('requestedTime'),h=get('outerTick'),ticks=Math.round(time/h);
      if(Math.abs(time-ticks*h)>1e-12)throw Error('目标时长须为 240 Hz 物理 tick 的整数倍。');
      target={kind:'time',seconds:ticks*h};
      check('stepsRun',ticks,'1',0,'实际内部步数（此 CFL 无细分）');
      check('fieldTime',ticks*h,'s',1e-12,'t场=N步Δt');
      check('solverDt',h,'s',1e-12,'Δt=1/240 s');
    }else{
      target={kind:'initial'};
      check('incidentWavelength',cells*dx,'m',1e-12,'λ=Nλ DX');
      check('frequency',c/(cells*dx),'Hz',1e-12,'f=c/λ');
      check('screenDistance',110*dx,'m',1e-12,'L=(178−68)DX');
    }
  }else if(intent.kind==='synthetic-ticker-tape'){
    const a=get('acceleration'),v=get('initialSpeed'),t=get('targetTime');
    params={scenario:'synthetic-tape',syntheticAccelerationMps2:a,readingNoiseMm:0,rulerOffsetCm:0,phyphoxOverlayCsv:''};
    target={kind:'initial'};
    check('aDiffMeasuredMps2',a,'m/s²',1e-10,'六段逐差，T=0.1 s');
    check('tapeEndpointM',v*t+.5*a*t*t,'m',1e-12,'x=v₀t+½at²');
  }else if(intent.kind==='cart-force-balance'){
    const M=get('cartMass'),mass=get('hangerMass'),theta=get('trackTilt'),f=get('frictionForce'),g=get('gravity');
    const a=(mass*g+M*g*Math.sin(theta*Math.PI/180)-f)/(M+mass);
    params={scenario:'heavy-hanger-bend',cartMassKg:M,hangerMassKg:mass,trackTiltDeg:theta,frictionForceN:f,readingNoiseMm:0};
    target={kind:'initial'};
    check('aTrueMps2',a,'m/s²',1e-12,'a=(mg+Mg sinθ−f)/(M+m)');
    check('aDiffMeasuredMps2',a,'m/s²',1e-10,'零噪声六段逐差');
  }else if(intent.kind==='emf-voltmeter-loading'||intent.kind==='emf-ammeter-loading'){
    const E=get('emf'),r=get('internalResistance'),across=intent.kind==='emf-voltmeter-loading';
    const R=across?get('voltmeterResistance'):get('ammeterResistance');
    params={mode:'emf-inner-outer',emfWiring:across?'voltmeter-across-source':'ammeter-in-series',emfVolts:E,rInternalOhm:r,
      rAmmeterOhm:across?.4:R,rVoltmeterOhm:across?R:150};
    target={kind:'initial'};
    check('eFittedV',across?E*R/(R+r):E,'V',1e-9,across?'E测=E RV/(RV+r)':'E测=E');
    check('rFittedOhm',across?r*R/(R+r):r+R,'Ω',1e-9,across?'r测=r RV/(RV+r)':'r测=r+RA');
  }else if(intent.kind==='half-bias-exact'){
    const E=get('supplyVoltage'),I=get('fullScaleCurrent'),Rg=get('galvanometerResistance'),R1=E/I-Rg;
    if(R1<10)throw Error('满偏条件超出半偏法有效串阻范围。');
    params={mode:'half-bias-rg',halfBiasSupplyV:E,rgTrueOhm:Rg};
    target={kind:'initial'};
    check('rSeriesR1Ohm',R1,'Ω',1e-8,'R₁=E/If−Rg');
    check('rgMeasuredOhm',R1*Rg/(R1+Rg),'Ω',1e-8,'R₂=R₁Rg/(R₁+Rg)');
  }else if(intent.kind==='two-car-kinematics'){
    const t=get('time'),delay=get('reactionTime'),xB0=get('xB0'),vA0=get('vA0'),vB0=get('vB0'),aA=get('aA'),aB=get('aB');
    // Independent displacement from reaction interval + signed change in speed.
    const duration=(v:number,a:number,d:number)=>a<0?Math.min(d,v/(-a)):d;
    const dA=duration(vA0,aA,Math.max(0,t-delay)),dB=duration(vB0,aB,t);
    const vA=Math.max(0,vA0+aA*dA),vB=Math.max(0,vB0+aB*dB);
    const xA=vA0*Math.min(t,delay)+(vA0+vA)*dA/2,xB=xB0+(vB0+vB)*dB/2;
    params={scenario:'two-stage-overtake',vA0,aA,reactionTime:delay,xB0,vB0,aB};
    target={kind:'time',seconds:t};
    check('xA',xA,'m',1e-8,'xA=vA₀·t反应+(vA₀+vA)·t运动/2');
    check('xB',xB,'m',1e-8,'xB=xB₀+(vB₀+vB)·t运动/2');
    check('vA',vA,'m/s',1e-8,'vA=max(0,vA₀+aA·t运动)');
    check('vB',vB,'m/s',1e-8,'vB=max(0,vB₀+aB·t运动)');
    check('gap',Math.abs(xB-xA),'m',1e-8,'d=|xB−xA|');
  }else if(intent.kind==='incline-projectile-impact'){
    const v0=get('v0'),theta=get('inclineDeg')*Math.PI/180,g=9.8;
    const t=2*v0*Math.tan(theta)/g,x=v0*t,y=-g*t*t/2;
    params={mode:'incline-flat',v0,inclineDeg:get('inclineDeg'),dragCoeff:0,mass:get('mass')};
    target={kind:'event',eventPrefix:'m04-impact',deadlineSeconds:t+Math.max(.01,t*.01)};
    // The engine locates the returning surface crossing by event bisection
    // (1e-9 s); independent closed-form checks include terminal event identity.
    check('impactTime',t,'s',1e-8,'t撞=2v₀tanθ/g','time');
    check('x',x,'m',1e-6,'x=v₀t撞','position-x');
    check('y',y,'m',1e-6,'y=−gt撞²/2','position-y');
    check('speed',Math.hypot(v0,g*t),'m/s',1e-6,'v撞=√(v₀²+(gt撞)²)');
  }else if(intent.kind==='ac-sine-resistive'||intent.kind==='ac-half-wave-resistive'){
    const N=get('turnsN'),B=get('magneticB'),S=get('coilAreaS'),f=get('freqHz'),R=get('loadR'),t=get('time');
    if(!Number.isInteger(N))throw Error('线圈匝数必须为整数。');
    const half=intent.kind==='ac-half-wave-resistive',w=2*Math.PI*f,A=N*B*S*w,e=A*Math.sin(w*t),u=half?Math.max(0,e):e;
    const rms=A/(half?2:Math.SQRT2);
    // Closed-form heat, separate from the engine's Simpson and phase integrator.
    const squareIntegral=(d:number)=>d/2-Math.sin(2*w*d)/(4*w);
    const cycles=Math.floor(t*f),tail=t-cycles/f;
    const active=half?cycles/(4*f)+squareIntegral(Math.min(Math.max(0,tail),.5/f)):squareIntegral(t);
    const heat=A*A/R*active,power=rms*rms/R;
    params={waveform:half?'half-wave':'sine',turnsN:N,magneticB:B,coilAreaS:S,freqHz:f,loadR:R};
    target={kind:'time',seconds:t};
    const eps=(v:number)=>1e-8+1e-9*Math.abs(v);
    check('sourceEmfV',e,'V',eps(e),'e=NBSω sin(ωt)');
    check('uInstV',u,'V',eps(u),half?'u=max(0,e)':'u=e');
    check('currentA',u/R,'A',eps(u/R),'i=u/R');
    check('uRmsV',rms,'V',eps(rms),half?'U=Em/2':'U=Em/√2');
    check('pAvgW',power,'W',eps(power),'P=U²/R');
    check('jouleHeatJ',heat,'J',eps(heat),half?'Q=Em²/R·[nT/4+∫₀^min(τ,T/2) sin²(ωt)dt]':'Q=Em²/R·[t/2−sin(2ωt)/(4ω)]');
  }else if(intent.kind==='compton-free-electron'){
    const lambda=get('xrayWavelengthNm'),angle=get('scatterAngleDeg'),theta=angle*Math.PI/180;
    const h=6.62607015e-34,c=299792458,e=1.602176634e-19,me=9.1093837015e-31;
    const shift=2*h/(me*c)*Math.sin(theta/2)**2*1e9,scattered=lambda+shift;
    const incomingEnergy=h*c/(lambda*1e-9*e*1000),outgoingEnergy=h*c/(scattered*1e-9*e*1000);
    const p0=h/(lambda*1e-9),p1=h/(scattered*1e-9);
    // Independent vector closure: p_e = p_gamma - p'_gamma.
    // The half-angle expression avoids cancellation in the recoil direction.
    const longitudinal=2*Math.sin(theta/2)**2*(1+h/(me*c*lambda*1e-9));
    const transverse=angle===0||angle===180?0:-Math.sin(theta);
    const px=p1*longitudinal,py=p1*transverse;
    const recoil=angle===0?null:Math.atan2(transverse,longitudinal)*180/Math.PI;
    params={mode:'compton',xrayWavelengthNm:lambda,scatterAngleDeg:angle};
    check('scatteredWavelengthNm',scattered,'nm',1e-10,'λ′=λ+(h/mₑc)(1−cosθ)');
    check('deltaLambdaPm',shift*1000,'pm',1e-8,'Δλ=2(h/mₑc)sin²(θ/2)');
    check('incidentEnergyKev',incomingEnergy,'keV',1e-8,'E=hc/λ');
    check('scatteredEnergyKev',outgoingEnergy,'keV',1e-8,'E′=hc/λ′');
    check('electronKineticKev',incomingEnergy-outgoingEnergy,'keV',1e-8,'Kₑ=E−E′');
    const pTolerance=1e-34+1e-10*p0;
    check('pElectronX',px,'kg·m/s',pTolerance,'pₑx=p−p′cosθ');
    check('pElectronY',py,'kg·m/s',pTolerance,'pₑy=−p′sinθ');
    check('pElectron',Math.hypot(px,py),'kg·m/s',pTolerance,'pₑ=√(pₑx²+pₑy²)');
    check('recoilAngleDefined',angle===0?0:1,'1',0,'θ=0 时无反冲方向');
    check('recoilAngleDeg',recoil,'°',1e-7,'φ=atan2(pₑy,pₑx)；零角未定义');
  }else if(intent.kind==='lc-undamped'){
    const L=get('inductanceH'),C=get('capacitanceF'),q0=get('initialChargeC'),t=get('time');
    const omega=1/Math.sqrt(L*C),q=q0*Math.cos(omega*t),i=-q0*omega*Math.sin(omega*t),E0=q0*q0/(2*C);
    params={mode:'lc-undamped',inductanceH:L,capacitanceF:C,initialChargeC:q0,resistanceR:0,driveVoltAmpUm:0};
    target={kind:'time',seconds:t};
    // RK4 engine uses substeps ≤ min(.002,T/250). Scale-aware engineering
    // numerical tolerance bounded by the full signal amplitude, including zeros.
    // No change to the engine's existing conservation gate.
    const eps=(scale:number)=>1e-9+3e-6*Math.abs(scale);
    check('chargeQ',q,'C',eps(q0),'q=q₀cos(ωt)');
    check('currentI',i,'A',eps(q0*omega),'i=dq/dt=−ωq₀sin(ωt)');
    check('uCapV',q/C,'V',eps(q0/C),'U_C=q/C');
    check('uIndV',-q/C,'V',eps(q0/C),'U_L=−U_C');
    check('energyElectricJ',q*q/(2*C),'J',eps(E0),'W_E=q²/(2C)');
    check('energyMagneticJ',L*i*i/2,'J',eps(E0),'W_B=Li²/2');
    check('totalEmEnergyJ',E0,'J',eps(E0),'W_E+W_B=q₀²/(2C)');
    check('naturalPeriod',2*Math.PI/omega,'s',1e-10,'T=2π√(LC)');
    check('jouleHeatJ',0,'J',0,'R=0，无焦耳热');
    check('sourceWorkJ',0,'J',0,'无外部驱动，源功为零');
  }else{
    const lambda=get('wavelengthNm'),work=get('customWorkFunctionEv');
    params={mode:'photoelectric',cathodeMetal:'custom',customWorkFunctionEv:work,wavelengthNm:lambda,intensityRel:1,freezeRefEnabled:false};
    const photon=6.62607015e-34*299792458/(lambda*1e-9*1.602176634e-19),excess=photon-work;
    // Ambiguous numerical threshold is not certified as positive emission.
    if(Math.abs(excess)<1e-10)throw Error('输入极接近阈值，需明确有效数字；不认证边界符号。');
    check('photonEnergyEv',photon,'eV',1e-9,'Eγ=hc/λ');
    check('thresholdPassed',excess>0?1:0,'1',0,'hν>W₀');
    check('stoppingVoltageV',excess>0?excess:null,'V',1e-9,'U遏=(hν−W₀)/e；阈下未定义');
    check('maxKineticEv',excess>0?excess:null,'eV',1e-9,'Ekm=hν−W₀；阈下未定义');
  }
  return {intent,scene:{schemaVersion:'2.0',modelId:template.modelId,title:template.title,params},
    verification:{version:'1.0',target,dtSeconds:intent.kind==='ripple-field-clock'?1/240:1/120,checks},assumptions:template.assumptions};
}

export function exampleIntent(kind:IntentKind):ModelIntent{
  return {schemaVersion:'1.0',kind,confirmed:true,quantities:Object.fromEntries(INTENT_TEMPLATES[kind].fields.map(f=>[f.key,{value:f.example,unit:f.unit}]))};
}


const CandidateSchema=z.discriminatedUnion('status',[
  z.strictObject({schemaVersion:z.literal('1.0'),status:z.literal('candidate'),kind:z.enum(intentKinds),
    quantities:z.record(z.string().min(1).max(64),Quantity),unresolved:z.array(z.string().max(240)).max(12)}),
  z.strictObject({schemaVersion:z.literal('1.0'),status:z.literal('ambiguous'),reason:z.string().trim().min(1).max(400),
    options:z.array(z.strictObject({kind:z.enum(intentKinds),reason:z.string().trim().min(1).max(240)})).min(2).max(5)}),
  z.strictObject({schemaVersion:z.literal('1.0'),status:z.literal('unsupported'),reason:z.string().trim().min(1).max(400)})
]);
export type IntentProposal=z.infer<typeof CandidateSchema>;
export function parseIntentProposal(raw:unknown):IntentProposal{
  const proposal=CandidateSchema.parse(raw);
  if(proposal.status==='unsupported')return proposal;
  if(proposal.status==='ambiguous'){
    if(new Set(proposal.options.map(o=>o.kind)).size!==proposal.options.length)throw Error('候选模板重复。');
    return proposal;
  }
  const fields=INTENT_TEMPLATES[proposal.kind].fields;
  for(const [key,q] of Object.entries(proposal.quantities)){
    const f=fields.find(f=>f.key===key);
    if(!f)throw Error('候选含未知物理量：'+key);
    convert(q.value,q.unit,f.unit);
  }
  return proposal;
}

/** Review supplied conditions locally, independently of the provider's
 * unresolved array. Does not complete missing quantities, confirm, or solve.
 * Keep the original parsed proposal intact for extraction evidence. */
export function reviewIntentProposal(proposal:Extract<IntentProposal,{status:'candidate'}>):readonly string[]{
  const template=INTENT_TEMPLATES[proposal.kind],missing:string[]=[],invalid:string[]=[];
  const values:Record<string,number>=Object.create(null);
  for(const field of template.fields){
    const quantity=proposal.quantities[field.key];
    if(!quantity){missing.push('缺少 '+field.label);continue;}
    try{
      const value=convert(quantity.value,quantity.unit,field.unit);
      if(value<field.min||value>field.max)invalid.push(field.label+' 超出受控范围 ['+field.min+', '+field.max+'] '+field.unit);
      else values[field.key]=value;
    }catch(error){invalid.push(error instanceof Error?error.message:'物理量无效：'+field.label);}
  }
  if(proposal.kind==='optics-grating-first-order'&&values.slitWidth!==undefined&&values.gratingPitch!==undefined&&values.gratingPitch<values.slitWidth)
    invalid.push('无效光栅几何：节距 d 必须大于或等于缝宽 a。');
  if(!missing.length&&!invalid.length){
    try{compileModelIntent({schemaVersion:'1.0',kind:proposal.kind,quantities:proposal.quantities,confirmed:true});}
    catch(error){invalid.push(error instanceof Error?error.message:'受控条件无效。');}
  }
  return [...new Set([...proposal.unresolved,...missing,...invalid])];
}

export function parseStructuredIntentText(input:string):IntentProposal{
  if(input.length>6000)throw Error('输入过长。');
  const lines=input.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const header=lines.shift()?.match(/^kind\s*=\s*([a-z-]+)$/);
  if(!header||!intentKinds.includes(header[1] as IntentKind))return {schemaVersion:'1.0',status:'unsupported',reason:'离线精确提取仅支持 kind=任务类型 与 key=数值 单位 的逐行格式；自然语言请手动核对或启用在线提取。'};
  const kind=header[1] as IntentKind;
  const quantities:Record<string,{value:number;unit:string}>=Object.create(null);
  for(const line of lines){
    const m=line.match(/^([A-Za-z][A-Za-z0-9]*)\s*=\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s+(\S+)$/);
    if(!m)throw Error('无法唯一解析条件：'+line.slice(0,100));
    const [,key,number,unit]=m;
    if(Object.hasOwn(quantities,key!))throw Error('条件重复或冲突：'+key);
    quantities[key!]={value:Number(number),unit:unit!};
  }
  const unresolved=INTENT_TEMPLATES[kind].fields.filter(f=>!Object.hasOwn(quantities,f.key)).map(f=>'缺少 '+f.label);
  return parseIntentProposal({schemaVersion:'1.0',status:'candidate',kind,quantities,unresolved});
}
