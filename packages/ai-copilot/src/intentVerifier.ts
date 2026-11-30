import {resolvePluginParams,type InvariantReport,type PhysicsEvent,type SceneDSL,type ParamRecord} from '@physforge/sim-sdk';
import {loadSimulationById,type AnySimulationPlugin} from '@physforge/simulations/catalog';
import {compileModelIntent,type CompiledIntent,type VerificationSpec} from './modelIntent.js';

export interface VerifiedCheck{
  readonly observable:string;readonly expected:number|null;readonly actual:number|null;readonly unit:string;
  readonly tolerance:number;readonly formula:string;readonly passed:boolean;readonly eventValue?:VerificationSpec['checks'][number]['eventValue'];
}
export interface IntentVerificationResult{
  readonly schemaVersion:'1.0';readonly status:'verified'|'rejected';
  readonly compiled:CompiledIntent|null;readonly scene:SceneDSL|null;readonly modelVersion:string|null;
  readonly actualTimeSeconds:number;readonly steps:number;readonly event:PhysicsEvent|null;
  readonly checks:readonly VerifiedCheck[];readonly invariants:readonly InvariantReport[];
  readonly defaults:Readonly<ParamRecord>;readonly errors:readonly string[];
}
const MAX_STEPS=6000;
function errorText(error:unknown){return error instanceof Error?error.message:'未知验证错误';}
export async function verifyModelIntent(raw:unknown,
  options:{pluginResolver?:(id:string)=>Promise<AnySimulationPlugin|undefined>;candidate?:unknown;signal?:AbortSignal}={}):Promise<IntentVerificationResult>{
  let compiled:CompiledIntent|null=null,scene:SceneDSL|null=null,modelVersion:string|null=null;
  let actualTimeSeconds=0,steps=0,event:PhysicsEvent|null=null;
  let checks:VerifiedCheck[]=[],invariants:InvariantReport[]=[],defaults:ParamRecord={};
  const errors:string[]=[];
  const result=():IntentVerificationResult=>({schemaVersion:'1.0',status:errors.length?'rejected':'verified',
    compiled,scene,modelVersion,actualTimeSeconds,steps,event,checks,invariants,defaults,errors});
  try{
    compiled=compileModelIntent(raw);
    if(options.signal?.aborted)throw Error('验证已取消。');
    const plugin=await (options.pluginResolver??loadSimulationById)(compiled.scene.modelId);
    if(options.signal?.aborted)throw Error('验证已取消。');
    if(!plugin||plugin.meta.id!==compiled.scene.modelId)throw Error('缺少指定模型。');
    modelVersion=plugin.meta.version;
    const requested=compiled.scene.params;
    const params=resolvePluginParams(plugin.paramSchema,requested);
    for(const [key,value] of Object.entries(requested)){
      if(!Object.hasOwn(params,key)||params[key]!==value)throw Error('引擎参数不支持或被隐式改写：'+key);
    }
    // The optional candidate is untrusted. Never let an LLM choose another
    // model or replace confirmed conditions, including inactive defaults.
    if(options.candidate!==undefined){
      const candidate=options.candidate;
      if(!candidate||typeof candidate!=='object'||Array.isArray(candidate))throw Error('候选场景不是对象。');
      const c=candidate as Record<string,unknown>;
      if(c.schemaVersion!=='2.0'||c.modelId!==compiled.scene.modelId||!c.params||typeof c.params!=='object'||Array.isArray(c.params))
        throw Error('候选模型与已确认意图不一致。');
      for(const [key,value] of Object.entries(requested))if(!Object.hasOwn(c.params,key)||(c.params as Record<string,unknown>)[key]!==value)
        throw Error('候选遗漏或更改已确认条件：'+key);
      for(const [key,value] of Object.entries(c.params))if(!Object.hasOwn(params,key)||params[key]!==value)
        throw Error('候选含未确认参数：'+key);
      // Layers, notes, preset and frames are not applied from untrusted text.
    }
    defaults=Object.fromEntries(Object.entries(params).filter(([key])=>!Object.hasOwn(requested,key)));
    const target=compiled.verification.target,dt=compiled.verification.dtSeconds;
    const staticModel=(typeof plugin.timeSemantics==='function'?plugin.timeSemantics(params):plugin.timeSemantics)==='static-analytic';
    if(target.kind!=='initial'&&staticModel!==(target.kind==='static'))throw Error('模型时间语义与目标不一致。');
    scene={...compiled.scene,params};
    const initial=plugin.engine.createInitialState(params);
    let state=initial;
    const observe=()=>{
      const obs=plugin.engine.computeObservables(state,params);
      if(!Object.values(obs).every(Number.isFinite)||obs.solutionDefined===0)throw Error('引擎返回无定义或非有限物理量。');
      if(Object.hasOwn(obs,'t')&&Math.abs(obs.t!-actualTimeSeconds)>1e-8)throw Error('观测时间与实际推进时间不一致。');
      return obs;
    };
    try{
      observe();
      if(target.kind==='initial'){
        // Observe genuine initialized state; no invented elapsed time.
      }else if(target.kind==='static'){
        const next=plugin.engine.step(state,params,dt);state=next.nextState;steps=1;
        if(next.advancedTime!==0||next.halt!==true||next.events.length!==0)throw Error('静态模型错误推进时间。');
      }else{
        const deadline=target.kind==='time'?target.seconds:target.deadlineSeconds;
        while(actualTimeSeconds<deadline-1e-12){
          if(options.signal?.aborted)throw Error('验证已取消。');
          if(++steps>MAX_STEPS)throw Error('超过验证步数预算。');
          const h=Math.min(dt,deadline-actualTimeSeconds);
          const next=plugin.engine.step(state,params,h);state=next.nextState;
          const elapsed=next.advancedTime??h;
          if(!Number.isFinite(elapsed)||elapsed<=0||elapsed>h+1e-12)throw Error('引擎实际推进时间非法。');
          const before=actualTimeSeconds;actualTimeSeconds+=elapsed;
          observe();
          if(next.events.some(e=>!Number.isFinite(e.time)||e.time<before-1e-8||e.time>actualTimeSeconds+1e-8))throw Error('事件时间越界。');
          if(target.kind==='event'){
            event=next.events.find(e=>target.eventPrefix==='period-'?e.id.startsWith(target.eventPrefix):e.id===target.eventPrefix)??null;
            if(event){
              if(target.eventPrefix==='m04-impact'&&(next.halt!==true||Math.abs(event.time-actualTimeSeconds)>1e-9))
                throw Error('撞击事件未在实际终止时刻发生。');
              break;
            }
          }
          if(next.halt)break;
        }
        if(target.kind==='time'&&Math.abs(actualTimeSeconds-target.seconds)>1e-9)throw Error('未到达指定物理时刻。');
        if(target.kind==='event'&&!event)throw Error('在预算时间内未观察到目标事件。');
        if(target.kind==='event'&&target.expectedEventTimeSeconds!==undefined&&
          (!event||Math.abs(event.time-target.expectedEventTimeSeconds)>(target.eventTimeToleranceSeconds??0)))
          throw Error('独立目标事件时刻校验失败。');
      }
      const obs=observe();
      invariants=plugin.engine.checkInvariants?.(state,initial,params)??[];
      if(!invariants.length)errors.push('缺少引擎守恒律报告。');
      for(const inv of invariants)if(!inv.passed||!Number.isFinite(inv.measuredError)||!Number.isFinite(inv.tolerance)||
        inv.measuredError<0||inv.tolerance<0||inv.measuredError>inv.tolerance)errors.push('引擎不变量失败：'+inv.name);
      checks=compiled.verification.checks.map(check=>{
        const present=Object.hasOwn(obs,check.observable),actual=present?obs[check.observable]!:null;
        const eventActual=check.eventValue==='time'?event?.time:check.eventValue==='position-x'?event?.position?.x:
          check.eventValue==='position-y'?event?.position?.y:event?.metrics?.[check.observable];
        const eventMatch=target.kind!=='event'||(eventActual!==undefined&&eventActual===actual);
        const passed=eventMatch&&(check.expected===null?!present:actual!==null&&Number.isFinite(actual)&&Math.abs(actual-check.expected)<=check.tolerance);
        if(!passed)errors.push('独立物理校验失败：'+check.observable);
        return {...check,actual,passed};
      });
    }finally{plugin.engine.disposeState?.(state);}
  }catch(error){errors.push(errorText(error));}
  if(!errors.length&&(!compiled||checks.length!==compiled.verification.checks.length||!checks.length))errors.push('没有完整独立校验。');
  return result();
}
