import React, { useMemo, useState } from 'react';
import { measuredTrace, measureInterval, type ParamRecord, type Reading, type ReadingContext,
  type TelemetryChannelSpec } from '@physforge/sim-sdk';

interface LensProps {
  frames: readonly Reading[];
  channels: readonly TelemetryChannelSpec[];
  modelId: string;
  version: string;
  params: ParamRecord;
  masked: boolean;
  onLocate: (index: number) => boolean;
}

const fmt = (v: number) => Number(v.toPrecision(6)).toString();
const style = `
.pf-interval{container-type:inline-size;min-width:0;border:1px solid var(--pf-border);border-radius:14px;background:var(--pf-surface-elevated);color:var(--pf-text);padding:14px;line-height:1.55;font-size:14px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pf-interval .lens-head,.pf-interval .lens-cursor{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.pf-interval .lens-head{justify-content:space-between}
.pf-interval h3{font-size:16px;font-weight:650}
.pf-interval :is(button,select){border:1px solid var(--pf-border);background:var(--pf-bg);color:var(--pf-text);border-radius:8px;min-height:40px;padding:6px 10px;max-width:100%;cursor:pointer}
.pf-interval :is(button,input,select):focus-visible{outline:2px solid var(--pf-accent);outline-offset:2px}
.pf-interval .lens-chart{background:var(--pf-bg);border-radius:10px;padding:10px 12px;margin:12px 0}
.pf-interval .lens-track{display:block;width:100%;height:clamp(100px,16cqw,155px);touch-action:pan-y;cursor:crosshair}
.pf-interval .lens-axis{display:flex;justify-content:space-between;flex-wrap:wrap;color:var(--pf-text-muted);font-size:12px}
.pf-interval .lens-cursor{margin-top:8px}
.pf-interval .lens-cursor input{flex:1;min-width:90px;width:90px;height:36px;cursor:pointer;accent-color:var(--pf-accent)}
.pf-interval .lens-cursor output{min-width:12em}
.pf-interval .lens-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:14px 0}
.pf-interval .lens-metrics>div{background:var(--pf-bg);padding:10px;border-radius:8px}
.pf-interval .lens-metrics dt,.pf-interval .lens-note{color:var(--pf-text-muted);font-size:13px}
.pf-interval .lens-metrics dd{font-weight:600;font-size:16px}
.pf-interval .lens-pin-a{color:#7dd3fc}.pf-interval .lens-pin-b{color:#fcd34d}
[data-theme=projector] .pf-interval .lens-pin-a{color:#075985}
[data-theme=projector] .pf-interval .lens-pin-b{color:#92400e}
@container(max-width:620px){.pf-interval .lens-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.pf-interval .lens-cursor output{width:100%}}
@container(max-width:270px){.pf-interval .lens-metrics{grid-template-columns:1fr}}
`;

/** A trace holds numbers, never the engine or a reference to a mutable camera.
 * No interpolation or time-as-array-index approximation at the cursor. */
