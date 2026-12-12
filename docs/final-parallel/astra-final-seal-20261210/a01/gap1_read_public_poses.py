# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
x=json.loads(z.read('report.json'));w,h=x['width'],x['height'];c=x['rows'];assert len(c)==12 and len(set((u['theme'],u['key'],u['host']) for u in c))==12
y=[];fs={};rn=[]
for u in c:
 assert u['status']=='PASS' and not u['errors'] and len(u['images'])==6 and len(u['measured'])==4
 if u['host']=='file':
  assert fs.setdefault(u['key'],u['file'])==u['file']
 for a in u['images']:
  b=z.read(a['name']); assert len(b)==a['bytes'] and H(b)==a['sha256'] and Image.open(io.BytesIO(b)).size==(w,h);rn.append(a['name'])
 for m in u['measured']:
  b=m['pose'];assert b['hit'] and m['gap']>=2 and not m['covered'] and m['changed']>150 and m['bounds'][2]-m['bounds'][0]>50
  assert b['n']=={'kinetic-md-300-maxwell':300,'md-400-pollen':400,'md-fast-sample':200}[u['key']]
  y.append((m['gap'],m['changed'],m['mode'],u['host'],u['key'],u['theme'],m['speed'],b['hash']))
assert len(set(rn))==len(rn)==72 and len(names)==74
assert H(z.read('bound-files.txt'))==x['base']
print(json.dumps({**{k:t for k,t in x.items() if k!='rows'},'zip':digest,'reportSHA256':H(z.read('report.json')),'poses':len(y),'hoverRange':[min(m[0] for m in y),max(m[0] for m in y)],'smallestDiff':min(m[1] for m in y),'gapTightest':min(y)[:7],'nShots':len(rn),'offline':fs,'spans':[[mode,host,min(m[0] for m in y if m[2]==mode and m[3]==host)] for mode in ('studio','large') for host in ('web','file')],'states':sorted(set(m[-1] for m in y))}))
