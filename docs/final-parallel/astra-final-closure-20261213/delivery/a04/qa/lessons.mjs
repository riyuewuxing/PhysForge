// MIT. Independent classroom kit; no production origin or account.
import fs from 'node:fs';
import A from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {startSubpathServer,basePrefix,isAllowedRequest,launchBrowser} from './server.mjs';
const {PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_HOST:host}=process.env;
const m=JSON.parse(fs.readFileSync('evidence/mount.json'));A.equal(m.product,product);A.equal(m.source,build);A.equal(basePrefix,m.base);
const pack={"id":"pack-em-lc-rlc-oscillation","version":"1.0.0","title":"从能量交换到谐振：电流什么时候最大？","curriculum":{"textbook":"人教版 选择性必修第二册","chapter":"第四章 电磁振荡与电磁波","section":"电磁振荡；拓展：阻尼与受迫响应","curriculumTags":["物理观念","科学思维","科学探究"],"difficulty":"高三一轮","learningObjectives":["用电荷的变化率判断电流方向，按电场能与磁场能核对相位。","区分无源衰减、受迫瞬态和稳态幅值，检验谐振公式的适用条件。"]},"poeWorksheets":[{"id":"poe-rlc-energy","title":"电容器放完电，电路就安静了吗？","modelId":"em-lc-rlc-oscillation","presetId":"lc-free-energy-exchange","predictPrompt":"在理想 LC 回路里，电荷第一次减到零时，电流大小和两类能量各怎样？","observeSteps":["记录 q₀=0.5 C，L=0.25 H，C=0.1 F。令 i=dq/dt，先画出第一段趋势。","播放约一秒后暂停。在第一次 q 过零附近读 i，和 t=0 时的电场能比较。","只把 C 改为 0.4 F，比较两个周期以及起始能量。"],"explainPrompt":"为什么 q 过零时电流大小最大，而电流为零时电荷量的绝对值最大？","conclusionSummary":"由 q²/(2C)+Li²/2=常量可知，第一次过零时能量全在磁场中，i≈−3.16 A。C 变为四倍，周期加倍，固定 q₀ 下的初始能量变为四分之一。"},{"id":"poe-rlc-singular","title":"无电阻时，能直接套用 Iₘ=Uₘ/R 吗？","modelId":"em-lc-rlc-oscillation","presetId":"lc-lossless-resonance","predictPrompt":"令驱动频率等于固有频率，回路初始储能为零。第一个周期结束时，电流会无限大吗？","observeSteps":["检查电阻为零，初始电荷、电流为零，驱动为 Uₘcos(ωt)。","对比 t≈T、2T、3T 的电流峰值附近读数。再令驱动幅值为零，重新观察。"],"explainPrompt":"为什么不能把有限电阻时的稳态公式直接外推至零电阻？","conclusionSummary":"有驱动的理想精确谐振不存在有界周期稳态；有限时刻电流有限，包络线性增长。零驱动且零初态则始终静止。"}],"variantQuestions":[{"id":"q-rlc-origin","tier":"基础","stem":"理想 LC 回路，电荷以选定极板上的正电荷为正，初始 q=0.5 C、i=0，L=0.25 H、C=0.1 F。起始电场能和电容电压是多少？","options":["0.625 J，5 V","1.25 J，5 V","1.25 J，2 V","2.5 J，2 V"],"answer":"B","analysis":"U=q/C=5 V，电场能为 qU/2=1.25 J。不能把 qU 直接当作储能。","modelId":"em-lc-rlc-oscillation","presetId":"lc-free-energy-exchange","verification":{"verified":true,"verifier":"physics-core","tolerance":0.000001,"simDurationSec":0,"expectedMetrics":{"energyElectricJ":1.25,"uCapV":5,"currentI":0,"energyMagneticJ":0}}},{"id":"q-rlc-phase","tier":"母题","stem":"理想 LC 回路取 L=0.25 H、C=0.1 F，q(0)=0.5 C，i(0)=0，电流正向取 i=dq/dt。在 t=0.25 s，哪项最接近实际状态？","options":["i=0，总能量为零","i≈+3.16 A，磁场能最大附近","i≈−3.16 A，磁场能最大附近","i≈−3.16 A，电场能最大附近"],"answer":"C","analysis":"ω₀=√40 rad/s，q=0.5 cos(ω₀t)，i=−0.5ω₀ sin(ω₀t)。0.25 s 略超过四分之一周期，极板电荷已变号，电流仍为负。","modelId":"em-lc-rlc-oscillation","presetId":"lc-free-energy-exchange","verification":{"verified":true,"verifier":"physics-core","tolerance":0.000001,"simDurationSec":0.25,"expectedMetrics":{"chargeQ":-0.005171159452604613,"currentI":-3.162108531406952,"totalEmEnergyJ":1.25,"naturalPeriod":0.99345882657961,"energyMagneticJ":1.249866295549579}}},{"id":"q-rlc-boundary","tier":"进阶","stem":"无源 RLC 串联回路的 L=C=0.25（均用 SI 单位），R=2 Ω，q(0)=0.5 C，i(0)=0。t=0.5 s 时电荷为何值？","options":["−0.5e⁻² C","0.5e⁻² C","0 C","1.5e⁻² C"],"answer":"D","analysis":"R/(2L)=1/√(LC)=4 s⁻¹，特征根重合。由初态得 q=0.5(1+4t)e⁻⁴ᵗ，i=−8te⁻⁴ᵗ。电荷始终从正侧趋近零。","modelId":"em-lc-rlc-oscillation","presetId":"rlc-critical-decay","verification":{"verified":true,"verifier":"physics-core","tolerance":0.000001,"simDurationSec":0.5,"expectedMetrics":{"dampingRegime":2,"chargeQ":0.20300292485491905,"currentI":-0.5413411329464508,"energyResidualJ":0}}},{"id":"q-rlc-drive","tier":"进阶","stem":"R=2 Ω、L=0.25 H、C=0.1 F 的串联回路接峰值 10 V 正弦电源，频率等于谐振频率。电流稳态峰值为多少？","options":["5 A","10 A","2.5 A","初始电流为零，故永远为零"],"answer":"A","analysis":"谐振时 X_L=X_C，阻抗模为 R。5 A 是稳态峰值，不是接通瞬间的电流，更不是有效值。","modelId":"em-lc-rlc-oscillation","presetId":"rlc-series-resonance-peak","verification":{"verified":true,"verifier":"physics-core","tolerance":0.000001,"simDurationSec":0,"expectedMetrics":{"responseKind":1,"impedanceMag":2,"referenceCurrentPeak":5,"currentI":0}}},{"id":"q-rlc-limit","tier":"压轴","stem":"理想零电阻回路取 L=0.25 H、C=0.1 F，零初态。电压为 10 cos(√40 t) V。求 t=0.5 s 的电流，正向按 i=dq/dt。","options":["无限大","0 A","约 −10.06 A","约 +10.06 A"],"answer":"C","analysis":"方程 q″+40q=40cos(√40 t) 的零初态解为 q=(20/√40)t sin(√40 t)。求导可得 i=(20/√40)sin(√40 t)+20t cos(√40 t)。有限时间内电流有限，不能使用有阻稳态公式。","modelId":"em-lc-rlc-oscillation","presetId":"lc-lossless-resonance","verification":{"verified":true,"verifier":"physics-core","tolerance":0.000001,"simDurationSec":0.5,"expectedMetrics":{"responseKind":3,"currentI":-10.063267798482645,"chargeQ":-0.0327035348446935,"jouleHeatJ":0}}}],"misconceptions":[{"id":"mis-rlc-zero","title":"“谐振就一定有电流”","misconception":"只要频率等于固有频率，电路就会自己起振。","scientificConcept":"共振只规定频率关系。无驱动、零初态的线性齐次方程唯一解为零，谐振条件不会提供能量。","counterExampleModelId":"em-lc-rlc-oscillation","counterExamplePresetId":"lc-zero-excitation","diagnosticQuestion":"没有外界做功、初始也不储能，电场能和磁场能能否凭空增加？"}]};
const scenes=[{"schemaVersion":"2.0","modelId":"em-lc-rlc-oscillation","presetId":"lc-period-quadruple-c","title":"周期探究：电容变为四倍，频率怎样变？","params":{"mode":"lc-undamped","inductanceH":0.25,"capacitanceF":0.4,"resistanceR":0,"initialChargeC":0.5,"driveVoltAmpUm":0,"driveOmega":4},"visibleLayers":["circuit","energyBars","phasorPlot"],"notes":"保持 L=0.25 H 和 q₀=0.5 C，将 C 从 0.1 F 调到 0.4 F。比较电荷两次同向过零的时间差。周期变为两倍，而相同初始电荷下的总能量只有原来的四分之一。"},{"schemaVersion":"2.0","modelId":"em-lc-rlc-oscillation","presetId":"rlc-return-no-crossing","title":"回零竞赛：不反向的最快衰减","params":{"mode":"rlc-damped","inductanceH":0.2,"capacitanceF":0.2,"resistanceR":2,"initialChargeC":0.5,"driveVoltAmpUm":0,"driveOmega":5},"visibleLayers":["circuit","energyBars","phasorPlot"],"notes":"L=0.2 H、C=0.2 F，R=2 Ω 是临界阻尼。先猜测是否会出现反向充电，再把 R 分别改为 1 Ω 和 3 Ω，比较第一次过零和首次回落到 10% 初值的时间。较大电阻不一定更快。"},{"schemaVersion":"2.0","modelId":"em-lc-rlc-oscillation","presetId":"rlc-sign-flip","title":"驱动探究：同一电流幅值，不同相位","params":{"mode":"rlc-ac-resonance","inductanceH":0.25,"capacitanceF":0.1,"resistanceR":2,"initialChargeC":0,"driveVoltAmpUm":10,"driveOmega":4},"visibleLayers":["circuit","energyBars","phasorPlot"],"notes":"L=0.25 H、C=0.1 F、R=2 Ω。先用 ω=4 rad/s，再改为 10 rad/s。两次感抗与容抗之差分别为 −1.5 Ω 和 +1.5 Ω，稳态电流幅值都为 4 A，方向相反的是相位差，不是整个瞬时电流。"}];
const model='em-lc-rlc-oscillation',out='artifacts/kit/';fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startSubpathServer(),b=await launchBrowser();
const report={origin:basePrefix,product,build,runner,host,browser:b.version(),links:[],scenes:[],errors:[],outside:[]};
const save=()=>fs.writeFileSync(out+'report.json',JSON.stringify(report,null,2));
const c=await b.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block',locale:'zh-CN'});
const p=await c.newPage(),u=id=>p.getByTestId(id),d=u('teaching-pack-drawer'),input=u('command-palette-input');
p.on('pageerror',e=>report.errors.push(e.message));p.setDefaultTimeout(8000);
await c.route('**/*',r=>{const url=r.request().url();if(isAllowedRequest(url,origin))return r.continue();report.outside.push(url);return r.abort();});
const phase=x=>{report.phase=x;save();};
const open=async()=>{
 if(!await u('btn-teaching-pack-menu').isVisible())await u('btn-tools-menu').click();
 await u('btn-teaching-pack-menu').click();await d.waitFor();
 await d.getByText(pack.title,{exact:true}).waitFor();
};
try{
 phase('initial');await p.goto(origin+basePrefix+'?model='+model+'&preset=lc-free-energy-exchange');
 await u('simulation-canvas').waitFor();await p.evaluate(()=>document.fonts.ready);
 phase('drawer');await open();
 A.equal(await d.locator('summary').count(),2);
 for(let i=0;i<2;i++){
  const text=pack.poeWorksheets[i].conclusionSummary;
  await d.locator('summary').nth(i).click();await d.getByText(text,{exact:true}).waitFor();
 }
 A.equal(await d.getByRole('button',{name:'查看答案解析'}).count(),5);
 for(let i=0;i<5;i++){
  const q=pack.variantQuestions[i];
  await d.getByRole('button',{name:'查看答案解析'}).first().click();
  A.ok((await d.innerText()).includes(q.answer));A.ok((await d.innerText()).includes(q.analysis));
 }
 A.equal(await d.getByRole('button',{name:'收起答案解析'}).count(),5);
 phase('handout');
 const [dl]=await Promise.all([p.waitForEvent('download'),u('btn-export-handout-md').click()]);await dl.saveAs(out+'kit.md');
 const md=fs.readFileSync(out+'kit.md','utf8');
 const texts=[pack.title,...pack.poeWorksheets.flatMap(k=>[k.title,k.predictPrompt,...k.observeSteps,k.explainPrompt,k.conclusionSummary]),...pack.variantQuestions.flatMap(q=>[q.answer,q.analysis]),...pack.misconceptions.map(s=>s.title)];
 for(const s of texts)A.ok(md.includes(s),s);
 report.handout={strings:texts.length,bytes:Buffer.byteLength(md),name:dl.suggestedFilename(),hash:createHash('sha256').update(md).digest('hex')};
 await p.screenshot({path:out+'teaching.png'});
 for(const [mask,x] of [...pack.poeWorksheets.map(x=>[true,x]),...pack.variantQuestions.map(x=>[false,x])]){
  phase(x.id);if(!await d.isVisible())await open();
  await u((mask?'poe-launch-':'run-question-preset-')+x.id).click();await d.waitFor({state:'hidden'});
  await p.waitForFunction(key=>document.querySelector('[data-testid=app-shell]')?.dataset.activePreset===key,x.presetId);
  if(!await u('btn-poe-mask').isVisible())await u('btn-tools-menu').click();
  await u('btn-poe-mask').waitFor();A.equal(await u('btn-poe-mask').locator('.lucide-eye-off').count(),mask?1:0);
  report.links.push({preset:x.presetId,mask,from:x.id});save();
 }
 if(await u('btn-teaching-pack-menu').isVisible())await p.keyboard.press('Escape');
 for(const scene of scenes){
  phase(scene.presetId);const id='builtin:'+model+':'+scene.presetId;
  await p.keyboard.press('Control+k');await input.fill(id);
  await u('palette-item-vault:'+id).click();await input.waitFor({state:'hidden'});
  await u('simulation-canvas').waitFor();
  const more=p.locator('summary').filter({hasText:'更多参数与图层'});
  if(await more.isVisible()&&!await more.evaluate(s=>s.parentElement.open))await more.click();
  const values={};
  for(const key of Object.keys(scene.params)){
   const slider=u('param-slider-'+key);
   if(typeof scene.params[key]!=='number'||!await slider.isVisible())continue;
   const v=Number(await slider.inputValue());A.ok(Math.abs(v-scene.params[key])<1e-8,key+' '+v+' vs '+scene.params[key]);values[key]=v;
  }
  for(const k of ['inductanceH','capacitanceF'])A.equal(values[k],scene.params[k]);
  A.equal(await u('app-shell').getAttribute('data-model-id'),model);
  const h=await p.screenshot({path:out+scene.presetId+'.png'});report.scenes.push({id,values,sha256:createHash('sha256').update(h).digest('hex')});save();
 }
 A.equal(report.links.length,7);A.equal(report.scenes.length,3);A.deepEqual(report.errors,[]);A.deepEqual(report.outside,[]);
 report.status='VERIFIED_CLASSROOM';console.log(JSON.stringify(report));
}catch(e){report.exception=String(e.stack);await p.screenshot({path:out+'failure.png'});console.error(JSON.stringify(report));throw e;}
finally{save();await b.close();server.close();}
