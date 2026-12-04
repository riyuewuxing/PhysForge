import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

// This decoder sees the original VP8's narrow rod-only raster strip, not app
// telemetry, Canvas calls, synthetic animation, or a resized screen recording.
export function decodeE04Native(file, geo) {
  const ffprobe=process.env.PHYSFORGE_FFPROBE_BIN||'ffprobe';
  const ffmpeg=process.env.PHYSFORGE_FFMPEG_BIN||'ffmpeg';
  const tool={maxBuffer:32*1024*1024,timeout:20_000};
  const meta=JSON.parse(execFileSync(ffprobe,['-v','error','-select_streams','v:0','-show_streams','-show_frames',
    '-show_entries','stream=codec_name,width,height:frame=pts_time,best_effort_timestamp_time','-of','json',file],tool));
  assert.equal(meta.streams.length,1);
  assert.deepEqual([meta.streams[0].codec_name,meta.streams[0].width,meta.streams[0].height],['vp8',...geo.size]);
  const {x,y,w,h}=geo.roi;
  const raster=execFileSync(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-threads','1','-i',file,
    '-an','-sn','-vf','crop='+w+':'+h+':'+x+':'+y,'-pix_fmt','rgb24','-vsync','0','-f','rawvideo','pipe:1'],tool);
  const stride=w*h*3;
  assert.equal(raster.length,meta.frames.length*stride,'Decoded frame count does not match PTS');
  return meta.frames.map((frame,i)=>({
    pts:Number(frame.best_effort_timestamp_time??frame.pts_time),cx:rodCenter(raster.subarray(i*stride,(i+1)*stride),w,h,x)
  }));
}

function rodCenter(rgb,w,h,startX) {
  // Bright cyan body is distinct from orange current and muted field crosses.
  // The crop is away from velocity labels, rail metal and the feathered wake.
  const cols=Array.from({length:w},(_,x)=>{
    let n=0,rgbIndex=x*3;
    for(let y=0;y<h;y++,rgbIndex+=w*3){
      const r=rgb[rgbIndex],g=rgb[rgbIndex+1],b=rgb[rgbIndex+2];
      if(g>=122&&b>=150&&g-r>=37&&b-r>=53)n++;
    }
    return n;
  });
  const qualifying=cols.map((n,i)=>n>=Math.ceil(h*.55)?i:-1).filter(i=>i>=0);
  if(qualifying.length<3||qualifying.length>26||qualifying.at(-1)-qualifying[0]+1>28)return null;
  const n=qualifying.reduce((s,i)=>s+cols[i],0);
  return startX+qualifying.reduce((s,i)=>s+(i+.5)*cols[i],0)/n;
}

export function proveE04Prefix(frames,initialX) {
  assert.ok(frames.length>=1&&frames.length<=20,'No bounded decoded pre-Play prefix');
  assert.ok(frames.every(f=>Number.isFinite(f.pts)&&Number.isFinite(f.cx)&&Math.abs(f.cx-initialX)<=3.5),
    'Pre-Play WebM did not actually show the zero-time conductor at its initial position');
  assert.ok(frames.every((f,i)=>i===0||f.pts>frames[i-1].pts),'Prefix PTS is not strictly increasing');
  return {frames:frames.length,firstPts:frames[0].pts,lastPts:frames.at(-1).pts};
}

