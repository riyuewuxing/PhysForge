# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
import numpy as np,scipy.ndimage as nd
out=[]
for f in sorted(k for k in names if k.startswith('stationary-ink-') and k.endswith('/report.json')):
 q=json.loads(z.read(f));d=f.rsplit('/',1)[0]+'/';t=q['rows'][0]; xx,yy,w,h=t['reads'][0]['observation']['box']
 l,y,r,b=next(x['bbox']for x in t['ink']['marks']if x['s']=='v')
 for i in t['images']:
  m=z.read(d+i['file']);assert H(m)==i['sha256']
  a=np.array(Image.open(io.BytesIO(m)).convert('RGB'),dtype='int16')
  mask=np.max(np.abs(a-np.array([74,222,128])),axis=2)<6
  nds,N=nd.label(mask); near=[]
  for j,(v,u) in enumerate(nd.find_objects(nds)):
   cw,ch=u.stop-u.start,v.stop-v.start
   if min(cw,ch)<9 or max(cw,ch)>60 or abs(cw-ch)>2:continue
   count=int(np.sum(nds[v,u]==j+1))
   if count/(cw*ch)<.55:continue
   cx=(u.start+u.stop)/2-xx;cy=(v.start+v.stop)/2-yy
   if 0<cx<w and 0<cy<h:
    radius=(max(cw,ch)+1)/2+2
    delta=math.hypot(max(l-cx,cx-r,0),max(y-cy,cy-b,0))-radius
    near.append([cx,cy,cw,ch,radius,round(delta,3)])
  out.append([q['host'],q['viewport'][0],i['file'],near])
print(json.dumps(out))
