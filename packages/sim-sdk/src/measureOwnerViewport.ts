import { worldToScreen, type ControlHandle, type DirectScalarLayoutContext, type DirectScalarPixelRect, type ParamRecord, type Viewport } from './index.js';

const clipping = /^(auto|scroll|hidden|clip|overlay)$/;

function isCompactE02ManualOwner(params: ParamRecord, viewport: Viewport): boolean {
  const {width,height}=viewport;
  return params.switchMode==='closed-const-u'&&!params.oilDropEnabled&&width>=320&&width<=420&&height>=410&&height>=.90*width;
}

/** Measured in the current canvas coordinates; no model physics or fixed host offsets. */
function measureDirectOwnerViewport(
  canvas: HTMLCanvasElement, viewport: Viewport, host: DirectScalarLayoutContext['host'],
  chrome: readonly string[], handles: readonly ControlHandle[], rightLimit = viewport.width
): DirectScalarLayoutContext {
  const box=canvas.getBoundingClientRect(), visual=window.visualViewport;
  const occupied: DirectScalarPixelRect[]=[];
  if(!box.width||!box.height)return {host,ownerViewport:{clip:{left:0,top:0,right:0,bottom:0},occupied}};
  const sx=viewport.width/box.width, sy=viewport.height/box.height;
  const local=(r:DirectScalarPixelRect):DirectScalarPixelRect=>({
    left:(r.left-box.left)*sx,top:(r.top-box.top)*sy,right:(r.right-box.left)*sx,bottom:(r.bottom-box.top)*sy
  });
  const left=visual?.offsetLeft??0,top=visual?.offsetTop??0;
  const frame=local({left,top,right:left+(visual?.width??document.documentElement.clientWidth),
    bottom:top+(visual?.height??document.documentElement.clientHeight)});
  const clip={left:Math.max(0,frame.left),top:Math.max(0,frame.top),
    right:Math.min(rightLimit,viewport.width,frame.right),bottom:Math.min(viewport.height,frame.bottom)};
  for(let parent=canvas.parentElement;parent;parent=parent.parentElement){
    const st=getComputedStyle(parent);
    const x=clipping.test(st.overflowX),y=clipping.test(st.overflowY);
    if(!x&&!y)continue;
    const r=parent.getBoundingClientRect(), px=r.left+parent.clientLeft,py=r.top+parent.clientTop;
    const c=local({left:px,top:py,right:px+parent.clientWidth,bottom:py+parent.clientHeight});
    if(x){clip.left=Math.max(clip.left,c.left);clip.right=Math.min(clip.right,c.right);}
    if(y){clip.top=Math.max(clip.top,c.top);clip.bottom=Math.min(clip.bottom,c.bottom);}
  }
  clip.right=Math.max(clip.left,clip.right);clip.bottom=Math.max(clip.top,clip.bottom);
  for(const id of chrome){
    const el=document.querySelector<HTMLElement>('[data-testid="'+id+'"]');
    if(!el || !el.getClientRects().length || getComputedStyle(el).visibility==='hidden')continue;
    const r=local(el.getBoundingClientRect());
    if(r.right>r.left&&r.bottom>r.top&&r.left<clip.right&&r.right>clip.left&&r.top<clip.bottom&&r.bottom>clip.top) occupied.push(r);
  }
  for(const h of handles){
    const points=[h.position,...(h.hitSegment?[h.hitSegment.from,h.hitSegment.to]:[])]
      .map(p=>worldToScreen(p.x,p.y,viewport));
    const pad=24;
    occupied.push({left:Math.min(...points.map(p=>p.x))-pad,top:Math.min(...points.map(p=>p.y))-pad,
      right:Math.max(...points.map(p=>p.x))+pad,bottom:Math.max(...points.map(p=>p.y))+pad});
  }
  return {host,ownerViewport:{clip,occupied}};
}

const webChrome=['right-control-panel','floating-scope-dock','stage-tool-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','left-catalog-sidebar','tools-menu'];
const fileChrome=['sf-uplot','sf-parameter-panel'];
/** Only the E02 presentation adapter imports this module. No data reads or solver side effects. */
export function measureCompactE02OwnerLayout(params:ParamRecord, viewport:Viewport, canvas:HTMLCanvasElement,
  host:DirectScalarLayoutContext['host'], handles:readonly ControlHandle[],right?:number):DirectScalarLayoutContext|undefined {
  return isCompactE02ManualOwner(params,viewport)
    ? measureDirectOwnerViewport(canvas,viewport,host,host==='web'?webChrome:fileChrome,handles,right) : undefined;
}
