import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

// Decode actual VP8 pixels; no source state, timestamps from the app, or
// manufactured frames enter this stage. Crops are diagnostic, not delivered media.
export function decodeM11Native(file,geo){
  const ffprobe=process.env.PHYSFORGE_FFPROBE_BIN||'ffprobe',ffmpeg=process.env.PHYSFORGE_FFMPEG_BIN||'ffmpeg';
  const opts={maxBuffer:128*1024*1024,timeout:25_000};
  const data=JSON.parse(execFileSync(ffprobe,['-v','error','-select_streams','v:0','-show_streams','-show_frames',
    '-show_entries','stream=codec_name,width,height:frame=pts_time,best_effort_timestamp_time','-of','json',file],opts));
  assert.equal(data.streams.length,1);
  assert.deepEqual([data.streams[0].codec_name,data.streams[0].width,data.streams[0].height],['vp8',...geo.size]);
  const count=data.frames.length;
  assert.ok(count>=1&&count<=500,'Unexpected native video length');
  const crop=r=>execFileSync(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-threads','1','-i',file,'-an','-sn',
    '-vf','crop='+r.w+':'+r.h+':'+r.x+':'+r.y,'-pix_fmt','rgb24','-vsync','0','-f','rawvideo','pipe:1'],opts);
  const bob=crop(geo.lane),pivot=crop(geo.pin);
  const fb=geo.lane.w*geo.lane.h*3,fp=geo.pin.w*geo.pin.h*3;
  assert.equal(bob.length,count*fb);assert.equal(pivot.length,count*fp);
  return data.frames.map((f,i)=>({pts:Number(f.best_effort_timestamp_time??f.pts_time),
    bob:point(bob.subarray(i*fb,(i+1)*fb),geo.lane,false),
    pivot:point(pivot.subarray(i*fp,(i+1)*fp),geo.pin,true)}));
}
function point(rgb,b,white){
  let count=0,xs=0,ys=0;
  for(let y=0,i=0;y<b.h;y++)for(let x=0;x<b.w;x++,i+=3){
    const r=rgb[i],g=rgb[i+1],bl=rgb[i+2];
    const yes=white?r>=172&&g>=177&&bl>=179&&Math.max(r,g,bl)-Math.min(r,g,bl)<40:
      g>=103&&bl>=155&&g-r>=35&&bl-r>=55;
    if(yes){count++;xs+=x+.5;ys+=y+.5;}
  }
  return count>=(white?10:32)&&count<=(white?b.w*b.h:2600)?{x:b.x+xs/count,y:b.y+ys/count,count}:null;
}
const close=(p,q,t)=>p&&Math.hypot(p.x-q.x,p.y-q.y)<=t;
export function proveZero(frames,witness){
  assert.ok(frames.length>=1&&frames.length<=20);
  assert.ok(frames.every((f,i)=>Number.isFinite(f.pts)&&(i===0||f.pts>frames[i-1].pts)&&
    close(f.bob,witness.initial,3)&&close(f.pivot,witness.pivot,2.8)),'Genuine decoded pre-Play rod endpoints absent');
  return {frames:frames.length,first:frames[0].pts,last:frames.at(-1).pts};
}
export function proveCycle(frames,w){
  const {initial,pivot,length,period,amplitude,prefixCount,wallBetweenZerosS}=w;
  const prefix=proveZero(frames.slice(0,prefixCount),w);
  assert.ok(frames.length>=70&&frames.length<=500&&amplitude>=7,'Insufficient native frame or motion support');
  const start=frames.findIndex((f,i)=>i>=prefixCount&&f.bob&&f.bob.x<initial.x-Math.min(4,amplitude*.3));
  assert.ok(start>=prefixCount,'No real measured bob movement');
  const active=frames.slice(start);
  for(const [i,f] of active.entries()){
    assert.ok(Number.isFinite(f.pts)&&(i===0||f.pts>active[i-1].pts),'Missing or reversed decoded PTS');
    assert.ok(close(f.pivot,pivot,2.8)&&f.bob,'Fixed pivot/bob pixel support lost');
    assert.ok(Math.abs(Math.hypot(f.bob.x-pivot.x,f.bob.y-pivot.y)-length)<=3.4,'Bob left physical rod radius');
  }
  const maxGap=Math.max(...active.slice(1).map((f,i)=>f.pts-active[i].pts));
  assert.ok(maxGap<=.18,'Oversized observed native media frame gap: '+maxGap);
  const tolerance=Math.max(2.2,amplitude*.015);
  const down=active.findIndex(f=>f.bob.x<=pivot.x);
  const left=active.findIndex((f,i)=>i>down&&f.bob.x<=pivot.x-amplitude+tolerance);
  const up=active.findIndex((f,i)=>i>left&&f.bob.x>=pivot.x);
  const returned=active.findIndex((f,i)=>i>up&&f.bob.x>=pivot.x+amplitude-tolerance);
  assert.ok(down>=0&&left>down&&up>left&&returned>up,'Wrong decoded phase order or no true full excursion');
  assert.ok(active.length-returned>=3);
  const elapsedCross=active[up].pts-active[down].pts;
  assert.ok(Math.abs(elapsedCross-wallBetweenZerosS)<=.26&&elapsedCross>=period*.76,
    'Native opposite-direction crossings disagree with independent live wall interval');
  const changed=active.filter((f,i)=>i&&Math.abs(f.bob.x-active[i-1].bob.x)>.21).length;
  assert.ok(changed>=14,'Native flicker/padding cannot substitute for visibly moving positions');
  return {prefix,frames:frames.length,maxActiveGapS:maxGap,changedXFrames:changed,firstMotionPts:active[0].pts,
    pts:{descending:active[down].pts,left:active[left].pts,ascending:active[up].pts,returned:active[returned].pts,
      final:active.at(-1).pts},elapsedCross,extremeXPx:[Math.min(...active.map(f=>f.bob.x)),Math.max(...active.map(f=>f.bob.x))]};
}
function selfTest(){
  const p={x:450,y:190},length=252,theta=2*Math.PI/180,T=2.007242782463844,A=length*Math.sin(theta);
  const bob=q=>({x:p.x+length*Math.sin(q),y:p.y+length*Math.cos(q)});
  const w={initial:bob(theta),pivot:p,length,amplitude:A,period:T,prefixCount:3,wallBetweenZerosS:T};
  const good=Array.from({length:260},(_,i)=>{
    const t=Math.max(0,(i-3)/55);
    return {pts:i/55,pivot:p,bob:bob(theta*Math.cos(Math.PI*t/T))};
  });
  assert.ok(proveCycle(good,w).changedXFrames>=14);
  assert.throws(()=>proveZero([{pts:0,bob:{x:474,y:442},pivot:p}],w));
  assert.throws(()=>proveCycle(good.map(f=>({...f,bob:w.initial})),w));
  assert.throws(()=>proveCycle(good.slice(0,150),w));
  assert.throws(()=>proveCycle(good.map((f,i)=>i===80?{...f,pts:good[79].pts}:f),w));
  assert.throws(()=>proveCycle(good.map((f,i)=>i>=90?{...f,pts:f.pts+.21}:f),w));
  assert.throws(()=>proveCycle(good.map((f,i)=>i===83?{...f,pivot:{x:461,y:190}}:f),w));
  assert.throws(()=>proveCycle(good.map((f,i)=>i===83?{...f,bob:{...f.bob,y:f.bob.y-8}}:f),w));
  assert.throws(()=>proveCycle(good,{...w,wallBetweenZerosS:3.1}));
  console.log('M11 native-cycle decoder: 9 validator fixtures pass; no real media/browser proof was produced.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&process.argv[2]==='--self-test')selfTest();
