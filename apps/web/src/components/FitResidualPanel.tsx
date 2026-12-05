import {useEffect,useMemo,useState} from 'react';
import {PhaseXYPlotter,summarizeResiduals,type CsvExperimentRecord} from '@physforge/analysis-lab';

export function FitResidualPanel({record,darkTheme}:{record:CsvExperimentRecord;darkTheme:boolean}){
  const [selected,setSelected]=useState<number|null>(null),[page,setPage]=useState(0);
  const samples=record.fit.samples,pageSize=25;
  const summary=useMemo(()=>summarizeResiduals(record),[record]);
  const points=useMemo(()=>samples.map(s=>({x:s.x,y:s.residual})),[samples]);
  useEffect(()=>{setSelected(null);setPage(0);},[record]);
  const select=(i:number|null)=>{if(i===null)return;setSelected(i);setPage(Math.floor(i/pageSize));};
  const current=selected===null?null:samples[selected];
  const count=Math.ceil(samples.length/pageSize);
  return <section className="pf-sec-card space-y-2 p-3" data-testid="lab-residual-panel">
    <h3 className="font-semibold text-sm">残差诊断 · Y − 预测值</h3>
    <p data-testid="lab-residual-summary" className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>
      n={summary.count} · 均值 {summary.mean.toExponential(3)} · 最大绝对残差 {summary.maxAbsolute.toExponential(3)}（记录 {summary.worstRecord}） · 单位 {record.selection.y.unit??'未知'}
    </p>
    <PhaseXYPlotter responsive points={points} xLabel={record.selection.x.header} yLabel={'残差 ('+(record.selection.y.unit??'未知')+')'}
      title="残差散点 · 零线参考" pointMode="scatter" zeroBaseline activeIndex={selected} onHoverIndex={select}
      darkTheme={darkTheme} width={760} height={220} testId="lab-residual-plot"/>
    <div data-testid="lab-residual-selected" className="pf-sec-mono text-xs break-words">
      {current?'记录 '+current.record+' · X='+current.x+' · Y='+current.y+' · 预测='+current.predicted.toPrecision(8)+' · 残差='+current.residual.toPrecision(8):'悬停散点或选择原始记录，定位同一拟合样本。'}
    </div>
    <div className="flex items-center justify-between gap-2 text-xs">
      <button type="button" disabled={page===0} onClick={()=>setPage(p=>p-1)} className="pf-sec-btn px-2 py-1">上一页</button>
      <span className="pf-sec-mono">{page+1} / {count} 页 · {samples.length} 条有效样本</span>
      <button type="button" disabled={page+1>=count} onClick={()=>setPage(p=>p+1)} className="pf-sec-btn px-2 py-1">下一页</button>
    </div>
    <div className="overflow-auto max-h-52">
      <table className="pf-sec-mono w-full text-xs text-left">
        <thead><tr className="border-b pf-sec-divider"><th>原始记录</th><th>X</th><th>Y</th><th>预测</th><th>残差</th></tr></thead>
        <tbody>{samples.slice(page*pageSize,(page+1)*pageSize).map((s,i)=><tr key={s.record}
          className={selected===page*pageSize+i?'pf-sec-badge-cyan':''}>
          <td><button type="button" data-testid={'lab-residual-row-'+s.record} onClick={()=>select(page*pageSize+i)}
            className="underline px-1 py-1 cursor-pointer">{s.record}</button></td>
          <td>{s.x.toPrecision(5)}</td><td>{s.y.toPrecision(5)}</td><td>{s.predicted.toPrecision(5)}</td><td>{s.residual.toPrecision(5)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>残差结构可提示模型失配或数据问题，不证明统计假设成立；未自动删除异常值。</p>
  </section>;
}
