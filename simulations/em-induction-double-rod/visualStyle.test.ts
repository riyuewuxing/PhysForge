import { describe,expect,it,vi } from 'vitest';
import { drawInductionRail,drawInductionRod,inductionArrowLength,inductionFieldLabel,inductionFixedLabelSizes,inductionLabelSizes,inductionSecondaryLabelSize,inductionVisualPalette,inductionWakeExtent } from './visualStyle.js';

function luminance(hex:string):number{
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  return rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    .reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i]!,0);
}
describe('E04 presentation-only style',()=>{
  it('preserves direction, magnitude ordering and zero, with bounded vector length',()=>{
    expect(inductionArrowLength(0,60,135)).toBe(0);
    expect(inductionArrowLength(1,60,135)).toBe(60);
    expect(inductionArrowLength(-1,60,135)).toBe(-60);
    expect(inductionArrowLength(100,60,135)).toBe(135);
    expect(inductionArrowLength(NaN,60,135)).toBe(0);
    expect(inductionArrowLength(1,60,135,600)).toBe(60);
    expect(inductionArrowLength(-1,60,135,390)).toBe(-39);
    expect(inductionArrowLength(100,35,145,390)).toBeCloseTo(94.25,10);
    expect(inductionArrowLength(100,35,145,746)).toBe(145);
  });
  it('places the decorative wake behind both motion directions, never at rest',()=>{
    expect(inductionWakeExtent(0)).toBe(0);
    expect(inductionWakeExtent(.01)).toBe(0);
    expect(inductionWakeExtent(1)).toBe(-70);
    expect(inductionWakeExtent(-1)).toBe(70);
    expect(inductionWakeExtent(100)).toBe(-165);
    expect(inductionWakeExtent(Infinity)).toBe(0);
  });
  it('reports real field magnitude and direction without a spurious direction at zero',()=>{
    expect(inductionFieldLabel(0)).toBe('B = 0 T');
    expect(inductionFieldLabel(1.5)).toBe('B = 1.5 T · 垂直纸面向里');
    expect(inductionFieldLabel(-.75)).toBe('B = 0.75 T · 垂直纸面向外');
  });
  it('keeps the same conductor contact axis in both themes, without projector bloom',()=>{
    const mock=()=>{
      const gradient=()=>({addColorStop:vi.fn()});
      const shadows:number[]=[];
      const ctx={save:vi.fn(),restore:vi.fn(),translate:vi.fn(),scale:vi.fn(),createLinearGradient:vi.fn(gradient),createRadialGradient:vi.fn(gradient),
        beginPath:vi.fn(),roundRect:vi.fn(),fillRect:vi.fn(),stroke:vi.fn(),shadowBlur:0,fill:vi.fn(()=>shadows.push(ctx.shadowBlur))};
      return {ctx,shadows};
    };
    for(const paper of [false,true]){
      const {ctx,shadows}=mock(),palette=inductionVisualPalette(paper);
      drawInductionRod(ctx as unknown as CanvasRenderingContext2D,80,100,240,0,palette.rod,palette.rodCore,12,paper);
      expect(ctx.roundRect.mock.calls[0]).toEqual([74,88,12,164,5.4]);
      expect(ctx.createRadialGradient).toHaveBeenCalledTimes(paper?0:1);
      expect(shadows[0]).toBe(paper?0:15);
      expect(shadows[1]).toBe(0);
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
    }
  });
  it('uses projector-readable text colors for every diagram annotation',()=>{
    const p=inductionVisualPalette(true);
    for(const color of [p.loadLabel,p.currentLabel,p.force,p.velocity,p.external,p.rod2Label,p.note]){
      expect(1.05/(luminance(color)+.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('E04 shared visual fit boundary',()=>{
  it('keeps compact annotation sizes and increases only roomy workbench labels',()=>{
    expect(inductionLabelSizes(684,650)).toEqual({velocity:14,current:15,force:15});
    expect(inductionLabelSizes(976,342)).toEqual({velocity:14,current:15,force:15});
    expect(inductionLabelSizes(976,528)).toEqual({velocity:15,current:16,force:17});
    expect(inductionLabelSizes(1392,852)).toEqual({velocity:15,current:16,force:17});
  });

  it('lights only the real contact span without adding a second projected rail',()=>{
    for(const projector of [false,true]){
      const gradient=()=>({addColorStop:vi.fn()});
      const ctx={save:vi.fn(),restore:vi.fn(),createLinearGradient:vi.fn(gradient),
        beginPath:vi.fn(),roundRect:vi.fn(),fillRect:vi.fn(),strokeRect:vi.fn(),fill:vi.fn(),
        moveTo:vi.fn(),lineTo:vi.fn(),quadraticCurveTo:vi.fn(),closePath:vi.fn(),stroke:vi.fn(),shadowBlur:0};
      drawInductionRail(ctx as unknown as CanvasRenderingContext2D,20,100,240,50,160,9,projector);
      if(projector){
        expect(ctx.moveTo).toHaveBeenCalledTimes(1);
        expect(ctx.stroke).not.toHaveBeenCalled();
        expect(ctx.strokeRect).toHaveBeenCalledTimes(1);
      }else{
        expect(ctx.moveTo).toHaveBeenCalledWith(50,100);
        expect(ctx.lineTo).toHaveBeenCalledWith(160,100);
        expect(ctx.stroke).toHaveBeenCalledTimes(1);
      }
      expect(ctx.fill).toHaveBeenCalledTimes(1);
      expect(ctx.quadraticCurveTo).toHaveBeenCalledTimes(4);
      expect(ctx.closePath).toHaveBeenCalledTimes(1);
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
    }
  });
});

 it('scales secondary diagram labels with a size shared by rendering and conservative camera fit',()=>{
    expect(inductionSecondaryLabelSize(684,650)).toBe(14);
    expect(inductionSecondaryLabelSize(3840,2160)).toBe(inductionFixedLabelSizes(3840,2160).field);
    expect(inductionSecondaryLabelSize(3840,2160)).toBeGreaterThanOrEqual(20);
  });

  it('scales the field and load labels on a projection-size canvas without enlarging compact text',()=>{
    expect(inductionFixedLabelSizes(684,650)).toEqual({field:14,load:13});
    const p=inductionFixedLabelSizes(3840,2160);
    expect(p.field).toBeGreaterThanOrEqual(20);
    expect(p.load).toBeGreaterThanOrEqual(19);
  });
