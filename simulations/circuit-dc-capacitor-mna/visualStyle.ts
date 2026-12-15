type Point={x:number;y:number};

/** Decorative brightness only, not a calibrated luminous flux or temperature.
 * In particular, an exactly unpowered lamp never has a warm emission halo. */
export function lampDisplayLight(powerW:number):number{
  return Number.isFinite(powerW)&&powerW>0?Math.min(1,Math.sqrt(powerW/8)):0;
}

/** The standard two-terminal circle is retained. The glass tint, specular
 * highlights and emission are decorative; electrical connections remain
 * at the original ring endpoints, with the lamp mark drawn by the caller. */
export function drawLampGlass(ctx:CanvasRenderingContext2D,q:Point,rr:number,power:number,paper:boolean):number{
  const light=lampDisplayLight(power);
  if(![q.x,q.y,rr].every(Number.isFinite)||rr<=0)return light;
  ctx.save();
  if(!paper&&light>0){
    const halo=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,rr*3.05);
    halo.addColorStop(0,'rgba(255,196,86,'+(.72*light)+')');
    halo.addColorStop(.26,'rgba(255,180,72,'+(.48*light)+')');
    halo.addColorStop(.55,'rgba(245,140,42,'+(.20*light)+')');
    halo.addColorStop(1,'rgba(255,165,52,0)');
    ctx.fillStyle=halo;ctx.beginPath();ctx.arc(q.x,q.y,rr*3.05,0,Math.PI*2);ctx.fill();
  }
  const glass=ctx.createRadialGradient(q.x-rr*.28,q.y-rr*.34,0,q.x,q.y,rr);
  glass.addColorStop(0,paper?'#ffffff':light>0?'rgba(255,244,214,'+(.28+.58*light)+')':'#657584');
  glass.addColorStop(.42,paper?'#f8fafc':light>0?'rgba(224,152,58,'+(.18+.44*light)+')':'#36434f');
  glass.addColorStop(.82,paper?'#edf2f7':light>0?'rgba(92,62,36,.88)':'#202b35');
  glass.addColorStop(1,paper?'#e2e8f0':light>0?'rgba(45,35,28,.94)':'#18212a');
  ctx.fillStyle=glass;ctx.strokeStyle=light>0?(paper?'#92400e':'#ffd28c'):(paper?'#475569':'#8197ab');
  ctx.lineWidth=Math.max(1.5,rr*.075);ctx.shadowColor='#ffb85e';ctx.shadowBlur=paper?0:16*light;
  ctx.beginPath();ctx.arc(q.x,q.y,rr,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
  // Curved glass specular highlight + subtle rim bounce.
  ctx.strokeStyle=paper?'rgba(100,116,139,.35)':'rgba(232,246,255,.72)';
  ctx.lineWidth=Math.max(.8,rr*.05);ctx.lineCap='round';
  ctx.beginPath();ctx.arc(q.x,q.y,rr*.81,3.65,4.90);ctx.stroke();
  if(!paper){
    ctx.strokeStyle='rgba(255,220,170,'+(.16+.24*light)+')';
    ctx.lineWidth=Math.max(.6,rr*.035);
    ctx.beginPath();ctx.arc(q.x,q.y,rr*.82,.38,1.25);ctx.stroke();
  }
  if(!paper&&light>0){
    const core=ctx.createRadialGradient(q.x,q.y-rr*.08,0,q.x,q.y,rr*.92);
    core.addColorStop(0,'rgba(255,245,204,'+(.56*light)+')');
    core.addColorStop(.44,'rgba(255,196,92,'+(.30*light)+')');
    core.addColorStop(1,'rgba(255,170,70,0)');
    ctx.fillStyle=core;ctx.beginPath();ctx.arc(q.x,q.y,rr*.92,0,Math.PI*2);ctx.fill();
    // Soft outer radiance rays when powered.
    ctx.strokeStyle='#ffe1a8';ctx.globalAlpha=.20+.58*light;ctx.lineWidth=Math.max(.85,rr*.048);
    for(const angle of [-2.42,-1.96,-1.57,-1.18,-.72,.78,1.57,2.36]){
      const u=Math.cos(angle),v=Math.sin(angle);
      ctx.beginPath();ctx.moveTo(q.x+u*rr*1.14,q.y+v*rr*1.14);ctx.lineTo(q.x+u*rr*(1.30+.22*light),q.y+v*rr*(1.30+.22*light));ctx.stroke();
    }
  }
  ctx.restore();return light;
}