export function proveE04Clip(frames,witness) {
  const {prefixCount,initialX,lateX,nativeMotionSpanS,nativePlateauSpanS}=witness;
  const prefix=proveE04Prefix(frames.slice(0,prefixCount),initialX);
  assert.ok(frames.length>=55&&frames.length<=550,'Unexpected native encoded extent');
  assert.ok(lateX-initialX>=20,'Insufficient expected movement of the drawing before it follows the rod');
  assert.ok(frames.slice(prefixCount).every((f,i)=>Number.isFinite(f.pts)&&Number.isFinite(f.cx)
    &&f.pts>frames[prefixCount+i-1].pts),'A decoded active frame lacks a rod or strictly increasing PTS');
  const before=frames.findIndex((f,i)=>i>=prefixCount&&f.cx-initialX>4.5);
  const plateau=frames.findIndex((f,i)=>i>before&&f.cx>=lateX-4.0);
  assert.ok(before>=prefixCount&&plateau>=before+6,'Missing genuine early onscreen travel before the schematic plateau');
  const moving=frames.slice(before,plateau+1), steady=frames.slice(plateau);
  assert.ok(moving.every((f,i)=>i===0||f.cx>=moving[i-1].cx-2.0),'Unexpected reverse motion or decode discontinuity');
  assert.ok(moving.filter((f,i)=>i&&f.cx-moving[i-1].cx>.35).length>=7,'Native clip contains too few resolved moving positions');
  assert.ok(steady.length>=30&&steady.every(f=>Math.abs(f.cx-lateX)<=4.5),'Rod was not visible throughout the schematic plateau');
  const active=frames.slice(before),maxGap=Math.max(...active.slice(1).map((f,i)=>f.pts-active[i].pts));
  assert.ok(maxGap<=.18,'Native moving/post-transition PTS gap exceeds observed continuity bound: '+maxGap);
  const motionSpan=moving.at(-1).pts-moving[0].pts,plateauSpan=steady.at(-1).pts-steady[0].pts;
  assert.ok(motionSpan>=.12&&Math.abs(motionSpan-nativeMotionSpanS)<=.28,
    'Decoded early movement duration does not agree with real rendered wall time');
  assert.ok(plateauSpan>=.75&&Math.abs(plateauSpan-nativePlateauSpanS)<=.36,
    'Decoded continued plateau did not cover the witnessed physical post-threshold interval');
  return {prefix,frames:frames.length,firstMotionPts:moving[0].pts,plateauPts:steady[0].pts,
    finalPts:steady.at(-1).pts,motionSpan,plateauSpan,maxMovingAndLatePtsGapS:maxGap,
    movingFrames:moving.length,postTransitionFrames:steady.length,firstPx:frames[0].cx,lastPx:steady.at(-1).cx};
}

// Fixtures are independent input to the validator; no generated bytes are
// passed as browser, video, picture, or science evidence.
function validateFixtures() {
  const w={prefixCount:3,initialX:100,lateX:154,nativeMotionSpanS:.50,nativePlateauSpanS:1.26};
  const frames=Array.from({length:110},(_,i)=>({pts:i===0?0:i<3?i*.0167:.2+(i-3)*.0167,
    cx:i<4?100:100+Math.min(54,(i-4)*1.70)}));
  assert.ok(proveE04Clip(frames,w).postTransitionFrames>30);
  assert.throws(()=>proveE04Prefix([{pts:0,cx:106}],100));
  assert.throws(()=>proveE04Clip(frames.map(v=>({...v,cx:100})),w));
  assert.throws(()=>proveE04Clip(frames.map((v,i)=>i===12?{...v,cx:null}:v),w));
  assert.throws(()=>proveE04Clip(frames.map((v,i)=>i===40?{...v,pts:frames[39].pts}:v),w));
  assert.throws(()=>proveE04Clip(frames.map((v,i)=>i>=26?{...v,pts:v.pts+.45}:v),w));
  assert.throws(()=>proveE04Clip(frames.map((v,i)=>i>80?{...v,cx:160}:v),w));
  assert.throws(()=>proveE04Clip(frames,{...w,nativeMotionSpanS:1.2}));
  assert.throws(()=>proveE04Clip(frames,{...w,nativePlateauSpanS:2.2}));
  const raw=Uint8Array.from({length:18*8*3},(_,i)=>{
    const col=Math.floor(i/3)%18;
    return col>=8&&col<13?[72,203,233][i%3]:[23,28,32][i%3];
  });
  assert.equal(rodCenter(raw,18,8,30),40.5);
  assert.equal(rodCenter(new Uint8Array(raw.length),18,8,30),null);
  console.log('E04 native-media validator: 11 encoded-trace/color fixture checks passed; no browser/native evidence produced.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&process.argv[2]==='--self-test')validateFixtures();
