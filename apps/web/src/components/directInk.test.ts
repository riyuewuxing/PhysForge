import { describe, expect, it } from 'vitest';
import { placeByInk, reserveCaptionInk, type InkBox } from './directInk.js';

describe('local editor occlusion',()=>{
  const slots=[{l:80,t:70},{l:206,t:70}];
  const tag={l:120,t:80,r:180,b:90},other={l:219,t:76,r:297,b:104};
  it('preserves authored position if there is no nearby ink',()=>{
    expect(placeByInk(slots,[],[],114,30,400,240)).toBe(slots[0]);
    expect(placeByInk(slots,[other],[],114,30,400,240)).toBe(slots[0]);
  });
  it('uses an alternate nearby anchor without hiding the input',()=>{
    expect(placeByInk(slots,[tag],[],114,30,400,240)).toBe(slots[1]);
    const n=placeByInk(slots,[tag,other],[],114,30,400,240);
    expect(n).toBeDefined();
    for(const box of [tag,other])expect(n!.l>=box.r||n!.l+114<=box.l||n!.t>=box.b||n!.t+30<=box.t).toBe(true);
  });
  it('never trades away a geometry action and never removes a previously accessible input',()=>{
    expect(placeByInk(slots,[],[tag,other],114,30,400,240)).toBeUndefined();
    expect(placeByInk(slots,[{l:-500,t:-500,r:500,b:500}],[tag],114,30,400,240)).toBe(slots[1]);
  });
  it('applies the original affine transform and maxWidth; restores the inherited draw call',()=>{
    class Context {
      calls=0;canvas={width:800,height:400};
      fillText(){this.calls++;}
      getTransform(){return {a:0,b:2,c:-2,d:0,e:300,f:50}}
      measureText(){return {width:100,actualBoundingBoxLeft:10,actualBoundingBoxRight:90,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2}}
    }
    const target=new Context();
    const ctx=target as unknown as CanvasRenderingContext2D;
    const before=ctx.fillText;
    let seen:InkBox[]=[];
    const finish=reserveCaptionInk(ctx,400,200,a=>{seen=a});
    expect(finish).toBeDefined();
    try{ctx.fillText('V',10,50,50);}finally{finish!();}
    expect(target.calls).toBe(1);
    expect(seen).toEqual([{l:94,t:26,r:112,b:84}]);
    expect(ctx.fillText).toBe(before);expect(Object.hasOwn(ctx,'fillText')).toBe(false);
  });
  it('restores existing instrumentation even when the original draw throws',()=>{
    const own={canvas:{width:400,height:200},fillText:()=>{throw Error('stop')}};
    const original=Object.getOwnPropertyDescriptor(own,'fillText');
    const ctx=own as unknown as CanvasRenderingContext2D;
    const finish=reserveCaptionInk(ctx,400,200,boxes=>expect(boxes).toEqual([]));
    expect(()=>{try{ctx.fillText('test',1,1)}finally{finish!()}}).toThrow('stop');
    expect(Object.getOwnPropertyDescriptor(own,'fillText')).toEqual(original);
  });
});
