import {z} from 'zod';
import type {ParamRecord,SceneDSL} from '@physforge/sim-sdk';

export const intentKinds=['horizontal-conveyor','rc-charge','rc-discharge','small-angle-pendulum','photoelectric'] as const;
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
  photoelectric:{title:'光电效应 · 静态解析',modelId:'modern-photoelectric-compton',fields:[
    field('wavelengthNm','入射波长','nm',200,750,405),field('customWorkFunctionEv','逸出功','eV',1,6.5,2.36)
  ],assumptions:['单色光、给定逸出功；相对光强取正值 1，仅验证阈值、最大初动能与遏止电压。','阈下不提供遏止电压数值，不把经验光电流当作独立解析答案。']}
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
  readonly target:{readonly kind:'time';readonly seconds:number}|{readonly kind:'event';readonly eventPrefix:'period-';readonly deadlineSeconds:number}|{readonly kind:'static'};
  readonly dtSeconds:number;
  readonly checks:readonly {readonly observable:string;readonly expected:number|null;readonly unit:string;readonly tolerance:number;readonly formula:string}[];
}
export interface CompiledIntent{
  readonly intent:ModelIntent;readonly scene:SceneDSL;readonly verification:VerificationSpec;
  readonly assumptions:readonly string[];
}

function convert(value:number,unit:string,want:string):number{
  if(unit===want)return value;
  // Small explicit dimensional vocabulary, not inferred from magnitudes.
  const factors:Readonly<Record<string,Readonly<Record<string,number>>>>={
    m:{cm:.01,mm:.001},kg:{g:.001},s:{ms:.001},F:{mF:.001,'μF':1e-6,'µF':1e-6,uF:1e-6},
    'Ω':{'kΩ':1000},nm:{m:1e9,'μm':1000,'µm':1000},'m/s':{'km/h':1/3.6},
    '°':{rad:180/Math.PI},eV:{J:1/1.602176634e-19},V:{mV:.001}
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
  const check=(observable:string,expected:number|null,unit:string,tolerance:number,formula:string)=>checks.push({observable,expected,unit,tolerance,formula});
  if(intent.kind==='horizontal-conveyor'){
    const t=get('time'),v0=get('blockInitialV'),belt=get('beltVelocity'),a=get('muBlockCarrier')*9.8*Math.sign(belt-v0);
    const sliding=a===0?t:Math.min(t,Math.abs((belt-v0)/a));
    const speed=v0+a*sliding,position=v0*sliding+.5*a*sliding**2+speed*(t-sliding);
    params={systemMode:'conveyor',massBlock:get('massBlock'),muBlockCarrier:get('muBlockCarrier'),
      beltVelocity:belt,blockInitialV:v0,inclineDeg:0,carrierLengthM:0};
    target={kind:'time',seconds:t};
    check('vBlock',speed,'m/s',1e-8,'v=v₀+a·min(t,t共速)');
    check('xBlock',position,'m',1e-8,'分段积分：滑动阶段匀变速，共速后匀速');
  }else if(intent.kind==='rc-charge'||intent.kind==='rc-discharge'){
    const charge=intent.kind==='rc-charge',E=get('emf'),R=get('r1'),r=charge?get('internalR'):0,C=get('capacitance'),t=get('time');
    const tau=(R+r)*C,factor=Math.exp(-t/tau),u=charge?E*(-Math.expm1(-t/tau)):E*factor;
    const current=(charge?1:-1)*E*factor/(R+r);
    params={topology:'rc-transient',switchClosed:charge,emf:E,internalR:r,r1:R,capacitance:C};
    target={kind:'time',seconds:t};
    check('capVoltage',u,'V',1e-8,'U=U∞+(U₀−U∞)exp(−t/RC)');
    check('capCurrent',current,'A',1e-8,'I=(U∞−U)/(R+r)');
    check('capCharge',C*u,'C',1e-8,'Q=CU');
  }else if(intent.kind==='small-angle-pendulum'){
    const L=get('lengthL'),g=get('gravityG'),angle=get('initialAngleDeg');
    params={mode:'pendulum-compare',lengthL:L,gravityG:g,massM:get('massM'),initialAngleDeg:angle,dampingGamma:0,driveAccelAmp:0};
    // Composite Simpson integration of complete elliptic K(k), independent of
    // the simulation's RK4 and zero-crossing code.
    const k=Math.sin(angle*Math.PI/360),n=256,h=Math.PI/(2*n);
    let sum=0;for(let i=0;i<=n;i++)sum+=(i===0||i===n?1:i%2?4:2)/Math.sqrt(1-k*k*Math.sin(i*h)**2);
    const period=4*Math.sqrt(L/g)*sum*h/3;
    target={kind:'event',eventPrefix:'period-',deadlineSeconds:2.1*period};
    check('measuredPeriod',period,'s',2e-6,'T=4√(L/g) K(sin(θ₀/2))');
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
    verification:{version:'1.0',target,dtSeconds:1/120,checks},assumptions:template.assumptions};
}

export function exampleIntent(kind:IntentKind):ModelIntent{
  return {schemaVersion:'1.0',kind,confirmed:true,quantities:Object.fromEntries(INTENT_TEMPLATES[kind].fields.map(f=>[f.key,{value:f.example,unit:f.unit}]))};
}


const CandidateSchema=z.discriminatedUnion('status',[
  z.strictObject({schemaVersion:z.literal('1.0'),status:z.literal('candidate'),kind:z.enum(intentKinds),
    quantities:z.record(z.string().min(1).max(64),Quantity),unresolved:z.array(z.string().max(240)).max(12)}),
  z.strictObject({schemaVersion:z.literal('1.0'),status:z.literal('unsupported'),reason:z.string().trim().min(1).max(400)})
]);
export type IntentProposal=z.infer<typeof CandidateSchema>;
export function parseIntentProposal(raw:unknown):IntentProposal{
  const proposal=CandidateSchema.parse(raw);
  if(proposal.status==='unsupported')return proposal;
  const fields=INTENT_TEMPLATES[proposal.kind].fields;
  for(const [key,q] of Object.entries(proposal.quantities)){
    const f=fields.find(f=>f.key===key);
    if(!f)throw Error('候选含未知物理量：'+key);
    convert(q.value,q.unit,f.unit);
  }
  return proposal;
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
