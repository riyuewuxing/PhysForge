from pathlib import Path
import subprocess as sp,json,hashlib,statistics,os
d=Path('evidence')/('teaching-recorder-'+os.environ['PF_BASE'])
s=d/'report.json'
h=lambda b:hashlib.sha256(b).hexdigest()
doc=json.loads(s.read_bytes());rows=doc['rows'];assert doc['source']==os.environ['TRIAL_SHA']and doc['product']==os.environ['PF_PRODUCT']
out={'raw':h(s.read_bytes()),'rows':[]}
for item in rows:
 if item['status']!='OK':continue
 p=d/item['video']['file'];assert h(p.read_bytes())==item['video']['sha256']
 info=json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_streams','-of','json',str(p)]))['streams'][0]
 w=info['width'];H=info['height'];assert info['codec_name']in ('vp8','vp9')
 target=item['width']==1440
 # In this fixed viewport, x=[39%,46%], y=[10%,60%] encloses the oil path
 # but excludes both the probe and the unrelated yellow readout/legend.
 outrow={'file':p.name,'input':h(p.read_bytes()),'codec':info['codec_name'],'w':w,'h':H}
 if target:
  assert w==1366 and H==812
  wd,ht,x0,y0=94,404,532,82
  cmd=['ffmpeg','-v','error','-i',str(p),'-vf','crop=94:404:532:82','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24','-']
  data=sp.check_output(cmd);n=wd*ht*3;assert len(data)%n==0
  pos=[];population=[];light=item['palette']=='projector'
  assert light==(doc['base']=='pages')
  frames=[]
  # Canvas uses #92400e on projector and #fbbf24 on chalkboard, not the same fill.
  # Keep the original geometry, >50 ROI pixel count and time direction checks.
  for i in range(0,len(data),n):
   a=data[i:i+n];ys=[j//(wd*3)+y0 for j in range(0,n,3)if ((103<a[j]<193 and 28<a[j+1]<95 and a[j+2]<62 and a[j]-a[j+2]>88) if light else (a[j]>185 and a[j+1]>115 and a[j+2]<130 and a[j]-a[j+2]>115))]
   population.append(len(ys))
   if not pos or not ys or abs(pos[-1]-statistics.median(ys))>3 or i+n==len(data):
    name=p.stem+'-frame-'+str(i//n)+'.ppm';(d/name).write_bytes(b'P6\n94 404\n255\n'+a);frames.append(name)
   assert len(ys)>50
   pos.append(statistics.median(ys))
  downward=item['key']=='millikan-free-fall';sign=1 if downward else -1
  assert abs(pos[0]-311)<=4 and abs(pos[-1]-(460 if downward else 162))<=5, pos
  assert all(sign*(j-i)>=-3 for i,j in zip(pos,pos[1:]))
  assert len(set(round(v/5)for v in pos))>=4
  outrow.update(frames=len(pos),medianY=pos,recipe=cmd,population=population,framesKept=frames)
 else:
  cmd=['ffmpeg','-v','error','-i',str(p),'-vf','scale=96:56','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24','-']
  data=sp.check_output(cmd);n=96*56*3;assert len(data)%n==0 and len(data)>2*n
  outrow.update(frames=len(data)//n,digest=h(data),recipe=cmd)
 out['rows'].append(outrow)
 (d/'decoded.json').write_text(json.dumps(out,indent=1))
assert len(out['rows'])==9
