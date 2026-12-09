// T02 only: use after selecting a previously approved static T02 preset and
// confirming the exact, authorized combined UI+direct artifact (not either lane alone).
export function stageInspectorIntersection(stage, inspector) {
  for (const [label, rect] of [['stage', stage], ['inspector', inspector]]) {
    if (!rect || !['x','y','width','height'].every(k=>Number.isFinite(rect[k])) ||
        rect.width <= 0 || rect.height <= 0 ||
        !Number.isFinite(rect.x + rect.width) || !Number.isFinite(rect.y + rect.height)) {
      throw new TypeError('missing or invalid visible CSS ' + label + ' rectangle');
    }
  }
  const width=Math.max(0,Math.min(stage.x+stage.width,inspector.x+inspector.width)-Math.max(stage.x,inspector.x));
  const height=Math.max(0,Math.min(stage.y+stage.height,inspector.y+inspector.height)-Math.max(stage.y,inspector.y));
  return {width,height,status:width>0&&height>0?'HOLD_OPEN_INSPECTOR_OVERLAPS_STAGE':'PASS_GEOMETRY_ONLY'};
}
export async function readT02CombinedGeometry(page) {
  const stage=page.getByTestId('simulation-canvas');
  const inspector=page.getByTestId('right-control-panel');
  if (!(await stage.count()===1 && await inspector.count()===1 &&
        await stage.isVisible() && await inspector.isVisible())) {
    throw new Error('need one visible painted Stage and one open real inspector');
  }
  const read=await stage.evaluate((canvas)=>{
    const panel=document.querySelector('[data-testid="right-control-panel"]');
    const rect=(el)=>{const {x,y,width,height}=el.getBoundingClientRect();return {x,y,width,height};};
    if (!panel || !canvas.dataset.thermalView || !canvas.dataset.thermalDirectViewport || !canvas.dataset.thermalDirectTargets)
      throw new Error('one of the independent T02 UI/direct runtime channels is missing');
    const targets=JSON.parse(canvas.dataset.thermalDirectTargets);
    if (targets.time!==0 || targets.playing!==false || targets.scrub!==null || targets.masked!==false)
      throw new Error('only test the visible paused initial state without scrubbing');
    return {stage:rect(canvas),inspector:rect(panel),viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
      ui:JSON.parse(canvas.dataset.thermalView),directViewport:JSON.parse(canvas.dataset.thermalDirectViewport),
      directTargetKeys:Object.keys(targets)};
  });
  if (read.viewport.width!==1024 || read.viewport.height!==768 || read.viewport.dpr!==2)
    throw new Error('wrong exact initial geometry viewport');
  return {...read,intersection:stageInspectorIntersection(read.stage,read.inspector)};
}
