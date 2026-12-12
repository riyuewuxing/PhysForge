# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

p=open(sys.argv[3],'rb').read();assert 'sha256:'+H(p)==sys.argv[4];zo=zipfile.ZipFile(io.BytesIO(p))
from PIL import ImageChops
def openings(q):
 n=next(t for t in q.namelist()if t.endswith('/report.json'));return json.loads(q.read(n)),n[:-11]
u,x=openings(z);v,y=openings(zo);assert u['base']['manifestSha256']==v['base']['manifestSha256']=='4f5364c32be6813f350e9b24d4c85ad83a44d53a9a82465393097e5554845971'
o={}
for row,r in zip(u['rows'],v['rows']):
 assert row['key']==r['key']
 a,b=row['steps'][0],r['steps'][0]
 assert a['tag']==b['tag']=='normal'
 L,T,W,B=a['box'];rect=(round(L),round(T),round(L+W),round(T+B))
 def read(q,t,f):
  d=q.read(t+f['file']);assert H(d)==f['sha256'];return Image.open(io.BytesIO(d)).convert('RGB').crop(rect)
 m,n=read(z,x,a),read(zo,y,b);di=ImageChops.difference(m,n)
 cases={k:next((t['bbox']for t in a['marks']if t['s']==k),None)for k in a['offscreen']}
 history={t['s']:[t['bbox'],t['bitmap'],t['epoch']] for t in b['prior']}
 o[row['key']]={'a':a['box'],'b':b['box'],'true':b['bitmap'],'epoch':b['epoch'],'proof':b['offscreen'],'prior':len(b['prior']),'candidates':len(cases),'matched':[k for k in cases if k in history and history[k][0]==cases[k]],'matches':{k:[cases[k],history.get(k)] for k in cases},'diff':di.getbbox(),'same':m.tobytes()==n.tobytes(),'state':a['state']==b['state'],'pixels':[H(m.tobytes()),H(n.tobytes())]}
print(json.dumps(o))