export function IntervalLens({ frames, channels, modelId, version, params, masked, onLocate }: LensProps) {
  const [channel, setChannel] = useState(channels[0]?.key ?? '');
  const [start,setStart] = useState(0);
  const [end,setEnd] = useState(frames.length-1);
  const [notice,setNotice] = useState('');
  const chosen = channels.find(c=>c.key===channel);
  const data = useMemo(()=>{
    if (masked) return { error:'当前为预测遮罩，揭晓后再查看采样。' };
    if (!chosen) return { error:'当前课堂没有可测量通道。' };
    const ctx: ReadingContext = { modelId, modelVersion:version, params, units:{[channel]:chosen.unit} };
    try { return { trace:measuredTrace(frames,channel,ctx) }; }
    catch (e) { return { error:e instanceof Error ? e.message : '请重新采样。' }; }
  },[masked,chosen,channel,modelId,version,params,frames]);
  const picker = <div className="lens-head"><h3>两点测量</h3>
    <select data-testid="interval-channel" aria-label="测量通道" value={channel} onChange={e=>setChannel(e.target.value)}>
      {channels.map(c=><option key={c.key} value={c.key}>{c.label}{c.unit?' · '+c.unit:''}</option>)}
    </select>
  </div>;
  if (!data.trace || !chosen) return <section className="pf-interval" data-testid="interval-lens">
    <style>{style}</style>{!masked && picker}<p role="status">{data.error}</p></section>;
  const { samples, bounds:[lo,hi] }=data.trace, last=samples.length-1;
  const a=Math.max(0,Math.min(start,last-1)), b=Math.min(last,Math.max(end,a+1));
  const firstT=samples[0]!.t, lastT=samples[last]!.t;
  const x=(i:number)=>10+600*(samples[i]!.t-firstT)/(lastT-firstT);
  const y=(i:number)=>hi===lo ? 80 : 148-136*((samples[i]!.y-lo)/(hi-lo));
  const path=samples.map((_,i)=>x(i).toFixed(3)+','+y(i).toFixed(3)).join(' ');
  let metrics;
  const unit = chosen.unit || '1';
  try {
    const r=measureInterval(data.trace,a,b);
    metrics=<><dl className="lens-metrics">
      {([['时间差 Δt',r.duration,'s'],['变化量 Δy',r.change,unit],['割线斜率',r.secant,'('+unit+')/s'],['有向面积 ≈',r.trapezoid,'('+unit+')·s']] as const)
        .map(([title,value,suffix],i)=><div key={title}><dt>{title}</dt>
          <dd data-testid={'interval-metric-'+i} data-value={value}>{fmt(value)} <small>{suffix}</small></dd></div>)}
      </dl>
      <p className="lens-note">A → B 共 {b-a+1} 个仿真样本，步距 {fmt(r.minStep)} 至 {fmt(r.maxStep)} s。斜率是区间平均变化率，不是瞬时值；面积按实际时刻作梯形求和，包含负值，不等同于连续精确积分。快速振荡或突变可能漏采，请缩短区间并核对原模型。</p></>;
  } catch(e) { metrics=<p role="status">{e instanceof Error?e.message:'无法计算此区间。'}</p>; }
  function place(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button!==0) return;
    const rect=event.currentTarget.getBoundingClientRect();
    const click=(event.clientX-rect.left)/rect.width*620;
    let nearest=0;
    for (let i=1;i<=last;i++) if (Math.abs(x(i)-click)<Math.abs(x(nearest)-click)) nearest=i;
    if (Math.abs(x(a)-click)<=Math.abs(x(b)-click)) setStart(Math.min(nearest,b-1));
    else setEnd(Math.max(nearest,a+1));
  }
  return <section className="pf-interval" data-testid="interval-lens">
    <style>{style}</style>{picker}
    <div className="lens-chart">
      <div className="lens-axis"><span>{chosen.label} · {unit}</span><span>最大 {fmt(hi)}</span></div>
      <svg className="lens-track" viewBox="0 0 620 160" preserveAspectRatio="none" role="img"
        aria-label={chosen.label+' 对时间的采样折线，点按移动最近的游标'} onPointerDown={place}>
        <rect x={x(a)} y={2} width={x(b)-x(a)} height={156} fill="var(--pf-accent)" opacity=".105"/>
        {[12,46,80,114,148].map(v=><line key={v} x1={10} x2={610} y1={v} y2={v} stroke="var(--pf-border)" strokeDasharray="3 5"/>)}
        {lo<0&&hi>0&&<line x1={10} x2={610} y1={148+136*lo/(hi-lo)} y2={148+136*lo/(hi-lo)}
          stroke="var(--pf-text-muted)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
        <polyline points={path} fill="none" stroke="var(--pf-accent)" strokeWidth={2} vectorEffect="non-scaling-stroke"/>
        {[a,b].map((i,n)=><g key={n} className={'lens-pin-'+(n?'b':'a')} stroke="currentColor">
          <line x1={x(i)} x2={x(i)} y1={2} y2={158} vectorEffect="non-scaling-stroke" strokeWidth={2}/>
          <circle cx={x(i)} cy={y(i)} r={5} fill="currentColor"/></g>)}
      </svg>
      <div className="lens-axis"><span>{fmt(firstT)} s</span><span>最小 {fmt(lo)}</span><span>{fmt(lastT)} s</span></div>
    </div>
    {([a,b] as const).map((i,n)=>{
      const k=n?'B':'A', p=samples[i]!;
      return <div className="lens-cursor" key={k}><strong className={'lens-pin-'+k.toLowerCase()}>{k}</strong>
        <input type="range" aria-label={'移动游标 '+k} data-testid={'interval-'+k} step={1}
          min={n?a+1:0} max={n?last:b-1} value={i} onChange={e=>(n?setEnd:setStart)(Number(e.target.value))}/>
        <output className="tabular-nums" data-testid={'interval-sample-'+k} data-t={p.t} data-y={p.y}>{fmt(p.t)} s · {fmt(p.y)} {unit}</output>
        <button type="button" data-testid={'interval-locate-'+k} onClick={()=>setNotice(onLocate(i)?'':'课堂已改变，请重新采样。')}>回看 {k}</button>
      </div>;
    })}
    {notice&&<p role="status">{notice}</p>}
    {metrics}
  </section>;
}
