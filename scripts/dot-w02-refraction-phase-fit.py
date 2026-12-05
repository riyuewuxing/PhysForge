import json,sys
import numpy as np
from scipy.optimize import least_squares
rows=json.load(open(sys.argv[1]))
def fit(rows,k,shape):
 t=np.array([r['t'] for r in rows]);p=2*np.pi*t/.55
 a=np.array([r['rois'][k] for r in rows])
 m=np.array([np.cos(p),np.sin(p),np.ones_like(p),t-t.mean()]).T
 b=np.linalg.lstsq(m,a,rcond=None)[0]
 out=(b[0]+1j*b[1]).reshape(shape)
 return out
def spatial(field,directions):
 y,x=np.indices(field.shape)
 x=x.ravel()-x.mean();y=y.ravel()-y.mean();f=field.ravel()
 def get(v):
  D=np.exp(1j*(x[:,None]*v[::2]+y[:,None]*v[1::2]))
  a=np.linalg.lstsq(D,f,rcond=None)[0]
  return a,(D@a-f)
 def err(v):
  q=get(v)[1]
  return np.r_[q.real,q.imag]
 res=least_squares(err,[v for pair in directions for v in pair],bounds=([v for kx,ky in directions for v in (kx-.30,ky-.45)],[v for kx,ky in directions for v in (kx+.30,ky+.45)]),ftol=1e-10)
 a,e=get(res.x);out=[]
 for (kx,ky),amp in zip(res.x.reshape(-1,2),abs(a)):
  out.append(dict(kx=kx,ky=ky,amp=amp,deg=np.degrees(np.arctan2(ky,kx)),lambda_m=.05*2*np.pi/np.hypot(kx,ky)))
 return out,float(np.linalg.norm(e)/np.linalg.norm(f))
for lo,hi in [(0,len(rows)),(0,len(rows)//2),(len(rows)//2,len(rows))]:
 qs=rows[lo:hi]; print('t',qs[0]['t'],qs[-1]['t'])
 for k,shape,d in [(0,(20,16),[(.58,0),(-.4,-.35)]),(1,(20,26),[(1.0,-.15)])]:
  fx=fit(qs,k,shape)
  for rr in [fx,fx[2:-2,1:-1],fx[4:-4,2:-2]]:
   print('tgt',k,rr.shape,spatial(rr,d))
