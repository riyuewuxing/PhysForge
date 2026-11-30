import {z} from 'zod';
import type {ParamRecord,SceneDSL} from '@physforge/sim-sdk';

export const intentKinds=['horizontal-conveyor','rc-charge','rc-discharge','small-angle-pendulum','photoelectric','two-car-kinematics','incline-projectile-impact','ac-sine-resistive','ac-half-wave-resistive','compton-free-electron','lc-undamped','pendulum-period','pendulum-first-upward','rc-lab-charge','rc-lab-equivalent-charge','rc-lab-discharge'] as const;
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
  readonly target:{readonly kind:'time';readonly seconds:number}|{readonly kind:'event';readonly eventPrefix:'period-'|'m04-impact'|'first-upward-zero';readonly deadlineSeconds:number;readonly expectedEventTimeSeconds?:number;readonly eventTimeToleranceSeconds?:number}|{readonly kind:'static'};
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
    m:{cm:.01,mm:.001},kg:{g:.001},s:{ms:.001},F:{mF:.001,'μF':1e-6,'µF':1e-6,uF:1e-6},
    'Ω':{'kΩ':1000,'mΩ':.001},nm:{m:1e9,'μm':1000,'µm':1000,pm:.001},'m/s':{'km/h':1/3.6},
    '°':{rad:180/Math.PI},eV:{J:1/1.602176634e-19},V:{mV:.001},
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
    verification:{version:'1.0',target,dtSeconds:1/120,checks},assumptions:template.assumptions};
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
