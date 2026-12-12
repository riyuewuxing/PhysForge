# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

pfx='exposures/'
read=lambda k:json.loads(z.read(k))
p=read(pfx+'report.json')
assert p['source']=='ab6f414cb36bf837d0ef4db9941b135c89875a6c' and p['runner']=='b8fd2b799e3b518789257ff542c136cb00cafdfe' and p['product']=='trial:fa992678e4b7dd9e23e225cff3238d38c9df6c24:96ab072fdb2322891ee6a4cb4a2abff468b2c002'
assert p['manifest']['manifestSha256']==H(z.read('bound-files.txt')) and p['manifest']['count']==648 and p['manifest']['gzip']<350000
assert p['manifest']['product']==p['product'] and p['manifest']['source']==p['runner']
assert len(z.read('bound-files.txt').splitlines())==648
allow={"x02a":["emf-voltmeter-across-source","half-bias-rg-bias","bulb-divider-vs-limit","caliper-micrometer-drill"],"b5":["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"],"c01":["solid-sphere-slip-to-roll","bowling-backspin-return","four-rigid-bodies-incline-race"],"c02":["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"]}; assert p['group'] in {'c01','c02','b5'} and p['route'] in {'root','pages'}
ks=allow[p['group']]
assert len(p['rows'])==2*len(ks) and {(r['key'],r['target'])for r in p['rows']}=={(k,x)for k in ks for x in [.28,2.9]}
a=[]
from PIL import ImageColor
for row in p['rows']:
 n=pfx+row['output']['name'];b=z.read(n)
 assert H(b)==row['output']['sha'] and len(b)==row['output']['bytes'] and row['errors']==[] and row['status']=='OBSERVED_ACTUAL_IMAGE'
 im=Image.open(io.BytesIO(b)).convert('RGB');assert im.size==(960,row['height'])
 start,end,times,coords=row['start'],row['end'],row['times'],row['coords']
 assert 2<=len(times)<=12 and start['t']==0 and end['t']>=row['target'] and times[-1]>times[0] and times==sorted(times)
 assert len(coords)==len(times)*row['columns'] and all(t[4]==1 and t[2]==4 for t in coords)
 assert len(row['labels'])>1 and row['overlap']==[] and row['maxScreenErr']<.65 and len(row['trace'])>=row['columns']
 assert all(v['residual']<.65 for v in row['trace']) and {t['c']for t in row['trace'] if t['i']==len(times)-1}==set(range(row['columns']))
 assert sum(t[3]=='#b83e0d' for t in coords)==row['columns']
 hits=0;final=0;amb=0;distinct=[];mixed=[];hidden=0
 for i,pt in enumerate(coords):
  x,y=int(pt[0]),int(pt[1]); rgb=im.getpixel((x,y))
  assert rgb[0]<250 and rgb[1]<251 and rgb[2]<252,(n,i,rgb)
  hits+=1
  later=[t for t in coords[i+1:] if (t[0]-x-.5)**2+(t[1]-y-.5)**2<=5**2]
  if later:
   amb+=1
   base=ImageColor.getrgb(pt[3]);potential=[]
   for t in later:
    c=ImageColor.getrgb(t[3])
    if (t[0]-x-.5)**2+(t[1]-y-.5)**2<=3**2:base=c;potential=[]
    else:potential.append(c)
   if base!=ImageColor.getrgb(pt[3]):hidden+=1
   if not potential:assert max(abs(u-v)for u,v in zip(rgb,base))<=1,(n,i,rgb,base)
   else:
    from scipy.optimize import linprog
    cols=[base]+potential;A=list(map(list,zip(*cols)));opt=linprog([0]*len(cols),A_ub=A+[[-u for u in r]for r in A],b_ub=[u+2 for u in rgb]+[2-u for u in rgb],A_eq=[[1]*len(cols)],b_eq=[1],bounds=(0,1))
    assert opt.success,(n,i,rgb,cols)
    mixed.append(dict(i=i,rgb=rgb,colours=cols))
  else:
   assert max(abs(u-v)for u,v in zip(rgb,ImageColor.getrgb(pt[3])))<=1,(n,rgb,pt)
   distinct.append(i)
  if pt[3]=='#b83e0d':
   assert rgb==(184,62,13);final+=1
 assert final==row['columns']
 a.append(dict(key=row['key'],target=row['target'],output=row['output'],height=row['height'],clock=end['t'],A=times[0],B=times[-1],n=len(times),positions=len(coords),pixels=hits,centresWithLaterNearNeighbours=amb,isolatedColourMatches=len(distinct),final=final,edgeMixture=mixed,occludedBySolidPoint=hidden,legend=len(row['legend']),axis=row['bounds'],timeAndVisibleState=row['match'],checked=len(row['trace']),maxError=row['maxScreenErr']))
assert len(a)==len([n for n in names if n.endswith('.png')])
print(json.dumps(dict(zip=digest,report=H(z.read(pfx+'report.json')),manifest=p['manifest'],group=p['group'],origin=p['route'],rows=a)))
