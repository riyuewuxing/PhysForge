// Occupancy is local to one paused, editable diagram. Never sample image
// pixels, intercept a global prototype, inspect rich text, or re-render a scene.
export interface InkBox { l: number; t: number; r: number; b: number }
interface Anchor { l: number; t: number }

export function placeByInk(
  slots: readonly Anchor[], ink: readonly InkBox[], handles: readonly InkBox[],
  width: number, height: number, right: number, bottom: number
): Anchor | undefined {
  // Preserve the authored first choice when safe. Keep geometry handles a
  // hard constraint, including the old rule when all six lanes are blocked.
  const collision=(a:Anchor,o:InkBox)=>a.l<o.r&&a.l+width>o.l&&a.t<o.b&&a.t+height>o.t;
  const open=slots.filter(a=>!handles.some(o=>collision(a,o)));
  const fallback=open[0];
  if(!fallback || !ink.length) return fallback;
  const clean=(a:Anchor)=>!ink.some(o=>collision(a,o));
  const authored=open.find(clean);
  if(authored)return authored;
  // Bounded displacement, with a preference for positions near the
  // apparatus. Never delete a formerly visible control in a packed lesson.
  for(const distance of [16,32,48,68,92,116]){
    for(const a of open)for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,-1],[1,1]] as const){
      const p={l:a.l+dx*distance,t:a.t+dy*distance};
      if(p.l<5||p.t<5||p.l+width>right-5||p.t+height>bottom-5)continue;
      if(clean(p)&&!handles.some(o=>collision(p,o)))return p;
    }
  }
  return fallback;
}

export function reserveCaptionInk(ctx: CanvasRenderingContext2D, width:number, height:number, done:(boxes:InkBox[])=>void) {
  const boxes:InkBox[]=[];
  const sx=width/ctx.canvas.width, sy=height/ctx.canvas.height;
  const prior=Object.getOwnPropertyDescriptor(ctx,'fillText');
  const fill=ctx.fillText;
  // Own property for the duration of the original synchronous plugin draw
  // only. Preserve any caller's instrumentation, throw, transform and args.
  if(!Number.isFinite(sx+sy)||(prior ? !prior.configurable : !Object.isExtensible(ctx)))return;
  const text:typeof fill=function(this:CanvasRenderingContext2D,...args:Parameters<typeof fill>){
    const res=Reflect.apply(fill,this,args);
    const [content,x,y,limit]=args;
    if(!content||boxes.length>=512)return res;
    const m=this.getTransform(),z=this.measureText(content);
    const k=limit!==undefined&&limit>0&&limit<z.width?limit/z.width:1;
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    for(const u of [x-k*z.actualBoundingBoxLeft,x+k*z.actualBoundingBoxRight]){
      for(const v of [y-z.actualBoundingBoxAscent,y+z.actualBoundingBoxDescent]){
        const a=(u*m.a+v*m.c+m.e)*sx,c=(u*m.b+v*m.d+m.f)*sy;
        l=Math.min(a,l);t=Math.min(c,t);r=Math.max(a,r);b=Math.max(c,b);
      }
    }
    if(r>l&&b>t&&r>=0&&l<=width&&b>=0&&t<=height)boxes.push({l:l-4,t:t-4,r:r+4,b:b+4});
    return res;
  };
  Object.defineProperty(ctx,'fillText',{value:text,writable:true,configurable:true});
  return ()=>{
    if(prior)Object.defineProperty(ctx,'fillText',prior);
    else Reflect.deleteProperty(ctx,'fillText');
    done(boxes);
  };
}
