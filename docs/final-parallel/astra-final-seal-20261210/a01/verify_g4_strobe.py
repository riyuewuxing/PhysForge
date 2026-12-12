# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
# python verify_g4_strobe.py archive.zip sha256:... action [G3-bases.zip sha256:...]
choice=sys.argv[3]
if choice in ('graph','delta'):
 originalRaw=open(sys.argv[4],'rb').read()
 assert 'sha256:'+H(originalRaw)==sys.argv[5]
 original=zo=zipfile.ZipFile(io.BytesIO(originalRaw))
if choice=='screen':
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n))
 assert v['queue']=='e8a572b9f0e654e1e03fe3827f6ec827afeb77d6a1ee054dd0ada79557ba2aa1'and v['base']=='pages'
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
 sys.exit(0)
if choice=='boxes':
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n))
 from PIL import ImageChops
 allrows=[]
 for r in v['rows']:
  i=r['image'];b=z.read(base+i['f']);im=Image.open(io.BytesIO(b)).convert('RGB');assert H(b)==i['sha256']
  raw=im.load();w,h=im.size
  bg=Image.new('RGB',im.size,'white')
  hi=ImageChops.difference(im,bg).convert('L').point(lambda x:255 if x>=75 else 0)
  bb=hi.getbbox()
  edge=[sum(hi.crop(q).histogram()[1:]) for q in ((0,0,1,h),(0,0,w,1),(w-1,0,w,h),(0,h-1,w,h))]
  item={'p':r['preset'],'m':r['model'],'bb':bb,'edge':edge,'clipped':[],'unread':[]}
  for t in r['draw']['text']:
   m=t['matrix'];x,y=t['x'],t['y'];x0,y0,x1,y1=t['box']
   if not t['text'].strip() or t['alpha']<.05:continue
   pts=[(m[0]*(x+u)+m[2]*(y+v)+m[4],m[1]*(x+u)+m[3]*(y+v)+m[5])for u in[x0,x1]for v in[y0,y1]]
   x0,y0,x1,y1=[(max if a>1 else min)(p[a%2]for p in pts)for a in range(4)]
   if min(x0,y0,w-x1,h-y1)<-.001:item['clipped'].append([t['text'][:20],[round(a,1)for a in(x0,y0,x1,y1)],t['maxWidth']])
   if t['bg']and t['bg'][:3]==[255,255,255] and re.fullmatch(r'#[a-fA-F0-9]{6}',t['style']):
    c=bytes.fromhex(t['style'][1:]);l=sum(v*x for v,x in zip((.2126,.7152,.0722),[(((f/255+.055)/1.055)**2.4 if f>10 else f/255/12.92)for f in c]))
    if t['alpha']>=.75 and 1.05/(l+.05)<3:item['unread'].append([t['text'][:20],t['style']])
  allrows.append(item)
 print(json.dumps(allrows))
 sys.exit(0)
if choice=='build':
 p='p03-closure-build/'
 out={'bases':{},'proposal':H(z.read('premerge/exact-trial.diff')),'isolation':H(z.read('premerge/fixture-only-registry.diff')),'tests':H(z.read(p+'export.json')),'native':{}}
 for key in ('root','pages'):
  r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:367fa72e6321f35c73c20b0077ddc4b445650780:a67c338c802d2c4f651687232e04ee916c0b0e03' and r['source']=='b72e974ec33d1f7a507e45fe6dfc042ce0216c7e' and r['gzip']<350000 and r['count']==648
  m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
 rt=json.loads(z.read(p+'export.json'));assert rt['success']and len(rt['testResults'])==4 and rt['numPassedTests']==12 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
 print(json.dumps(out))
 sys.exit(0)