/** Glass-front instrument, with no changes to the numeric value or unit. */
export function drawCircuitMeterFace(ctx:CanvasRenderingContext2D,q:Point,rr:number,color:string,paper:boolean):void{
  if(![q.x,q.y,rr].every(Number.isFinite)||rr<=0)return;
  ctx.save();
  const metal=ctx.createLinearGradient(q.x-rr,q.y-rr,q.x+rr,q.y+rr);
  metal.addColorStop(0,paper?'#f1f5f9':'#768491');metal.addColorStop(.26,paper?'#ffffff':'#3d4a56');
  metal.addColorStop(.64,paper?'#e2e8f0':'#1a242d');metal.addColorStop(1,paper?'#cbd5e1':'#53616c');
  ctx.fillStyle=metal;ctx.strokeStyle=color;ctx.lineWidth=Math.max(1.5,rr*.075);ctx.shadowColor=color;ctx.shadowBlur=paper?0:13;
  ctx.beginPath();ctx.arc(q.x,q.y,rr,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
  const face=ctx.createRadialGradient(q.x-rr*.25,q.y-rr*.35,0,q.x,q.y,rr*.85);
  face.addColorStop(0,paper?'#ffffff':'#384855');face.addColorStop(.75,paper?'#f8fafc':'#17232d');face.addColorStop(1,paper?'#edf2f7':'#111c25');
  ctx.fillStyle=face;ctx.beginPath();ctx.arc(q.x,q.y,rr*.86,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=paper?'rgba(71,85,105,.28)':'rgba(204,235,247,.58)';ctx.lineWidth=Math.max(.8,rr*.038);
  ctx.beginPath();ctx.arc(q.x,q.y,rr*.90,3.62,5.15);ctx.stroke();ctx.restore();
}

/** Visible slider contact is centered at the original world-space tap.
 * The surrounding rim is a control affordance, not an additional node. */
export function drawWiperContact(ctx:CanvasRenderingContext2D,q:Point,r:number,potential:string,paper:boolean):void{
  if(![q.x,q.y,r].every(Number.isFinite)||r<=0)return;
  ctx.save();ctx.fillStyle=paper?'#f8fafc':'#1c2630';ctx.strokeStyle=paper?'#92400e':'#ffd395';
  ctx.lineWidth=Math.max(1.3,r*.23);ctx.shadowColor='#ffd395';ctx.shadowBlur=paper?0:10;
  ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.shadowBlur=0;ctx.fillStyle=potential;ctx.beginPath();ctx.arc(q.x,q.y,r*.42,0,Math.PI*2);ctx.fill();ctx.restore();
}

/** IEC-style lamp mark: a cross inside the existing two-terminal circle.
 * This is a schematic symbol, not four electrical contacts or a resistor
 * zigzag. Its size is normalized to the original glass radius. */
export function lampCrossStrokes(q:Point,rr:number):readonly [Point,Point][] {
  if(![q.x,q.y,rr].every(Number.isFinite)||rr<=0)return [];
  const d=rr*.54;
  return [[{x:q.x-d,y:q.y-d},{x:q.x+d,y:q.y+d}],[{x:q.x+d,y:q.y-d},{x:q.x-d,y:q.y+d}]];
}
export function drawLampCross(ctx:CanvasRenderingContext2D,q:Point,rr:number,powerW:number,paper:boolean):void{
  const strokes=lampCrossStrokes(q,rr);if(!strokes.length)return;
  const light=lampDisplayLight(powerW);
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  ctx.lineWidth=Math.max(1.3,rr*.085);ctx.strokeStyle=paper?(light>0?'#92400e':'#475569'):(light>0?'#ffe1a6':'#cbd5e1');
  ctx.shadowColor='#ffc76f';ctx.shadowBlur=paper?0:10*light;
  ctx.beginPath();for(const [a,b] of strokes){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);}ctx.stroke();
  if(!paper&&light>0){ctx.shadowBlur=0;ctx.globalAlpha=.15+.5*light;ctx.lineWidth=Math.max(.65,rr*.035);ctx.strokeStyle='#fff9e5';ctx.stroke();}
  ctx.restore();
}

/** Coiled incandescent tungsten filament inside the existing two-terminal glass envelope. */
export function drawLampFilament(ctx:CanvasRenderingContext2D,q:Point,rr:number,powerW:number,paper:boolean):void{
  if(![q.x,q.y,rr].every(Number.isFinite)||rr<=0)return;
  const light=lampDisplayLight(powerW);
  const traceFilament=(coil:boolean)=>{
    ctx.beginPath();
    // Left and right support leads meet the coil inside the glass envelope.
    ctx.moveTo(q.x-rr*.88,q.y);
    ctx.lineTo(q.x-rr*.38,q.y+rr*.22);
    ctx.lineTo(q.x-rr*.34,q.y-rr*.14);
    if(coil){
      const steps=18;
      for(let i=0;i<=steps;i++){
        const u=i/steps,x=q.x+rr*(-.34+.68*u);
        const arch=-rr*.14-Math.sin(u*Math.PI)*rr*.26;
        const ripple=Math.sin(u*Math.PI*6)*rr*.095;
        ctx.lineTo(x,q.y+arch+ripple);
      }
    }else{
      ctx.quadraticCurveTo(q.x,q.y-rr*.46,q.x+rr*.34,q.y-rr*.14);
    }
    ctx.lineTo(q.x+rr*.38,q.y+rr*.22);
    ctx.lineTo(q.x+rr*.88,q.y);
  };
  ctx.save();
  ctx.lineCap='round';ctx.lineJoin='round';
  // Subtle glass bead collar near the base of the filament posts.
  ctx.strokeStyle=paper?'rgba(100,116,139,.45)':'rgba(186,214,235,'+(light>0?.42:.28)+')';
  ctx.lineWidth=Math.max(.8,rr*.05);
  ctx.beginPath();
  ctx.moveTo(q.x-rr*.26,q.y+rr*.36);
  ctx.lineTo(q.x+rr*.26,q.y+rr*.36);
  ctx.stroke();

  if(!paper&&light>0){
    // Outer warm filament bloom.
    ctx.strokeStyle='rgba(255,180,68,'+(.42+.45*light)+')';
    ctx.lineWidth=Math.max(2.6,rr*.19);
    ctx.shadowColor='#ffb347';ctx.shadowBlur=18*light;
    traceFilament(true);ctx.stroke();
  }
  ctx.shadowBlur=0;
  ctx.lineWidth=Math.max(1.2,rr*.075);
  ctx.strokeStyle=paper?(light>0?'#b45309':'#475569'):(light>0?'#ffdf96':'#94a3b8');
  traceFilament(true);ctx.stroke();
  if(!paper&&light>0){
    ctx.globalAlpha=.35+.65*light;
    ctx.lineWidth=Math.max(.7,rr*.042);
    ctx.strokeStyle='#fffbeb';
    traceFilament(true);ctx.stroke();
  }
  ctx.restore();
}
