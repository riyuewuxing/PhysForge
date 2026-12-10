import {describe,expect,it} from 'vitest';
import {createRipplePixelPalette,paintRipplePixels,rippleColor} from './diagram.js';

describe('W02 packed live raster',()=>{
  it('matches the previous four independent byte writes at ties and all 257 bins, on both themes',()=>{
    for(const scale of [.01,.6,2,3])for(const paper of [false,true]){
      const probes=Float32Array.from([
        -40,40,0,-0,
        ...Array.from({length:257},(_,i)=>(i-128)*scale/128),
        ...Array.from({length:256*3},(_,j)=>(Math.floor(j/3)-127.5+((j%3)-1)*1e-4)*scale/128)
      ]);
      // The same displacement values at a sponge/medium cell and at a hard wall.
      const field=Float32Array.from([...probes,...probes]);
      const speed=new Float32Array(field.length);
      for(let i=0;i<probes.length;i++)speed[i]=i%2?.55:1;
      const output=new Uint32Array(field.length);
      paintRipplePixels(output,field,speed,scale,createRipplePixelPalette(scale,paper));
      const expected=new Uint8ClampedArray(field.length*4);
      for(let k=0;k<field.length;k++){
        const i=Math.max(0,Math.min(256,Math.round(128*field[k]!/scale)+128));
        const rgb=speed[k]===0?(paper?[71,85,105]:[119,135,151]):rippleColor((i-128)*scale/128,scale,paper);
        expected.set([...rgb,255],4*k);
      }
      expect(new Uint8ClampedArray(output.buffer)).toEqual(expected);
    }
  });

  it('rewrites the full output across signed displacement, wall-mask and theme changes',()=>{
    const field=new Float32Array([1,-1,0]),speed=new Float32Array([1,0,1]),output=new Uint32Array(3);
    paintRipplePixels(output,field,speed,1,createRipplePixelPalette(1,false));
    expect([...new Uint8ClampedArray(output.buffer)]).toEqual([76,220,247,255,119,135,151,255,10,27,43,255]);
    field[0]=-2;speed[1]=1;speed[2]=0;
    paintRipplePixels(output,field,speed,2,createRipplePixelPalette(2,true));
    expect([...new Uint8ClampedArray(output.buffer).slice(0,4)]).toEqual([171,29,87,255]);
    expect([...new Uint8ClampedArray(output.buffer).slice(8,12)]).toEqual([71,85,105,255]);
  });
});