if choice=='graph':
 def hm(q,b):
  return {n[len(b):]:H(q.read(n)) for n in q.namelist() if n.startswith(b) and not n.endswith('/')}
 output={}
 for root in ['root-dist/','pages-dist/']:
  a,b=hm(original,root),hm(z,root);assert len(a)==len(b)==648
  changesA=[k for k in a if b.get(k)!=a[k]];changesB=[k for k in b if a.get(k)!=b[k]]
  def mask(t):return re.sub(rb'-[\w\-]{8}[.](js|css)\b',rb'-HASHTAG.\1',t)
  normA={k:H(mask(original.read(root+k)))for k in changesA};normB={k:H(mask(z.read(root+k)))for k in changesB}
  pairs={}
  for k in changesA:
   candidates=[v for v in changesB if mask(k.encode())==mask(v.encode())]
   if len(candidates)>1:
    candidates=[v for v in candidates if normB[v]==normA[k]]
   if len(candidates)==1:pairs[k]=candidates[0]
  oldmissing=set(changesA)-set(pairs.keys());newmissing=set(changesB)-set(pairs.values())
  for k in sorted(oldmissing):
   candidates=[v for v in newmissing if mask(k.encode())==mask(v.encode())]
   if len(candidates)==1:pairs[k]=candidates[0]
  assert len(pairs)==len(set(pairs.values()))
  namesmap={k.split('/')[-1].encode():v.split('/')[-1].encode() for k,v in pairs.items() if k!=v}
  relex=re.compile(b'|'.join(re.escape(k) for k in sorted(namesmap,key=len,reverse=True)))
  changed=[];verified=[]
  for old,new in pairs.items():
   s=original.read(root+old);t=z.read(root+new)
   norm=relex.sub(lambda x:namesmap[x.group(0)],s)
   if norm==t:
    verified.append([old,new,a[old],b[new],len(relex.findall(s))]);continue
   cc=next((i for i,(f,g) in enumerate(zip(norm,t)) if f!=g),len(norm))
   changed.append(dict(prior=old,current=new,old=a[old],new=b[new],sizes=[len(s),len(t)],delta=[u[max(cc-30,0):cc+100].decode(errors='ignore')for u in [norm,t]]))
  output[root]=dict(manifest=H(''.join(b[k]+'  ./'+k+'\n' for k in sorted(b)).encode()),priorManifest=H(''.join(a[k]+'  ./'+k+'\n' for k in sorted(a)).encode()),entryShared=sum(a[k]==b.get(k) for k in a),normalized=verified,unresolvedA=sorted(set(changesA)-set(pairs.keys())),unresolvedB=sorted(set(changesB)-set(pairs.values())),stillDifferent=changed)
 print(json.dumps(output))
 sys.exit(0)
if choice=='delta':
 def W(g,base):
  js=g.read(base+'sw.js');M=re.findall(rb'\{url:"([^"]+)",revision:(?:"([a-f0-9]+)"|null)\}',js)
  assert len(M)>600
  bad=[]
  for k,v in M:
   if not v:continue
   if hashlib.md5(g.read(base+k.decode())).hexdigest()!=v.decode():bad.append(k.decode())
  return {'urls':len(M),'distinct':len(set(k for k,v in M)),'revisionChecks':len([1 for k,v in M if v]),'bad':bad}
 out={}
 for base in ['root-dist/','pages-dist/']:
  def drawer(g):return next(x for x in g.namelist() if x.startswith(base+'assets/ExportStudioDrawer-')and x.endswith('.js'))
  pre=zo.read(drawer(zo));post=z.read(drawer(z))
  norm=lambda t: re.sub(rb'-[\w\-]{8}[.](js|css)\b',rb'-HASHTAG.\1',t)
  a,b=norm(pre),norm(post);i=next(j for j in range(len(a))if a[j]!=b[j]);delta=len(b)-len(a)
  out[base]={'original':a[i-60:i+80].decode(errors='replace'),'candidate':b[i-60:i+80].decode(errors='replace'),'diff':b[i:i+delta].decode(),'isInsertion':a==b[:i]+b[i+delta:],'sw':W(z,base),'swBefore':W(zo,base)}
 print(json.dumps(out))
 sys.exit(0)
raise SystemExit('Unknown action')
