# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n))
assert v['queue']=='2271ccefbc76b93394ce31d330f985bb109523a23f25d98d92767f2f295c1a61'and v['base']=='pages'
o={'header':{t:v[t] for t in ('source','product','group','queue')},'report':H(z.read(n)),'manifest':H(z.read('evidence/bound-files.txt')),'rows':[]}
import math
def lum(r):
 a=[v/255 for v in r[:3]]
 l=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in a]
 return .2126*l[0]+.7152*l[1]+.0722*l[2]
def contrast(a,b):
 x,y=sorted([lum(a),lum(b)])
 return (y+.05)/(x+.05)
def color(s):
 if re.fullmatch(r'#[0-9a-fA-F]{6}',s):return list(bytes.fromhex(s[1:]))+[1.]
 if s.startswith('rgba('):return [float(t)for t in s[5:-1].split(',')]
 return None
for row in v['rows']:
 r={t:row.get(t) for t in ('model','preset','status','error','image','transport')}
 o['rows'].append(r)
 if 'image' not in row:continue
 i=row['image'];b=z.read(base+i['f']);assert H(b)==i['sha256']and len(b)==i['bytes']
 im=Image.open(io.BytesIO(b)).convert('RGBA');assert im.size==(960,560);a=im.getchannel('A').getextrema();counts=im.getcolors(1000000)
 w=sum(n for n,c in counts if c[:3]==(255,255,255));issues=[];allc=[];pens=[];outs=[]
 for x in row['draw']['text']:
  if not x['text'].strip():continue
  c=color(x['style']);bg=x['bg']
  if bg is None:outs.append(x['text']);continue
  if c is None or bg[3]<240:continue
  aa=x['alpha']*c[3];fg=[aa*v+(1-aa)*z for v,z in zip(c[:3],bg[:3])]
  if aa<.75:continue
  cr=contrast(fg,bg);allc.append(cr);pens.append(x['text'])
  if cr<4.5:issues.append([x['text'][:38],x['style'],bg,round(cr,2)])
 r.update(alpha=a,nonwhite=960*560-w,colors=len(counts),draws=row['draw']['draws'],clears=row['draw'].get('clears',0),named=len(allc),textIdentity=H(json.dumps(pens).encode()),minimum=round(min(allc),3)if allc else None,below3=sum(t<3 for t in allc),below45=sum(t<4.5 for t in allc),samples=issues[:2],outside=outs[:4])
print(json.dumps(o))
