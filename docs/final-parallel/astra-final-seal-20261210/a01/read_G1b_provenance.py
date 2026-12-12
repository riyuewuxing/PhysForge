# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
P='7456c4ec552156ac704e38d996dffb6d082347da';S='775cbf01f5fce4f267a78c21f1c21e9aa4c1c132'
def read(n):return json.loads(z.read(n))
out={'zip':digest}
ident=read("identity.json");assert ident["product"]==P and ident["source"]=='4cee09ec8c5dc80cc07b14da6cfa08c5434611d4' and ident["delta"]["h"]=="cd2678f776bbc7db0f092ba485a1aea43a62e73b"
out['identity']=ident
if ident['group']!='bind':
 assert len(ident['rows'])=={'dynamics':10,'lab':8,'field':9}[ident['group']]
 for r in ident['rows']:
  html=z.read(r['file']);assert len(html)==r['bytes']<2500000 and H(html)==r['sha256']
  assert r['identical']==(r['sha256']==r['reference']['sha256'] and r['bytes']==r['reference']['bytes'])
elif any(t.endswith('.html')for t in names):
 out['html']={k:[len(z.read(k)),H(z.read(k))]for k in names if k.endswith('.html')}
 if 'p03-closure-build/root.json'in names:
  path='p03-closure-build/'
  for s in ('root','pages'):
   g=read(path+s+'.json');assert g['product']==P and g['source']==S and g['count']==648 and g['gzip']<350000 and H(z.read(path+s+'.SHA256SUMS'))==g['manifestSha256'];out[s]=g
  t=read(path+'separate-original-and-current-B4-gates.json');assert t['immutableHistoricalCanonical']['exit']==1 and len(out['html'])==15
  b=read(path+'all-six-b4-size-native.json');assert len(b['rows'])==6
  for r in b['rows']:assert out['html'][r['file'].removeprefix('artifacts/')]==[r['bytes'],r['sha256']] and r['bytes']<2500000
else:raise ValueError('not an engineering or extra discovery receipt')
print(json.dumps(out))

