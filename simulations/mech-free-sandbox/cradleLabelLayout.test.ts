import { describe,it,expect } from 'vitest';
import { b4MassCaptionBounds, b4PaintedBlockBox, b4SpeedLabelBox, layoutB4ClassroomSpeeds,
  layoutCradleLabels, type B4LabelBox, type B4SpeedLabel, type CradleLabel } from './cradleLabelLayout.js';

const label=(id:string,x:number,top=510,bottom=568,width=115):CradleLabel=>({id,text:id+' vₓ=0.00 m/s',color:'#38bdf8',x,top,bottom,width});
describe('B4 cradle velocity label lanes',()=>{
  it('separates the touching three-ball cluster while reusing a lane for the distant ball',()=>{
    const input=[label('1',640),label('2',700),label('3',760),label('4',930)];
    const out=layoutCradleLabels(input,1392,852);
    expect(out.map(x=>x.id)).toEqual(['1','2','3','4']);
    expect(out.map(x=>x.lane)).toEqual([0,1,2,0]);
    expect(out.every(x=>x.y<510&&x.y>=42)).toBe(true);
    for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){
      const a=out[i]!,b=out[j]!;
      expect(Math.abs(a.y-b.y)>=22||Math.abs(a.x-b.x)>=(a.width+b.width)/2+8).toBe(true);
    }
    expect(input.map(x=>x.x)).toEqual([640,700,760,930]);
  });
  it('keeps separate text lanes even at nearly identical screen x and preserves ids/colors',()=>{
    const input=[label('3',5,100,140,140),label('1',4,100,140),label('2',4,100,140)];
    const out=layoutCradleLabels(input,320,500);
    expect(new Set(out.map(x=>x.lane)).size).toBe(3);
    expect(out.every(x=>x.x-x.width/2>=6&&x.x+x.width/2<=314)).toBe(true);
    expect(out.every(x=>x.y>140)).toBe(true);
    expect(out.map(x=>x.id)).toEqual(['1','2','3']);
  });
  it('separates wider two-ball velocity labels carrying mass values',()=>{
    const input=[label('b1',560,430,480,183),label('b2',620,430,480,184)];
    const out=layoutCradleLabels(input,1024,768);
    expect(out.map(x=>x.lane)).toEqual([0,1]);
    expect(Math.abs(out[0]!.y-out[1]!.y)).toBeGreaterThanOrEqual(22);
    expect(out.every(x=>x.y<430)).toBe(true);
  });
  it('leaves spaced labels on a common row and handles an empty list',()=>{
    expect(layoutCradleLabels([label('1',100),label('2',300)],500,700).map(x=>x.lane)).toEqual([0,0]);
    expect(layoutCradleLabels([],500,700)).toEqual([]);
  });
});

describe('B4 two-body classroom speed labels',()=>{
  const box=(left:number,right:number,top:number,bottom:number)=>({left,right,top,bottom});
  const speed=(id:string,x:number,body:B4LabelBox,inkWidth=172):B4SpeedLabel=>({
    id,x,body,text:id==='b1'?'球1 (1.0kg) vₓ=0.87 m/s':'球2 (2.0kg) vₓ=0.87 m/s',
    color:id==='b1'?'#38bdf8':'#f472b6',left:inkWidth/2,right:inkWidth/2,ascent:7,descent:8
  });
  const separated=(a:B4LabelBox,b:B4LabelBox)=>Math.max(
    b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom)>=5.999999;
  const verify=(inputs:readonly B4SpeedLabel[],width:number,height:number,avoid:readonly B4LabelBox[])=>{
    const out=layoutB4ClassroomSpeeds(inputs,width,height,avoid);
    expect(out.map(({id,text,color})=>({id,text,color}))).toEqual(inputs.map(({id,text,color})=>({id,text,color})));
    const seen=[...inputs.map(l=>l.body),...avoid];
    for(const row of out){
      const p=b4SpeedLabelBox(row,row.x,row.y);
      expect(p.left).toBeGreaterThanOrEqual(6);
      expect(p.right).toBeLessThanOrEqual(width-6);
      expect(p.top).toBeGreaterThanOrEqual(45);
      expect(p.bottom).toBeLessThanOrEqual(height-8);
      expect(seen.every(other=>separated(p,other))).toBe(true);
      seen.push(p);
    }
    return out;
  };
  it('keeps touching-ball speed ink clear of the real mass dot, idle caption and hover bubble',()=>{
    const f=[speed('b1',481.16,box(460.90,501.42,347.7,388.3)),speed('b2',521.67,box(501.41,541.92,347.72,388.23))];
    const avoid=b4MassCaptionBounds(521.67,307.22,944,582,49,55);
    const out=verify(f,944,582,avoid);
    expect(out.every((l,i)=>Math.abs(l.x-f[i]!.x)<100)).toBe(true);
    expect(out).toEqual(layoutB4ClassroomSpeeds(f,944,582,avoid));
  });
  it('uses the rotated incline outline rather than the unrotated block half-height',()=>{
    const r=b4PaintedBlockBox(520,364,18,15,-Math.PI/6);
    expect(r.top).toBeCloseTo(364-(9+15*Math.sqrt(3)/2),9);
    expect(r.right).toBeCloseTo(520+18*Math.sqrt(3)/2+7.5,9);
    const f=[
      {...speed('b1',520,r,133),text:'滑块 1 vₓ=2.51 m/s'},
      {...speed('b2',553,b4PaintedBlockBox(553,372,18,16,.04),133),text:'滑块 2 vₓ=1.10 m/s'}
    ];
    verify(f,944,582,b4MassCaptionBounds(553,315,944,582,49,55));
  });
  it('packs both labels at a clipped right-side hover card in a compact scene',()=>{
    const avoid=b4MassCaptionBounds(308,93,320,240,49,55);
    expect(avoid[2]!.right).toBeLessThan(320);
    verify([speed('b1',270,box(248,286,133,170)),speed('b2',306,box(286,322,133,170))],320,240,avoid);
  });
  it('keeps each widely separated velocity tag over its own body without lane churn',()=>{
    const f=[speed('b1',235,box(215,255,370,410)),speed('b2',600,box(580,620,410,450))];
    const out=verify(f,944,582,[]);
    expect(out.map(x=>[x.x,x.y])).toEqual([[235,352],[600,392]]);
  });
});
