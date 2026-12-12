from pathlib import Path
import os,sys,subprocess as sp,json,hashlib
base=os.environ['PF_BASE'];pack=os.environ['PF_CLASSROOM'];root=Path('evidence')/('exports-'+base+'-'+pack)
report=root/'report.json';data=json.loads(report.read_text());h=lambda x:hashlib.sha256(x).hexdigest();assert data['product']==os.environ['PF_PRODUCT'];receipt={'product':data['product'],'source':os.environ['GITHUB_SHA'],'nativeReport':h(report.read_bytes()),'base':base,'pack':pack,'ffmpeg':sp.check_output(['ffmpeg','-version'],text=True).splitlines()[0],'rows':[]}
expected={"x02a":["emf-voltmeter-across-source","half-bias-rg-bias","bulb-divider-vs-limit","caliper-micrometer-drill"],"b5":["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"],"c01":["solid-sphere-slip-to-roll","bowling-backspin-return","four-rigid-bodies-incline-race"],"c02":["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"]}
assert len(data['rows'])==len(expected[pack]) and set(row['key']for row in data['rows'])==set(expected[pack]) and data['source']==os.environ['GITHUB_SHA']
for row in data['rows']:
 held=pack=='x02a'; assert row['status']=='PASS' and row['actualPlayback']['held']==held
 assert len({o['format'] for o in row['objects']})==6
 for o in row['objects']:
  assert Path(o['file']).name==o['file'];raw=(root/o['file']).read_bytes(); assert len(raw)==o['bytes'] and h(raw)==o['sha256']
 movie=next(x for x in row['objects'] if x['format']=='webm');fn=str(root/movie['file']);streams=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',fn]))['streams']; v=next(s for s in streams if s['codec_type']=='video');assert [v['width'],v['height']]==[row['sourceFrames'][0]['width'],row['sourceFrames'][0]['height']]
 command=['ffmpeg','-v','error','-threads','1','-i',fn,'-map','0:v:0','-vf','scale=96:56','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-']
 raw=sp.check_output(command);n=96*56*3;assert len(raw)%n==0;frames=[raw[i:i+n] for i in range(0,len(raw),n)];assert len(frames)>=2
 digest=[h(a) for a in frames];delta=[sum(abs(a-b) for a,b in zip(frames[0],x))/n for x in frames];clock=row['recordedClock']
 if held:assert max(delta)<2 and clock==[0,0] and row['sourceFrames'][0]['sha256']==row['sourceFrames'][-1]['sha256']
 else:assert clock[1]>clock[0] and max(delta)>0 and len(set(digest))>1 and row['sourceFrames'][0]['sha256']!=row['sourceFrames'][-1]['sha256']
 receipt['rows'].append({'key':row['key'],'held':held,'rawWebM':movie,'inputClock':clock,'codec':v['codec_name'],'decoded':len(frames),'unique':len(set(digest)),'maxMeanDiff':max(delta),'frameSha256':digest,'command':command})
(root/'second-decode.json').write_text(json.dumps(receipt,indent=2)+'\n');print('Independent FFmpeg, bound native target and all six downloaded objects:',len(receipt['rows']))
