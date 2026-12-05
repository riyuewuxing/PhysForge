import {describe,expect,it} from 'vitest';
import {layoutB1EventCallouts} from './eventCallouts.js';

const pick=(x:number,y:number,text='出界')=>({anchor:{x,y},text,width:90});

describe('B1 event labels are screen-space callouts, not a change to the pins',()=>{
  it('keeps the exact anchor and finds a clean callout beside a trajectory bundle',()=>{
    const label=pick(300,180);
    const trails=[0,18,36,54].map(i=>[{x:310+i,y:85},{x:310+i,y:270}]);
    const [out]=layoutB1EventCallouts([label],trails,[label.anchor],[],600,400,25);
    expect(out?.anchor).toEqual(label.anchor);
    expect(out?.trackHits).toBe(0);
    expect(out?.box.right).toBeLessThan(296);
  });

  it('protects the readout lane, chart and adjacent labels at the same pin',()=>{
    const a=pick(188,161,'入界'),b=pick(188,161),r={left:225,right:340,top:0,bottom:290};
    const labels=layoutB1EventCallouts([a,a,b],[],[a.anchor],[r],350,302,25);
    expect(labels).toHaveLength(2);
    expect(labels.every(x=>x.box.right<225&&x.box.left>=8&&x.box.top>=8)).toBe(true);
    expect(labels[0]!.box.bottom<labels[1]!.box.top||labels[1]!.box.bottom<labels[0]!.box.top).toBe(true);
  });

  it('does not pin offscreen labels to a false edge or draw through occupied UI',()=>{
    const a=pick(-2,90),b=pick(40,60);
    expect(layoutB1EventCallouts([a,b],[],[b.anchor],[{left:0,right:150,top:0,bottom:150}],150,150,24)).toEqual([]);
  });
});
