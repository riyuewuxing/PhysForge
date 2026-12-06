import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

// Decoder/validation only. The browser proof supplies unmodified MediaRecorder
// bytes and separately observed production paint coordinates; this module does
// not encode, generate or alter a native movie.
const ffprobe=()=>process.env.PHYSFORGE_FFPROBE_BIN||'ffprobe';
const ffmpeg=()=>process.env.PHYSFORGE_FFMPEG_BIN||'ffmpeg';
const run=(bin,args)=>execFileSync(bin,args,{maxBuffer:96*1024*1024,timeout:55000});
const rgb={blue:[56,189,248],pink:[244,114,182],metal:[71,85,105]};
const near=(a,b,t)=>Number.isFinite(a)&&Math.abs(a-b)<=t;
const coords=q=>[q.x1,q.x2];

function longest(mask){
  let best=[0,0],start=-1;
  for(let i=0;i<=mask.length;i++){
    if(mask[i]&&start<0)start=i;
    if(!mask[i]&&start>=0){if(i-start>best[1]-best[0])best=[start,i];start=-1;}
  }
  return best;
}
function scan(data,at,w,h,pixel,Q){
  const runFor=color=>{
    const target=rgb[color],mask=new Uint8Array(w);
    for(let x=0;x<w;x++){
      let count=0;
      for(let y=0;y<h;y++){
        const f=at+(y*w+x)*3;
        if(target.every((v,k)=>Math.abs(v-data[f+k])<=35))count++;
      }
      if(count>=h*.60)mask[x]=1;
    }
    const [l,r]=longest(mask);
    assert.ok(r-l>=pixel*.62&&r-l<=pixel*1.12,'Decoded '+color+' sphere strip absent or scaled: '+(r-l));
    return (l+r-1)/2;
  };
  const metal=x=>{
    let matches=0;
    for(let y=0;y<h;y++)for(let dx=-3;dx<=3;dx++){
      const f=at+(y*w+x+dx)*3;
      if(rgb.metal.every((v,k)=>Math.abs(v-data[f+k])<=22))matches++;
    }
    return matches>=h*7*.7;
  };
  assert.ok(metal(Math.round(Q.walls[0]))&&metal(Math.round(Q.walls[1])),'A decoded steel wall is missing from the fixed arena strip');
  return {x1:runFor('blue'),x2:runFor('pink')};
}

export function decodeNative(file,Q){
  const probe=JSON.parse(run(ffprobe(),['-v','error','-select_streams','v:0','-show_streams','-show_frames',
    '-show_entries','stream=codec_name,width,height:frame=pts_time,best_effort_timestamp_time','-of','json',file]).toString('utf8'));
  assert.equal(probe.streams.length,1);
  assert.deepEqual([probe.streams[0].codec_name,probe.streams[0].width,probe.streams[0].height],['vp8',...Q.size]);
  const [w,h]=Q.size,band=12,y=Math.max(0,Math.min(h-band,2*Math.floor((Q.cy-band/2)/2)));
  const raster=run(ffmpeg(),['-v','error','-threads','1','-i',file,'-map','0:v:0','-an','-sn',
    '-vf','crop='+w+':'+band+':0:'+y+',format=rgb24','-vsync','0','-threads','1','-f','rawvideo','pipe:1']);
  const stride=w*band*3;
  assert.equal(raster.length,probe.frames.length*stride,'PTS and raw decode frame counts disagree');
  assert.ok(probe.frames.length>0,'No native decoded frames');
  return probe.frames.map((f,i)=>({pts:Number(f.best_effort_timestamp_time??f.pts_time),...scan(raster,i*stride,w,band,Q.diameter,Q)}));
}

export function provePrefix(frames,initial){
  assert.ok(frames.length&&frames.every(f=>Number.isFinite(f.pts)&&coords(f).every((x,i)=>near(x,initial[i],2.2))),
    'Native prefix does not decode to the stationary pre-Play zero pose');
  return {frames:frames.length,firstPts:frames[0].pts,centers:coords(frames[0])};
}

