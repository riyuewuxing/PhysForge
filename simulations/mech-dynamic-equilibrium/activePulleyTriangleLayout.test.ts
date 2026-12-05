import {describe,expect,it} from 'vitest';
import {activePulleyTriangleDrop} from './activePulleyTriangleLayout.js';

const cue={x:593,y:251,width:80,height:26};
const line=[{x:539,y:237},{x:693,y:264}] as const;
const upper=[{x:539,y:237},{x:693,y:210}] as const;
const weight=[{x:693,y:210},{x:693,y:264}] as const;
const triangle=[line,upper,weight] as const;

describe('M02 active pulley force-space cue clearance',()=>{
  it('computes the exact minimal display shift from real edge/envelope breakpoints',()=>{
    const dx=upper[1].x-upper[0].x, right=cue.x+cue.width/2+7;
    const desired=cue.y+cue.height/2+7-(upper[0].y+(upper[1].y-upper[0].y)*(right-upper[0].x)/dx);
    const drop=activePulleyTriangleDrop(triangle,[cue],1);
    expect(drop).toBeCloseTo(desired,12);
    for(const [a,b] of triangle){
      for(let i=0;i<=100;i++){
        const q=i/100,x=a.x+(b.x-a.x)*q,y=a.y+(b.y-a.y)*q;
        const shoulder=Math.max(0,cue.x-cue.width/2-7-x,x-right);
        expect(y+drop+shoulder).toBeGreaterThanOrEqual(cue.y+cue.height/2+7-1e-10);
      }
    }
  });

  it('leaves unoccluded placement exact and changes smoothly as the edge approaches the cue',()=>{
    expect(activePulleyTriangleDrop(triangle,[],1)).toBe(0);
    expect(activePulleyTriangleDrop(triangle,[{...cue,x:393,y:84}],1)).toBe(0);
    let prior=0;
    for(let x=400;x<=620;x+=.5){
      const next=activePulleyTriangleDrop(triangle,[{...cue,x}],1);
      expect(Math.abs(next-prior)).toBeLessThanOrEqual(.50000000001);
      prior=next;
    }
    expect(prior).toBeGreaterThan(0);
  });
});
