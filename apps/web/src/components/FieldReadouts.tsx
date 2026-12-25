import type { ParamRecord } from '@physforge/sim-sdk';
import type { TelemetrySummary } from '../store/useClassroomStore.js';

// Loaded together when the teacher first opens a field, heat or wave class.
// Formatting and validity conditions are unchanged; no second sampling clock.
export default function FieldReadouts({modelId,params,telemetry}:{
  modelId:string;params:ParamRecord;telemetry:TelemetrySummary
}) {
  return modelId==='thermo-cycles-kinetic-md' ? (
          <section data-testid="f02-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  {params.mode==='kinetic-md-box' ? (
    <>
      <div data-testid="f02-status" className="font-semibold">二维硬盘 · 约化单位 · 无热浴</div>
      {([['gasCount','实际气体分子数',''],['particleCount','含花粉总数',''],['kineticEnergy','总动能 E*',''],['wallPressure','累计平均壁压 P*',''],['wallImpulseTotal','累计壁冲量 I*',''],['rmsSpeed','方均根速率 v*',''],['temperatureProxy','温度代理 kBT*',''],['maxwellKs','拟合 CDF 距离 D',''],['energyRelativeError','相对能量漂移',''],['maxPenetration','最大残余重叠（约化）',''],['collisions','圆盘碰撞计数','']] as readonly (readonly string[])[]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'f02-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{key==='wallPressure'&&telemetry.observables.pressureMeasured!==1?'尚未测量':typeof v==='number'&&Number.isFinite(v)?(['gasCount','particleCount','collisions'].includes(key!)?v.toFixed(0):key==='energyRelativeError'||key==='maxPenetration'?v.toExponential(3):v.toFixed(5))+(unit?' '+unit:''):'—'}</span></div>;})}
      <div className="text-[10px]">二维压强为累计壁冲量 / 周长 / 约化时间；不是 Pa。拟合偏差不是显著性检验。有限步长残余重叠可测，不宣称精确多体事件。</div>
    </>
  ) : (
    <>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 select-none">
          <span data-testid="f02-status" className="min-w-0 truncate font-semibold">{telemetry.observables.cycleValid===0?'无有效热机循环 · 保留输入':telemetry.observables.cycleValid===1?'单原子理想气体 · 静态解析路径':'等待状态'}</span>
          <span className="shrink-0 text-[10px] opacity-80 group-hover:opacity-100">说明 ▾</span>
        </summary>
        <p className="pt-0.5 text-[10px] leading-snug">{params.mode==='cycle-rect-pv'?'矩形最高温由实际角点决定；η 上限为同温区比较，非两热源可逆机。':'W>0 气体对外做功，Q>0 吸热；不为无效热源参数伪造效率。'}</p>
      </details>
      {telemetry.observables.cycleValid===1 && (
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
          {([['sumWJ','W','净功 W','J'],['qInJ','Qᵢₙ','吸热 Qᵢₙ','J'],['qOutJ','Qₒᵤₜ','放热量 Qₒᵤₜ','J'],['sumDuJ','ΔU','循环 ΔU','J'],['efficiencyPct','η','效率 η','%'],['carnotEfficiencyPct','上限','实际温区上限','%'],['minTemperatureK','Tₘᵢₙ','实际最低温','K'],['maxTemperatureK','Tₘₐₓ','实际最高温','K']] as readonly (readonly string[])[]).map(([key,shortLabel,fullLabel,unit])=>{const v=telemetry.observables[key!];return <div key={key} title={fullLabel} aria-label={fullLabel} className="flex min-w-0 items-baseline justify-between gap-1"><span className="shrink-0">{shortLabel}</span><span data-testid={'f02-'+key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(5)+(unit?' '+unit:''):'—'}</span></div>;})}
        </div>
      )}
    </>
  )}
</section>
        ) : modelId==='thermo-piston-gas-laws' ? (
          <section data-testid="f01-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  {params.mode==='stop-pin-cylinder' ? (
    <>
      <div data-testid="f01-status" className="font-semibold">{telemetry.observables.floating===1?'浮起 · 等压过程':'限位 · 等容过程'}</div>
      {([['pressureKPa','实际压强 P','kPa'],['volumeL','体积 V','L'],['temperatureK','温度 T','K'],['molesN','物质的量 n','mol'],['criticalTempK','临界温度 Tc','K'],['pinReactionN','卡口支持力','N'],['workByGasJ','气体对外做功 W','J'],['lastEventTime','最近临界事件时刻','s']] as readonly (readonly string[])[]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'f01-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(5)+(unit?' '+unit:''):'—'}</span></div>;})}
      <div className="text-[10px]">{'W>0 为气体膨胀对外做功；未指定热容，不推断热量。'}</div>
    </>
  ) : (
    <>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 select-none">
          <span data-testid="f01-status" className="min-w-0 truncate font-semibold">{params.mode==='mercury-tube-tilt'?telemetry.observables.overflowed===1?'溢出平衡 · 独立等温比较':'无溢出 · 独立等温比较':'定容储气罐 · 离散操作级次'}</span>
          <span className="shrink-0 text-[10px] opacity-80 group-hover:opacity-100">说明 ▾</span>
        </summary>
        <p className="pt-0.5 text-[10px] leading-snug">{params.mode==='mercury-tube-tilt'?'每个角度均从相同水平参考独立比较，不是溢出后可逆回流。':'理想等温、无死体积；不是封闭系统的功或真实时间动画。'}</p>
      </details>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
        {([['pressureKPa','P','实际压强 P','kPa'],['volumeL','V','体积 V','L'],['temperatureK','T','温度 T','K'],['molesN','n','物质的量 n','mol'],...(params.mode==='mercury-tube-tilt'?[['referenceAirCm','l₀','水平参考气柱 l₀','cm'],['airColumnCm','l','现气柱 l','cm'],['mercuryColumnCm','h','剩余水银柱 h','cm'],['spilledMercuryCm','溢出','溢出长度','cm']]:[['completedStrokes','k','已完成次数 k',''],['initialMolesN','n₀','初始物质的量 n₀','mol'],['transferredMolesN','Δn','净转移物质的量 Δn','mol']])] as readonly (readonly string[])[]).map(([key,shortLabel,fullLabel,unit])=>{const v=telemetry.observables[key!];return <div key={key} title={fullLabel} aria-label={fullLabel} className="flex min-w-0 items-baseline justify-between gap-1"><span className="shrink-0">{shortLabel}</span><span data-testid={'f01-'+key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(key==='completedStrokes'?0:5)+(unit?' '+unit:''):'—'}</span></div>;})}
      </div>
    </>
  )}
</section>
        ) : modelId==='optics-wave-interference' ? (
          <section data-testid="o01-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <details className="group">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 select-none">
      <span data-testid="o01-status" className="min-w-0 truncate font-semibold" style={{color:params.mode==='single-slit-grating'&&telemetry.observables.gratingValid===0?'#fb7185':'var(--pf-text)'}}>{params.mode==='single-slit-grating'?telemetry.observables.gratingValid===0?'无效几何：d<a':params.slitCountN===1?'单缝远场 · 无光栅级次':'多缝远场 · 归一化光强':params.mode==='thin-film-wedge'?'薄膜 · 近法线等幅双束':'牛顿环 · 球面精确弓高'}</span>
      <span className="shrink-0 text-[10px] opacity-80 group-hover:opacity-100">说明 ▾</span>
    </summary>
    <p className="pt-0.5 text-[10px] leading-snug">{params.mode==='single-slit-grating'?'横坐标 sin θ，非屏距；光强为相对值，未建模绝对照度。':'相对反射相移由开关设定；无吸收、近法线、等幅双束近似。颜色仅示意。'}</p>
  </details>
  {(() => {
    const rows = (params.mode==='thin-film-wedge'?[['wedgeFringeSpacingMm','Δx','mm'],['centerIntensity','中心 I/I₀','']]:params.mode==='newtons-rings'?[['newtonFirstDarkMm','r₁','mm'],['centerIntensity','中心 I/I₀','']]:telemetry.observables.gratingValid===0?[]:params.slitCountN===1?[['centerIntensity','中心 I/I₀','']]:[['missingOrderRatio','d/a',''],['gratingMaxOrder','最大级',''],['missingOrderCount','正缺级数',''],['firstMissingOrder','首缺级',''],['centerIntensity','中心 I/I₀','']]) as readonly (readonly string[])[];
    return rows.length > 0 ? (
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
        {rows.map(([k,label,unit])=>{const v=telemetry.observables[k!];return <div key={k} className="flex min-w-0 items-baseline justify-between gap-1 text-[11px]"><span className="truncate">{label}</span><span data-testid={'o01-'+k} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(['gratingMaxOrder','missingOrderCount','firstMissingOrder'].includes(k!)?0:5)+(unit?' '+unit:''):'—'}</span></div>;})}
      </div>
    ) : null;
  })()}
</section>
        ) : modelId==='em-transformer-grid' ? (
          <section data-testid="transformer-readouts" data-sample-time={telemetry.t} className="space-y-0.5 text-xs" style={{color:'var(--pf-text-muted)'}}>
  {telemetry.observables.operatingPointValid===0 && (
    <div className="font-semibold text-rose-400" data-testid="transformer-status">请求无有效工作点</div>
  )}
  <details className="group" open={telemetry.observables.operatingPointValid===0}>
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 select-none">
      <span className="min-w-0 truncate font-semibold" data-testid={telemetry.observables.operatingPointValid===0 ? undefined : 'transformer-status'}>{telemetry.observables.operatingPointValid===0?'无解明细':'稳态读数 · 功率因数 1'}</span>
      <span className="shrink-0 text-[10px] opacity-80 group-hover:opacity-100">详细 ▾</span>
    </summary>
    <p className="pt-0.5 text-[10px] leading-snug">{params.mode==='long-distance-grid'?'固定送端功率；受端可调匝比。零输入效率未定义；无解时只列请求，不列伪造测量值。':'理想一原双副；基准为指定户数、S 断开。R₀损耗不属于理想变压器。'}</p>
    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-0.5">
    {(telemetry.observables.operatingPointValid===0?
      [['requestedPowerW','请求 P','W'],['maxPowerW','无源上限','W'],['requestedCurrentA','请求 I','A'],['requestedLossW','请求 I²R','W']]:
      params.mode==='long-distance-grid'?
      [['lineVoltageV','送端 U','V'],['lineCurrentA','线电流 I','A'],['voltageDropV','压降 ΔU','V'],['u2','受端 U₂','V'],['u3','用户 U₃','V'],['pInW','输出 P₀','W'],['pLineLossW','线损 ΔP','W'],['pUserW','用户 P','W'],['efficiencyPct','效率 η','%']]:
      [['uSourceV','电源 U₀','V'],['u1','原边 U₁','V'],['i1','原边 I₁','A'],['u2','副2 U₂','V'],['i2','副2 I₂','A'],['u3','副3 U₃','V'],['i3','副3 I₃','A'],['pInW','总功率 P₀','W'],['pTransformerInW','原边 P₁','W'],['pLineLossW','R₀损耗','W'],['pUserW','副边 P','W'],['efficiencyPct','效率 η','%']]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex min-w-0 items-baseline justify-between gap-1 text-[11px]"><span className="truncate">{label}</span><span data-testid={'transformer-'+key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)&&(key!=='efficiencyPct'||telemetry.observables.efficiencyDefined===1)?v.toFixed(2)+' '+unit:'—'}</span></div>;})}
    </div>
  </details>
  </section>
        ) : modelId==='wave-2d-ripple-fdtd' ? (
          <section data-testid="ripple-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="ripple-status" className="font-semibold">{telemetry.observables.geometryValid===0?'无有效几何 · 请求未执行':(telemetry.observables.screenAverageSamples??0)===0?'传播/等待 · 均方测量尚未开始':'实际屏幕均方采样中'}</div>
  {([['fieldTime','实际场时刻','s'],['fieldLag','未积分余量','s'],['solverDt','内部步长','s'],['stepsRun','内部步数',''],['courantNumber','实际 CFL',''],['incidentWavelength','入射波长','m'],['frequency','源频率','Hz'],['widthMeters','实际开口/障碍宽','m'],['separationMeters','实际双缝中心距','m'],['transmittedWavelength','低速介质波长（理论）','m'],['transmittedSpeed','低速介质波速','m/s'],['maxAmplitude','实际全场峰值','u'],['screenDistance','壁至屏距离','m'],['averageStartTime','计划测量窗起点','s'],['screenAverageSamples','实际平均样本数',''],['screenAverageDuration','实际平均时长','s'],['centerScreenDisplacement','屏中心瞬时位移','u'],['centerScreenIntensity','屏中心均方位移','u²'],['peakScreenIntensity','屏上峰值均方位移','u²']] as const).filter(([k])=>['fieldTime','solverDt','courantNumber','screenAverageSamples','centerScreenIntensity'].includes(k)||telemetry.observables[k]!==undefined).map(([k,label,unit])=>{const value=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'ripple-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof value==='number'&&Number.isFinite(value)?(['stepsRun','screenAverageSamples'].includes(k)?value.toFixed(0):['solverDt','fieldLag','centerScreenIntensity','peakScreenIntensity'].includes(k)?value.toFixed(5):value.toFixed(3))+(unit?' '+unit:''):'—'}</span></div>;})}
  <div className="text-[10px]">u 为归一化标量位移；⟨u²⟩ 为有限测量窗均方值，并非能流或稳态证明。固定物理色标；海绵边界非无反射 PML。</div>

</section>
        ) : modelId==='wave-vibration-coupling' ? (
          <section data-testid="wave-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="wave-status" className="font-semibold">{params.mode==='doppler'?(telemetry.observables.probeSampleDefined===0?'源点/焦散 · 无定义':(telemetry.observables.arrivalCount??0)===0?'波尚未到达固定接收点':(telemetry.observables.arrivalCount??0)>1?'双分支叠加 · 无单一接收频率':'单支延迟接收'):params.mode==='interference'?'已到达波源 '+(telemetry.observables.activeCount??0)+'/2':params.mode==='standing'?'驻波 · 固定空间包络':'行波 · 固定质点'}</div>
  {([['waveSpeed','波速 c','m/s'],['probeY','实际位移 yP','m'],['probeVy','实际振动速度 vy','m/s'],['probeAy','实际振动加速度 ay','m/s²'],['analyticalAmplitude','局部振幅','m'],['spatialSlope','有符号空间斜率',''],['arrivalTime','首次到达时间','s'],['signedPathDifference','有符号波程差 r₂−r₁','m'],['phaseAtProbeDeg','两源到齐后的相差','°'],['sourceSpeed','波源速度','m/s'],['localFrequencyHz','单支接收频率','Hz'],['machAngleDeg','马赫半顶角','°'],['emittedCount','累计发射标记数','']] as const).filter(([k])=>['waveSpeed','probeY','probeVy','probeAy'].includes(k)||k==='localFrequencyHz'&&params.mode==='doppler'||telemetry.observables[k]!==undefined).map(([k,label,unit])=>{const v=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'wave-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(k==='emittedCount'?0:3)+(unit?' '+unit:''):'—'}</span></div>;})}
  <div className="text-[10px]">{params.mode==='doppler'?'等幅标量信号；不含声压、扩散衰减或真实激波强度。':params.mode==='interference'?'瞬时位移颜色不等于稳定振幅。只有两波到达处有稳定条纹。':params.mode==='standing'?'包络为 ±2A|sin(kx)|，横坐标 x 与时间 t 不可混用。':'传播方向不是质点振动方向；起振前静止。'}</div>

</section>
  ) : null;
}
