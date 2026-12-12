# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
from PIL import Image,ImageChops,ImageStat
from pathlib import Path
import hashlib,json
o=Path('evidence/profile')
r=json.loads(z.read('profile/profile.json'))
b=r['stageBox']
x,y,w,h=[b[k] for k in ('x','y','width','height')]
rect=(int(x+.25*w),int(y+.23*h),int(x+.73*w),int(y+.78*h))
last=None; substantial=0; rows=[]
for f in r['compositor']:
 p=o/'frames'/f['name']
 b=z.read('profile/frames/'+f['name']);assert H(b)==f['sha256']
 im=Image.open(io.BytesIO(b)).convert('RGB')
 assert im.size==tuple(r['viewport'])
 a=im.crop(rect).resize((120,80),Image.Resampling.BOX)
 diff=0 if last is None else sum(ImageStat.Stat(ImageChops.difference(a,last)).mean)/3
 if diff>.08:substantial+=1
 rows.append({'name':f['name'],'timestamp':f['timestamp'],'stageRGB120x80Sha256':hashlib.sha256(a.tobytes()).hexdigest(),'meanAbsolute8BitChange':diff})
 last=a
res={'stageRect':rect,'note':'Compositor-capture arm only; JPEG/downsample differences audited. Not native presentation rate. Physical and draw timing use a separate arm.','distinctCropSHA':len({x['stageRGB120x80Sha256'] for x in rows}),'substantialTransitions':substantial,'frameCount':len(rows),'rows':rows}

assert json.loads(json.dumps(res))==json.loads(z.read('profile/compositor-proof.json')) and substantial>=2
assert r['product']=='a470090f35bae03489b31b2710eb833c3225fd22' and r['runner']=='9a3a5af811c463d5032bb5279a510bda57d650d6' and r['dpr']==1 and r['gl']['fieldLines']=='33' and r['gl']['conductors']=='10' and 'SwiftShader'in r['gl']['renderer']
assert not r['errors']and not r['foreign']and H(z.read('pages.SHA256SUMS'))=='33cb858505063c0c9d2339054bf4d1f59cdb27a9471078b40e5229eb95fb0dbc'
t=[]
for a in r['rows']:
 arm=a['arm'];u=json.loads(z.read('profile/'+arm+'-samples.json'));s=u['samples'];assert len(s)==a['count']==({'playing':150,'paused':60})[arm]
 samples=[q['sim']for q in s];delays=sorted(q['t']-j['t']for q,j in zip(s[1:],s));span=sum(delays);assert min(delays)>0 and abs(span-a['spanMs'])<.0001
 for q in [.5,.95]:
  assert abs(delays[int(q*(len(delays)-1))]-a['p'+str(int(q*100))])<.0001
 assert len(set(samples))==a['uniqueSim'] and max(abs(q*240-round(q*240))for q in samples)<1e-6
 changed=sum(i['sim']!=j['sim']and i['draws']>j['draws']for i,j in zip(s[1:],s));assert changed==a['submittedChangedSimFrames']==(149 if arm=='playing' else 0)
 assert all(abs(s[-1][k]-s[0][k]-qty)<1e-5 for k,qty in a['totals'].items())
 assert abs(sum(q['area'] for q in s)/len(s)-a['avgDamage'])<1e-7
 counts={k:[a['metrics'][g][k]for g in ['before','after']]for k in ['JSEventListeners','Nodes','JSHeapUsedSize','TaskDuration','ScriptDuration','LayoutDuration']}
 t.append(dict(arm=arm,n=len(s),changed=changed,changedDrawPerSecond=1000*changed/span,steps240=sorted(set(round((i-j)*240)for i,j in zip(samples[1:],samples))),p50=a['p50'],p95=a['p95'],p99=delays[int(.99*(len(delays)-1))],window=span,timing=counts,first=samples[0],last=samples[-1],damage=a['avgDamage'],measured=a['totals'],gcMS=[k[1]for k in a['topCPUms']if 'collector'in k[0]],gpuTimers=a['gpuTimerSamples']))
print(json.dumps(dict(reports={n:H(z.read(n))for n in names if n.startswith('profile/')and not n.endswith('.jpg')},product=r['product'],zip=digest,arm=t,gl=r['gl'],viewport=r['viewport'],stage=r['stageBox'],renderer=r['gl']['renderer'],composited={k:v for k,v in res.items()if k!='rows'})))
