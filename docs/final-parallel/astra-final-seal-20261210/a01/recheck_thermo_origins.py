#!/usr/bin/env python3
"""Read the original public artifact supplied by path. No simulation or network access."""
import json, hashlib, zipfile,io,pathlib,sys
raw=pathlib.Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(raw).hexdigest()=="63ba95c7e6728210f31338cec5ba34733bcc11d18e55e692b07753d1e9ce798b"
z=zipfile.ZipFile(io.BytesIO(raw))
import math
r=json.loads(z.read('report.json'));assert r['run']=='48496552201' and r['product']=='2839844348a6b5e745e83c137b0e33b10409314d'
safe={'kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle','md-400-pollen','md-fast-sample','carnot-crossed-reservoirs','rect-pv-wide'}
rows=[x for x in r['rows'] if x['model']=='thermo-cycles-kinetic-md'];assert len(rows)==14 and {(x['stock'],x['host']) for x in rows}=={(k,h) for k in safe for h in ['web','file']}
out=[];R=8.31446261815324
def close(a,b,t=1e-10):assert abs(a-b)<=t*max(1,abs(a),abs(b)),(a,b)
for x in rows:
 k=x['stock'];assert x['status']=='PASS' and not x['errors'] and not x['external']
 for p in x['images']:b=z.read(p['file']);assert len(b)==p['bytes'] and hashlib.sha256(b).hexdigest()==p['sha256']
 if x['host']=='file':
  b=z.read(k+'.html');assert len(b)==x['html']['bytes'] and hashlib.sha256(b).hexdigest()==x['html']['sha256']
 q=x['science'];a={'key':k,'host':x['host'],'signed':False,'images':x['images'],'html':x.get('html'),'originalStatus':x['status']}
 if x['type']=='md':
  ff=x['frameFile'];b=z.read(ff['file']);assert len(b)==ff['bytes'] and hashlib.sha256(b).hexdigest()==ff['sha256'];f=json.loads(b);e0=f[0]['e']
  assert f and len(f)==x['sampleCount'] and x['pausedRaster']!=x['initialRaster']
  last=-1.;nr=0;dr=0.;pt=0.;pr=0.;sig=set()
  for y in f:
   assert y['t']>=last;last=y['t'];sig.add((y['t'],y['impulse'],y['collisions']))
   assert y['n']=={'kinetic-md-300-maxwell':300,'md-400-pollen':400,'md-fast-sample':200}[k] and y['particles']==y['n']+y['pollen'] and y['physicalSpeed']==(2 if k=='md-fast-sample' else 1)
   dr=max(dr,abs(y['e']-e0)/e0);pt=max(pt,abs(y['temperature']-y['gasE']/y['n']))
   if y['t']>0 and 'wall' in y:pr=max(pr,abs(y['wall']-y['impulse']/(4*y['L']*y['t'])));nr+=1
  assert len(sig)>10 and nr>5 and dr<1e-11 and pt<1e-9 and pr<1e-8 and q['maxCollision']>0
  a['independent']={'savedFrames':len(f),'uniquePhysicalStateTuples':len(sig),'e0':e0,'maxFractionEnergyDrift':dr,'maxAbsEquipartitionTempError':pt,'maxAbsPressureRecomputeError':pr,'pressureSamples':nr,'file':ff}
 else:
  assert x['stableRaster']==x['initialRaster'] and x['transport']=='PLAY_STEP_SPEED_DISABLED_AND_T_ZERO'
  if k=='carnot-crossed-reservoirs':
   assert q['valid'] is False and q['noEfficiency'] and q['request']==[400,450];a['independent']={'invalidReservoirTempsK':[400,450],'efficiencyAbsent':True}
  else:
   assert q['valid'] and q['segments']==4;close(q['W'],q['Q']);assert abs(q['dU'])<1e-8
   if k=='carnot-ideal-cycle':wc=R*(600-300)*math.log(2.5);eta=1-300/600;peak=600
   else:
    v,p=(2.2,2) if k=='rect-pv-thermo-cycle' else (4,3);wc=R*300*(v-1)*(p-1);eta=(v-1)*(p-1)/(1.5*(p-1)+2.5*p*(v-1));peak=p*v*300
   close(q['W'],wc);close(q['eta'],100*eta);close(q['minK'],300);close(q['maxK'],peak);a['independent']={'cycleWorkJ':wc,'etaFraction':eta,'maxK':peak,'dUResidualJ':q['dU'],'netHeatMinusWorkJ':q['Q']-q['W']}
 out.append(a)
print(json.dumps({'source':r['driver'],'product':r['product'],'reportHash':hashlib.sha256(z.read('report.json')).hexdigest(),'rows':out}))
