import assert from 'node:assert/strict';

// Independent stock-preset trajectory oracle. No production engine imports.
const stock={
 'circle-magnetic-focusing':{mode:'circle',family:'focus',B:2,E:0,v:2.4,R:1.2,angle:0,count:5},
 'halfspace-rotating-circles':{mode:'half',family:'rotate',B:2,E:0,v:2.2,R:1.2,angle:0,count:5},
 'circle-scaling-circles':{mode:'circle',family:'scale',B:2,E:0,v:2,R:1.2,angle:0,count:5},
 'crossed-eb-cycloid':{mode:'cross',family:'single',B:2,E:3,v:0,R:1.2,angle:0,count:1},
 'misconception-lorentz-work':{mode:'rect',family:'single',B:2.4,E:0,v:2,R:1.5,angle:15,count:1}
};
function initial(p,i){
 const j=i-(p.count-1)/2;let x,y=0,v=p.v,a=p.angle*Math.PI/180;
 if(p.mode==='cross')x=0;
 else if(p.family==='focus'){y=j/Math.ceil(p.count/2)*.72*p.R;x=-Math.sqrt(p.R*p.R-y*y)-.04*p.R;a=0;}
 else if(p.family==='scale'){x=-1.12*p.R;v*=1+.22*j;}
 else if(p.family==='rotate'){x=-.04*p.R;a+=j*20*Math.PI/180;}
 else x=-.15*p.R;
 return {x,y,vx:v*Math.cos(a),vy:v*Math.sin(a)};
}
const line=(u,t)=>({...u,x:u.x+u.vx*t,y:u.y+u.vy*t});
function uniform(u,t,p){
 const c=Math.cos(p.B*t),s=Math.sin(p.B*t),d=p.E/p.B,h=u.vx-d;
 return {x:u.x+d*t+(h*s+u.vy*(1-c))/p.B,y:u.y+(u.vy*s-h*(1-c))/p.B,vx:d+h*c+u.vy*s,vy:u.vy*c-h*s};
}
function entry(u,p){
 if(p.mode==='circle'){
  const a=u.vx*u.vx+u.vy*u.vy,b=2*(u.x*u.vx+u.y*u.vy),c=u.x*u.x+u.y*u.y-p.R*p.R;
  return (-b-Math.sqrt(b*b-4*a*c))/(2*a);
 }
 return -u.x/u.vx;
}
function signed(u,p){
 if(p.mode==='circle')return Math.hypot(u.x,u.y)-p.R;
 if(p.mode==='half')return -u.x;
 return Math.max(-u.x,u.x-p.R,Math.abs(u.y)-.8*p.R);
}
function exit(u,p){
 // Scan only to bracket the first true exit, then independent bisection.
 // The stock entries are transverse; a tangency is not an exit.
 const h=.001,limit=2*Math.PI/p.B+2*h;let lo=h;
 assert.ok(signed(uniform(u,lo,p),p)<0,'stock entrance is not inward');
 for(let hi=2*h;hi<=limit;hi+=h){
  if(signed(uniform(u,hi,p),p)<=0){lo=hi;continue;}
  for(let j=0;j<50;j++){const mid=(lo+hi)/2;if(signed(uniform(u,mid,p),p)>0)hi=mid;else lo=mid;}
  return (lo+hi)/2;
 }
 throw Error('stock exit was not bracketed');
}
function expected(p,i,t){
 const u=initial(p,i);
 if(p.mode==='cross')return {...uniform(u,t,p),entryTime:0,exitTime:null,inField:true};
 const e=entry(u,p);
 if(t<e)return {...line(u,t),entryTime:null,exitTime:null,inField:false};
 const at=line(u,e),duration=exit(at,p),end=e+duration;
 if(t<end)return {...uniform(at,t-e,p),entryTime:e,exitTime:null,inField:true};
 return {...line(uniform(at,duration,p),t-end),entryTime:e,exitTime:end,inField:false};
}
export function auditC01Frame(id,frame){
 const p=stock[id];assert.ok(p,'unexpected preset');
 const data=Object.fromEntries(frame.raw),state=JSON.parse(data.b1RenderedParticles),v=JSON.parse(data.b1Viewport);
 const t=Number(data.b1Time);assert.ok(Number.isFinite(t)&&Math.abs(t-state.t)<1e-8,'same-frame time mismatch');
 assert.equal(state.particles.length,p.count);assert.ok(frame.arcs?.length,'actual Canvas arc probe missing');
 const ppm=Math.min(v.width,v.height)*.24*v.scale;
 const result={t,maxWorldError:0,maxVelocityError:0,maxEventTimeError:0,maxScreenError:0,particles:[]};
 const near=(a,b,eps,message)=>assert.ok(Math.abs(a-b)<=eps,message+': '+a+' vs '+b);
 for(const a of state.particles){
  const b=expected(p,a.id,t),e=Math.hypot(a.world.x-b.x,a.world.y-b.y),ve=Math.hypot(a.velocity.x-b.vx,a.velocity.y-b.vy);
  result.maxWorldError=Math.max(result.maxWorldError,e);result.maxVelocityError=Math.max(result.maxVelocityError,ve);
  assert.ok(e<=2e-5&&ve<=2e-5,'independent trajectory mismatch '+id+' track '+a.id);
  assert.equal(a.inField,b.inField,'field membership mismatch');
  for(const k of ['entryTime','exitTime']){
   if(b[k]===null)assert.equal(a[k],null,k);
   else {assert.ok(Number.isFinite(a[k]),k+' missing');near(a[k],b[k],2e-6,k);result.maxEventTimeError=Math.max(result.maxEventTimeError,Math.abs(a[k]-b[k]));}
  }
  const sx=(.45*v.width+v.offsetX+a.world.x*ppm)*frame.width/v.width,sy=(.5*v.height+v.offsetY-a.world.y*ppm)*frame.height/v.height;
  near(a.screen.x*frame.width/v.width,sx,.5,'x map');near(a.screen.y*frame.height/v.height,sy,.5,'y map');
  const arc=frame.arcs.find(c=>Math.abs(c.x-sx)<.8&&Math.abs(c.y-sy)<.8&&Math.abs(c.r-a.radius*frame.width/v.width)<.8&&c.color.toLowerCase()===a.color.toLowerCase());
  assert.ok(arc,'actual painted particle arc not found '+id+' '+a.id);
  result.maxScreenError=Math.max(result.maxScreenError,Math.hypot(arc.x-sx,arc.y-sy));
  const box={left:arc.x-arc.r-2,right:arc.x+arc.r+2,top:arc.y-arc.r-2,bottom:arc.y+arc.r+2};
  assert.ok(box.left>=0&&box.top>=0&&box.right<=frame.width&&box.bottom<=frame.height,'physical particle clipped '+id+' '+a.id);
  for(const m of frame.masks)assert.ok(!(box.left<m.right&&box.right>m.left&&box.top<m.bottom&&box.bottom>m.top),'physical particle masked by '+m.id+' '+id+' '+a.id);
  result.particles.push({id:a.id,worldError:e,velocityError:ve,actualArc:arc,box});
 }
 return result;
}

// Independent stock spatial oracle, with world positions from actual Three meshes.
export function auditC01Spatial(id,t,particles){
 const p=stock[id];assert.ok(p);assert.equal(particles.length,p.count);let maxPosition=0,maxVelocity=0;
 for(const a of particles){const e=expected(p,a.id,t);const dx=Math.hypot(a.world.x-e.x,a.world.y-e.y,a.world.z),dv=Math.hypot(a.velocity.x-e.vx,a.velocity.y-e.vy);assert.ok(dx<=2e-5&&dv<=2e-5,'mesh/velocity analytic mismatch '+id+' '+a.id+' '+dx+' '+dv);maxPosition=Math.max(maxPosition,dx);maxVelocity=Math.max(maxVelocity,dv);}
 return {t,maxPosition,maxVelocity,particles:particles.length};
}