export function proveNativeMotion(frames,witness){
  const {prefixFrames,initial,final,right,left,transfer,rightX,leftX,elastic,speed,ppm}=witness;
  assert.ok(frames.length>=40&&frames.every(f=>[f.x1,f.x2,f.pts].every(Number.isFinite)),'Missing native motion samples');
  const zero=provePrefix(frames.slice(0,prefixFrames),initial);
  assert.ok(frames.every((f,i)=>i===0||f.pts>frames[i-1].pts),'Decoded frame PTS must advance strictly; no repeated/implicit/clipped times');
  const start=frames.findIndex(f=>f.x1>initial[0]+2.2);
  assert.ok(start>=prefixFrames&&start<frames.length-20,'No real moving blue sphere after the zero-time prefix');
  const last=frames.findLastIndex((f,i)=>i>start&&coords(f).some((v,k)=>Math.abs(v-coords(frames[i-1])[k])>.65));
  assert.ok(last>start,'No changing native scene after playback began');
  const moving=frames.slice(start,last+1),flags=moving.filter((f,i)=>i&&coords(f).some((v,k)=>Math.abs(v-coords(moving[i-1])[k])>.65)).length;
  const maxGap=Math.max(...moving.slice(1).map((f,i)=>f.pts-moving[i].pts));
  assert.ok(moving.length>=36&&flags>=25,'Insufficient changing native video frames');
  assert.ok(maxGap<=.19,'A decoder gap omits real moving phase data: '+maxGap);
  const gap=frames[last].pts-frames[start].pts;
  assert.ok(gap>=Math.max(1.3,right.to.t/speed-.52),'Native motion span does not support actual half-speed right response');
  assert.ok(coords(frames.at(-1)).every((x,i)=>near(x,final[i],4)),'Decoded movie does not contain the actual final painted pose');

  const matchTime=(f,mark)=>{
    const media=f.pts-frames[start].pts;
    const actual=(mark.wallMs-witness.firstMotion.wallMs)/1000;
    return Math.abs(media-actual)<=.38&&media>=mark.t/speed-.52;
  };
  const direction=(x,i,sign,p)=> {
    if(i<3||i+3>=frames.length)return false;
    const before=frames.slice(Math.max(start,i-14),i),after=frames.slice(i+1,i+15);
    return before.some(f=>sign*(x-f[p])>=8)&&after.some(f=>sign*(x-f[p])>=8)&&
      frames.slice(i-2,i+3).every(f=>sign*(f[p]-x)<=1);
  };
  // Allow for a single decoded inter-frame interval, not alibi wall delay.
  const reach=Math.min(16,Math.max(5,maxGap*speed*2.6*ppm/2+3));
  const ri=frames.findIndex((f,i)=>i>start+6&&
    (elastic?(Math.abs(f.x2-rightX)<=reach&&direction(f.x2,i,1,'x2')):
      Math.abs(f.x2-rightX)<=3&&i+3<frames.length&&
      frames.slice(Math.max(start,i-12),i).some(q=>f.x2-q.x2>=7)&&
      frames.slice(i+1).every(q=>Math.abs(q.x2-f.x2)<=2.6)));
  assert.ok(ri>start&&matchTime(frames[ri],right.to),'No timed actual decoded right-wall reversal or sustained stop');
  const ti=frames.findIndex((f,i)=>i>start&&i<ri&&matchTime(f,transfer.to)&&
    Math.abs(f.x1-transfer.to.x1)<=Math.max(6,reach)&&Math.abs(f.x2-transfer.to.x2)<=Math.max(6,reach));
  assert.ok(ti>start,'No paired decoded positions around the first transfer');
  let leftMedia=null;
  if(left){
    assert.ok(elastic,'Only the naturally observed elastic left event is in scope');
    const li=frames.findIndex((f,i)=>i>ri+4&&matchTime(f,left.to)&&
      Math.abs(f.x1-leftX)<=reach&&direction(f.x1,i,-1,'x1'));
    assert.ok(li>ri,'Claimed live left event absent from genuine decoded positions or timing');
    leftMedia={index:li,pts:frames[li].pts,x1:frames[li].x1};
  }
  return {zero,totalFrames:frames.length,movingCount:moving.length,changedFrames:flags,movingPtsS:gap,maxMovingPtsGapS:maxGap,
    transfer:{index:ti,pts:frames[ti].pts},right:{index:ri,pts:frames[ri].pts,x2:frames[ri].x2},
    left:leftMedia,last:{pts:frames.at(-1).pts,centers:coords(frames.at(-1))}};
}

// Fixture data tests the validator, never supplied as a rendered artifact.
export function selfTest(){
  const frames=Array.from({length:143},(_,i)=>{
    const u=Math.max(0,i-4),x1=u<24?100+u*.8: u<121?119.2:119.2-(u-121)*.1;
    const x2=u<24?220:u<104?220+(u-24):300;
    return {pts:i*.04,x1,x2};
  });
  const w={prefixFrames:4,initial:[100,220],final:coords(frames.at(-1)),elastic:false,speed:.5,ppm:65,leftX:20,rightX:300,
    firstMotion:{t:.012,wallMs:1000},transfer:{to:{t:.48,x1:119.2,x2:220,wallMs:1880}},right:{to:{t:2.08,wallMs:5080}}};
  assert.ok(proveNativeMotion(frames,w).right);
  assert.throws(()=>proveNativeMotion(frames.map(f=>({...f,x1:100,x2:220})),{...w,final:[100,220]}));
  assert.throws(()=>proveNativeMotion(frames.map(f=>({...f,pts:f.pts/2})),w));
  assert.throws(()=>proveNativeMotion(frames.map((f,i)=>i===70?{...f,pts:69*.04}:f),w));
  assert.throws(()=>proveNativeMotion(frames.map((f,i)=>i===73?{...f,pts:f.pts+.23}:i>73?{...f,pts:f.pts+.23}:f),w));
  assert.throws(()=>proveNativeMotion(frames.map((f,i)=>i>109?{...f,x2:300+(i-109)*.6}:f),{...w,final:[w.final[0],319.8]}));
  assert.throws(()=>proveNativeMotion(frames,{...w,right:{to:{t:2.08,wallMs:6500}}}));
  assert.throws(()=>proveNativeMotion(frames,{...w,elastic:true,left:{to:{t:2.45,wallMs:5840}}}));
  assert.throws(()=>provePrefix([{pts:0,x1:104,x2:220}],[100,220]));
  const elastic=Array.from({length:246},(_,i)=>{
    const u=Math.max(0,i-4),x1=u<24?100+u*.8:u<151?119.2:u<223?119.2-(u-151)*1.1:40+(u-223)*1.1;
    const x2=u<24?220:u<104?220+(u-24):u<151?300-(u-104):253;
    return {pts:i*.04,x1,x2};
  });
  const yes={...w,elastic:true,leftX:40,left:{to:{t:4.46,wallMs:9850}},final:coords(elastic.at(-1))};
  assert.ok(proveNativeMotion(elastic,yes).left);
  assert.ok(!proveNativeMotion(elastic,{...yes,left:null}).left);
  assert.throws(()=>proveNativeMotion(elastic.map((q,i)=>i>227?{...q,x1:40}:q),{...yes,final:[40,253]}));
  return 12;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url&&process.argv.includes('--self-test')){
  console.log('B4 video validator fixtures:',selfTest());
}
