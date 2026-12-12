# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
r=json.loads(z.read('gold/result.json'));assert r['product']=='a470090f35bae03489b31b2710eb833c3225fd22' and r['runner']=='9a3a5af811c463d5032bb5279a510bda57d650d6' and r['viewport']==[1024,571]and r['dpr']==1 and r['formalGold']==0
assert H(z.read('pages.SHA256SUMS'))=='33cb858505063c0c9d2339054bf4d1f59cdb27a9471078b40e5229eb95fb0dbc'
old={"gold/B2-matched.png":"167e6508dc9bf26187168071fec76f9c8b7e2b70175273f61f40e325b1b7d6cd","gold/B2-pair-matched.png":"e13457a46ea73dbfaa322626533948b9921c55dcb8af9b34e512b36e2e54614b","gold/B2-reference.png":"f8c6b4b72d8cae7b48a91b3574258b5b00697965c5f090d7dc20fdf71535bbdf","gold/B3-matched.png":"d27d0004cd282b87ad7c9c68f6f43e459636c36817f0973408e020479b029391","gold/B3-pair-matched.png":"4577c46bfb21bb48f45795fc3a1531d61e89237cb7165b0c94e13002b2c03255","gold/B3-reference.png":"4329c642ef84d56b3e604532f775c464b476c1f74732d535bfe947484636b5fc","gold/E04-matched.png":"2d26e00b361a62f56af3c1d6f42f3611b9c697c738d7e4a676be4ed4aeed8975","gold/E04-pair-matched.png":"4be6b0d1e8ae371b5f0186a254c0cfd477781058d70bf06aa70c86d09335b9eb","gold/E04-reference.png":"83765311be3176b4b781ee10fb7d80b4f461245d42b46663979490ec55bece0f","gold/E10-body.png":"b89fa7fb769a2005b4f7da4b469ec531d23ebc7536e69eebe9e4d0698eea0d00","gold/E10-pair-body.png":"592e27fed47abcd22afc5cb7206c23f369d785076b874ed6bca19183e7e46564","gold/E10-reference.png":"69d6cb23b1ed524a522d0a1f813b91e760815cf34aec1bafaa3b365c15648387"}
assert len(old)==12
images={}
for f,h in old.items():
 data=z.read(f); assert H(data)==h
 a=Image.open(io.BytesIO(data)).convert('RGB');images[f]=a
 assert a.size==((2048,571)if '-pair-'in f else(1024,571)),(f,a.size)
out=[]
for g in r['rows']:
 assert not g['network']and not g['errors']and g['rendered']
 k=g['id'];d=g['drawings'][0];tag=d['tag'];v='gold/'+d['file'];ref='gold/'+k+'-reference.png';pair=images['gold/'+k+'-pair-'+tag+'.png']
 assert old[ref]==g['originalSha256'] and old[v]==d['sha256']
 assert images[ref].tobytes()==pair.crop((0,0,1024,571)).tobytes()and images[v].tobytes()==pair.crop((1024,0,2048,571)).tobytes()
 ck=g['clock']
 if k!='E10':
  assert ck['nativeSteps']==85 and ck['measured']==ck['reference']==1.42 and len(ck['trace'])==86
  assert all(abs(q-i/60)<.00501 for i,q in enumerate(ck['trace']))
 else:assert ck['reference']is None and ck['nativeTime']==0
 ns={name:rec['box'] for name,rec in d['geometry'].items() if rec}
 if k=='E04':
  t=85/60;b=g['actualReadings'];v1=4*(1-math.exp(-t/4));i=(6-1.5*v1)/2
  assert abs(b['t']-t)<1e-10 and abs(b['v1']-v1)<1e-10 and abs(b['current']-i)<1e-10
  phys=dict(t=t,v=v1,I=i,F=1.5*i,K=4.5*v1*v1/2,W=6*3*4*(1-math.exp(-t/4)))
 elif k=='B3':
  panel=g['panelReadouts'][-1]; assert '35.0'in panel and '1.50'in panel and '1.00'in panel and '8.6%'in panel and g['inputActions'][0]['actual']==False
  i=math.radians(35);a=math.asin(1.5*math.sin(i));ci=math.cos(i);ct=math.cos(a);R=((1.5*ci-ct)/(1.5*ci+ct))**2/2 + ((ci-1.5*ct)/(ci+1.5*ct))**2/2
  phys=dict(i=35,r=math.degrees(a),R=R,critical=math.degrees(math.asin(2/3)))
 elif k=='B2':
  assert [t['actual'] for t in g['inputActions']]==[1.5,10.5];panel=g['panelReadouts'][-1]
  lo,hi=0,12
  for _ in range(70):
   v=(lo+hi)/2
   if (12-v)/11>v/10.5+.25*v**.65:lo=v
   else:hi=v
  lamp=.25*v**.65;I=lamp+v/10.5
  phys=dict(V=v,lampA=lamp,lowerA=v/10.5,supplyA=I,U=12-I*1.5,P=v*lamp)
  assert all(format(x,'.3f')in panel for x in [v,lamp,12-I*1.5,v*lamp]),phys
 else:phys='reference clock unspecified, no state equality'
 out.append(dict(id=k,inputs=g['inputActions'],boxes=ns,physical=phys))
print(json.dumps(dict(olderImages=old,originalsCompared=len(old),zip=digest,report=H(z.read('gold/result.json')),study=out)))
