import { worldToScreen } from '@physforge/sim-sdk';
import { inductionFieldPoints } from '../../../simulations/em-induction-double-rod/diagramGeometry.js';
import type { InductionParams } from '../../../simulations/em-induction-double-rod/engine.js';
import type { DirectScalarSurface } from '../../web/src/components/DirectScalarControls.js';

// Projector controls stay beside their actual physical anchors. Look up empty
// patches in the final painted model, not approximate positions of arrows,
// font metrics, B marks or world-coordinate clips. Never modify that canvas.
type Rect = {x:number;y:number;w:number;h:number};
const cached=new WeakMap<HTMLElement,{key:string;buttons:HTMLElement[]}>();
function intersects(p:Rect,q:Rect){
  return p.x<q.x+q.w+5&&p.x+p.w+5>q.x&&p.y<q.y+q.h+5&&p.y+p.h+5>q.y;
}
export function reserveInductionInk(root:HTMLDivElement|null,surface:DirectScalarSurface|null,canvas:HTMLCanvasElement,theme:string){
  if(!root)return;
  if(!surface?.editable||!root.closest('[data-licensed-pupil-projection="yes"]')||innerWidth<900){
    if(cached.has(root)){
      for(const node of root.querySelectorAll<HTMLElement>('[data-scalar-group]')){
        node.style.removeProperty('--pf-free-x');node.style.removeProperty('--pf-free-y');
        node.removeAttribute('data-field-origin');node.removeAttribute('data-clear-lane');node.removeAttribute('data-attach-distance');
      }
      cached.delete(root);
    }
    return;
  }
  const {viewport:vp,source,params,handles,layers}=surface;
  const buttons=Array.from(root.querySelectorAll<HTMLElement>('[data-scalar-group]:not([hidden])>button'));
  if(!buttons.length)return;
  const groups=source.getDirectScalarGroups?.(params,vp,surface.layoutContext)??[];
  const state=JSON.stringify([theme,params,vp,handles,[...layers],canvas.width,canvas.height,buttons.map(b=>[b.dataset.testid,b.offsetWidth,b.offsetHeight])]);
  const memo=cached.get(root);
  if(memo?.key===state&&buttons.every((item,i)=>memo.buttons[i]===item))return;
  const scratch=document.createElement('canvas');
  const obstacles:Rect[]=handles.map(h=>{
    const a=[h.position,...(h.hitSegment?[h.hitSegment.from,h.hitSegment.to]:[])].map(p=>worldToScreen(p.x,p.y,vp));
    const xs=a.map(p=>p.x),ys=a.map(p=>p.y);
    return {x:Math.min(...xs)-24,y:Math.min(...ys)-24,w:Math.max(...xs)-Math.min(...xs)+48,h:Math.max(...ys)-Math.min(...ys)+48};
  });
  for(const b of buttons){
    const e=b.parentElement!;
    const g=groups.find(q=>q.id===e.dataset.scalarGroup);if(!g)continue;
    const primary=worldToScreen(g.position.x,g.position.y,vp);
    // For uniform B every actual cross/dot represents the same physical field.
    // If the centre is occupied by the two rods and labels, try a nearer mark
    // before considering any further mark. B=0 has no auxiliary marks.
    const alternatives=g.id==='field-B'?inductionFieldPoints(params as InductionParams)
      .map(p=>worldToScreen(p.x,p.y,vp))
      .filter(p=>p.x>=5&&p.x<=vp.width-5&&p.y>=5&&p.y<=vp.height-5&&(p.x!==primary.x||p.y!==primary.y))
      .sort((a,b)=>Math.hypot(a.x-primary.x,a.y-primary.y)-Math.hypot(b.x-primary.x,b.y-primary.y)):[];
    let placed=false;
    for(const a of [primary,...alternatives]){
      e.dataset.fieldOrigin=JSON.stringify([a.x,a.y]);
      const w=Math.ceil(b.getBoundingClientRect().width),h=Math.ceil(b.getBoundingClientRect().height);
      const left=Math.max(0,Math.floor(a.x-154-w/2)),top=Math.max(0,Math.floor(a.y-154-h/2));
      const width=Math.min(Math.ceil(a.x+154+w/2),vp.width)-left,height=Math.min(Math.ceil(a.y+154+h/2),vp.height)-top;
      if(width<=0||height<=0)continue;
      scratch.width=width;scratch.height=height;
      const ctx=scratch.getContext('2d',{willReadFrequently:true});if(!ctx)return;
      const kx=canvas.width/vp.width,ky=canvas.height/vp.height;
      ctx.drawImage(canvas,left*kx,top*ky,width*kx,height*ky,0,0,width,height);
      const data=ctx.getImageData(0,0,width,height).data;
      const bg=theme==='projector'?[255,255,255]:[9,18,32];
      const stride=width+1,prefix=new Uint32Array(stride*(height+1));
      for(let y=0;y<height;y++){
        let n=0;
        for(let x=0;x<width;x++){
          const i=4*(y*width+x);
          if(data[i]!==bg[0]||data[i+1]!==bg[1]||data[i+2]!==bg[2])n++;
          prefix[(y+1)*stride+x+1]=n+prefix[y*stride+x+1]!;
        }
      }
      let best:Rect|undefined,distance=Infinity;
      for(let y=5;y+h+5<=height;y+=2)for(let x=5;x+w+5<=width;x+=2){
        const dx=left+x+w/2-a.x,dy=top+y+h/2-a.y,d2=dx*dx+dy*dy;
        if(d2>150*150||d2>=distance)continue;
        const lo=(y-4)*stride,hi=(y+h+4)*stride,l=x-4,r=x+w+4;
        if(prefix[hi+r]!+prefix[lo+l]!-prefix[lo+r]!-prefix[hi+l]!)continue;
        const box={x:left+x,y:top+y,w,h};if(obstacles.some(o=>intersects(box,o)))continue;
        best=box;distance=d2;
      }
      if(!best)continue;
      obstacles.push(best);
      e.dataset.clearLane='yes'; e.dataset.attachDistance=String(Math.sqrt(distance));
      e.style.setProperty('--pf-free-x',best.x+'px');e.style.setProperty('--pf-free-y',best.y+'px');
      placed=true;break;
    }
    if(!placed){
      e.removeAttribute('data-clear-lane');e.removeAttribute('data-attach-distance');e.removeAttribute('data-field-origin');
      const r=b.getBoundingClientRect(),q=root.getBoundingClientRect();
      obstacles.push({x:r.left-q.left,y:r.top-q.top,w:r.width,h:r.height});
    }
  }
  scratch.width=scratch.height=0;
  cached.set(root,{key:state,buttons});
}
