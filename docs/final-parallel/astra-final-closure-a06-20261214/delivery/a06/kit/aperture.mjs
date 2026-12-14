// Instrument only the painted 2D lesson canvas; no new physics, mocks or state setters.
import fs from 'node:fs';
const src=fs.readFileSync(new URL('./defaults.mjs',import.meta.url),'utf8').split('const selected=scope.allowed')[0];
if(!src.includes('const newtrial=')||!src.includes('const controlsLayout='))throw Error('missing geometry probes');
const path=new URL('./glyph-cases.mjs',import.meta.url);
const hooks=String.raw`
  await p.addInitScript(()=>{
   const seen=new WeakMap();window.__glyph=e=>[...(seen.get(e)??new Map()).values()];
   const proto=CanvasRenderingContext2D.prototype,draw=proto.fillText,clear=proto.clearRect;
   const fill=proto.fillRect;
   proto.fillRect=function(x,y,w,h){
    if(x===0&&y===0&&w>=this.canvas.width-1&&h>=this.canvas.height-1)seen.set(this.canvas,new Map());
    return fill.call(this,x,y,w,h);
   };
   proto.clearRect=function(...args){seen.set(this.canvas,new Map());return clear.apply(this,args)};
   proto.fillText=function(s,x,y,...args){
    const visible=this.canvas.dataset.testid==='simulation-canvas';
    if(visible){
     const m=this.measureText(s),q=this.getTransform(),a=new DOMPoint(x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent).matrixTransform(q),b=new DOMPoint(x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent).matrixTransform(q);
     if(!seen.has(this.canvas))seen.set(this.canvas,new Map());
     seen.get(this.canvas).set(s,{s,x:a.x,y:a.y,r:b.x,b:b.y});
    }
    return draw.call(this,s,x,y,...args);
   };
  });
  await p.goto(origin`;
const cases=String.raw`
const check=async({row,p,visible,shot})=>{
 for(const [w,h] of [[390,844],[360,800],[412,928],[600,980],[768,1024],[820,1180],[320,640],[680,912],[430,846]]){
  await p.setViewportSize({width:w,height:h});
  const view=await shot('visit-'+w,[320,360,390].includes(w));
  const data=await visible('simulation-canvas').evaluate(cv=>{
   const letters=window.__glyph(cv);
   const v=cv.getBoundingClientRect(),p=cv.parentElement,q=p.getBoundingClientRect();
   const left=Math.max(0,(q.left+p.clientLeft)-v.left),top=Math.max(0,(q.top+p.clientTop)-v.top);
   const aperture=[left,top,Math.min(v.width,q.left+p.clientLeft+p.clientWidth-v.left),Math.min(v.height,q.top+p.clientTop+p.clientHeight-v.top)];
   const clip=letters.filter(a=>a.x<aperture[0]||a.y<aperture[1]||a.r>aperture[2]||a.b>aperture[3]);
   const collide=[];
   for(let i=0;i<letters.length;i++)for(const z of letters.slice(i+1)){
    const a=letters[i],ox=Math.min(a.r,z.r)-Math.max(a.x,z.x),oy=Math.min(a.b,z.b)-Math.max(a.y,z.y);
    if(ox>1&&oy>1)collide.push([a.s,z.s,ox,oy]);
   }
   return {aperture,size:[cv.width,cv.height],n:letters.length,clip,collide,
    left:Math.min(...letters.map(r=>r.x)),right:Math.min(...letters.map(r=>aperture[2]-r.r)),
    ink:letters.map(a=>[a.s,...[a.x,a.y,a.r,a.b].map(Math.round)])};
  });
  const {ink,...counts}=data;console.log('PF_GLYPH',JSON.stringify([row.key,w,counts]));
  if([320,360,390,430,680].includes(w)&&[grid+'/multi-tap-dual-secondary',grid+'/grid-10x-reference'].includes(row.key))console.log('PF_INK',JSON.stringify([row.key,w,ink]));
  assert.ok(data.n>0,'instrument found no labels');
  if(data.clip.length||data.collide.length)await shot('examine-'+w);
  row.glyph??=[];row.glyph.push({w,...data});
 }
};
try {
 for(const key of keys(grid))await newtrial(key,768,1024,true,check)
}finally{await finish()}
for(const row of report.rows){
 assert.equal(row.glyph.length,9);
 assert.equal(row.glyph.filter(v=>v.clip.length||v.collide.length).length,0, row.key+' at one or more zoom defaults');
}
assert.equal(report.rows.length,7);assert.ok(report.rows.every(r=>r.status==='CHECKED'));
`;
fs.writeFileSync(path,src.replace('  await p.goto(origin',hooks)+cases,{flag:'wx'});
await import(path);
