# Public evidence reader. Use only a downloaded GitHub ZIP and the digest in the accompanying per-ID receipt.
import sys,json,zipfile,hashlib,io,re,collections
from PIL import Image
H=lambda b:hashlib.sha256(b).hexdigest()
a=open(sys.argv[1],'rb').read()
assert 'sha256:'+H(a)==sys.argv[2]
digest="sha256:"+H(a)
z=zipfile.ZipFile(io.BytesIO(a));names=z.namelist()
other=open(sys.argv[3],"rb").read()
assert "sha256:"+H(other)==sys.argv[4]
zo=zipfile.ZipFile(io.BytesIO(other))
from PIL import ImageChops,ImageDraw
import math
h=z.read('report.json');x=json.loads(h);g=json.loads(zo.read('report.json'))
assert len(x['rows'])==14 and g['width']==x['width'] and x['base']=='c93ff19afb9eaae5e1d2055c6fcc097aa44f5a814c5a02295b4277a9c446b26d'
controls=[]
def px(b,t):
 v=b.read(t['name']);assert H(v)==t['sha256'] and len(v)==t['bytes']
 return Image.open(io.BytesIO(v)).convert('RGB')
for r in x['rows']:
 assert not r['errors'] and r['status']=='MEASURED' and r['cold'] and r['panel'] and any(t['hit'] for t in r['panel'])
 light=r['theme']=='projector'
 if light:
  assert all( t['paper']=='rgb(241, 245, 249)' and t['ink']=='rgb(15, 23, 42)' and t['ratio']>=4.5 and t['opacity']=='1'for t in r['panel'])
 old=next((a for a in g['rows']if a['key']==r['key'] and a['host']=='web'and a['theme']==r['theme']),None)
 if old:assert r['studio']==old['studio'] and r['drag']==old['drag']
 for j,t in enumerate(r['images']):
  im=px(z,t);ids=[p['id']for p in r['panel']];papers=[]
  for p in r['panel']:
   a,b,w,h=p['rect'];l=im.crop((int(a+3),int(b+2),int(a+w-3),int(b+h-2)));ps=collections.Counter(l.get_flattened_data());papers.append([ps[(241,245,249)],ps[(15,23,42)],ps.most_common(1)[0][0]])
  v=dict(key=r['key'],palette=r['theme'],ids=ids,paperInkTop=papers,role=t['role'],sha256=t['sha256'],before=None,diff=None,otherInk=None)
  if old:
   before=px(zo,old['images'][j]);v['before']=old['images'][j]['sha256'];diff=ImageChops.difference(im,before);v['diff']=diff.getbbox();erase=ImageDraw.Draw(diff)
   for p in r['panel']:
    a,b,w,h=p['rect'];erase.rectangle((math.floor(a),math.floor(b),math.ceil(a+w),math.ceil(b+h)),fill=(0,0,0))
   v['otherInk']=diff.getbbox()
  controls.append(v)
print(json.dumps(dict(report=H(z.read('report.json')),width=x['width'],base=x['base'],product=x['product'],runner=x['runner'],matches=controls,states=x['rows'])))
