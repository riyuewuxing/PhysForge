# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import numpy as np
from scipy import ndimage as ndi
from itertools import product
p=next(n for n in names if n.endswith('/report.json'));v=json.loads(z.read(p));base=p[:-11]
refs=np.array([[-1.4,.9],[.2,-1.1],[1.5,.7]])
def candidates(im,bounds,rgb):
 l,t,r,b=bounds
 cx=(l+r)*.5;cy=(t+b)*.5;left=max(0,int(cx-150));top=max(0,int(cy-150))
 arr=np.asarray(im.crop((left,top,int(cx+150),int(cy+150))),dtype=int)[:,:,:3];mask=np.max(np.abs(arr-rgb),axis=2)<9
 h,n=ndi.label(mask);out=[]
 for count,(rows,cols) in enumerate(ndi.find_objects(h),1):
  x=cols.start;y=rows.start;w=cols.stop-x;t=rows.stop-y
  if min(w,t)<4 or max(w,t)>65 or max(w,t)>min(w,t)+2:continue
  area=np.count_nonzero(h[rows,cols]==count)
  if area>=.57*w*t and area>=13:out.append([left+x+w*.5,top+y+t*.5])
 return out
def solve(a):
 pts=np.asarray(a);delta=pts-pts.mean(axis=0);space=refs-refs.mean(axis=0)
 ppm=(space*delta).sum()/(space**2).sum()
 origin=pts.mean(axis=0)-refs.mean(axis=0)*ppm
 if ppm<10:return [9999,0,origin]
 err=np.max(np.abs(pts-(refs*ppm+origin)))
 return [err,ppm,origin]
out=[]
for r in v['rows']:
 for j,(a,img) in enumerate(zip(r['samples'],r['images'])):
  im=Image.open(io.BytesIO(z.read(base+img['name']))).convert('RGB')
  centers=[candidates(im,a['ink'][k]['bounds'],[15,23,42] if r['theme']=='projector' else [226,232,240]) for k in ['A(','B(','C(']]
  sol=min((solve(z)for z in product(*centers)),default=(999,0,[]),key=lambda s:s[0])
  e,s,o=sol
  if e>1.6:out.append(dict(file=img['name'],err=e,C=centers));continue
  pts={'A':refs[0],'B':refs[1],'C':refs[2]};ph=a['actual']
  if ph.get('constructionDefined'):pts['D']=np.array([ph['constructionEndX'],-ph['constructionEndY']])
  dst={}
  for key in pts:
   l,t,rx,b=a['ink']['D ' if key=='D' else key+'(']['bounds']
   ll=np.array([(l+rx)/2,(t+b)/2])
   ds={k:round(float(np.linalg.norm(ll-(o+s*u))),3)for k,u in pts.items()}
   dst[key]=[ds[key],min(ds,key=ds.get),ds[min(ds,key=ds.get)]]
  out.append(dict(file=img['name'],err=e,ppm=round(float(s),4),origin=o.tolist(),dist=dst))
print(json.dumps(out))
