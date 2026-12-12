# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
# python verify_g56_original.py archive.zip sha256:... action [G4-bases.zip sha256:...]
choice=sys.argv[3]
if choice in ('graph','aliases'):
 originalRaw=open(sys.argv[4],'rb').read()
 assert 'sha256:'+H(originalRaw)==sys.argv[5]
 original=zo=zipfile.ZipFile(io.BytesIO(originalRaw))
if choice=='screen5':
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
elif choice=='screen6':
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n))
 assert v['queue']=='0e7a508d49e6fdb15988d99b723756a3a8d7629806ea40e916fa13ee6e88624b'and v['base']=='pages'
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
elif choice=='boxes':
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
elif choice=='build5':
 p='p03-closure-build/'
 out={'bases':{},'proposal':H(z.read('premerge/exact-trial.diff')),'isolation':H(z.read('premerge/fixture-only-registry.diff')),'tests':H(z.read(p+'export.json')),'native':{}}
 for key in ('root','pages'):
  r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:70ce795bb643ddc04f05aa535c16fb8be9201da1:80c2519b6cd73bc76f5f7d1d80290be6b5c87efd' and r['source']=='01418feb635fd2f1853db77177c41ee17a94459a' and r['gzip']<350000 and r['count']==648
  m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
 rt=json.loads(z.read(p+'export.json'));assert rt['success']and len(rt['testResults'])==5 and rt['numPassedTests']==19 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
 print(json.dumps(out))
elif choice=='build6':
 p='p03-closure-build/'
 out={'bases':{},'proposal':H(z.read('premerge/exact-trial.diff')),'isolation':H(z.read('premerge/fixture-only-registry.diff')),'tests':H(z.read(p+'export.json')),'native':{}}
 for key in ('root','pages'):
  r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:70ce795bb643ddc04f05aa535c16fb8be9201da1:576e77c29eed1bb895b0594f8b13ba8d9261dbc7' and r['source']=='413e7aef9b87ae95ad646b93912c6ca3e967661d' and r['gzip']<350000 and r['count']==648
  m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
 rt=json.loads(z.read(p+'export.json'));assert rt['success']and len(rt['testResults'])==5 and rt['numPassedTests']==19 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
 print(json.dumps(out))
elif choice=='graph':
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
elif choice=='aliases':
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
 
  assert not oldmissing or set(pairs)==set(changesA)
  def before(k):return relex.sub(lambda x:namesmap[x.group(0)],original.read(root+k))
  entry=re.search(rb'src="[^" ]*?/(assets/index-[\w\-]{8}\.js)"',original.read(root+'index.html'))[1].decode()
  xx=before(entry);yy=z.read(root+pairs[entry])
  def exports(v):
   head,tail=v.rsplit(b'export{',1)
   decl=tail.split(b'}',1)[0].decode().split(',')
   out={k.split(' as ')[0]:k.split(' as ')[-1] for k in decl}
   assert len(out)==len(decl) and len(set(out.values()))==len(decl)
   return head,tail.split(b'}',1)[1],out
  q1,q2,r=exports(xx);q3,q4,s=exports(yy)
  assert q1==q3 and q2==q4
  assert len(s)==len(r)+1 and set(r)<set(s)
  alias={r[k]:s[k] for k in r if r[k]!=s[k]};newname=next(iter(set(s)-set(r)))
  newcode=q3.find(('function '+newname+'(').encode())
  out={'entry':entry,'new':pairs[entry],'head':H(q3),'added':[newname,s[newname]],'alias':alias,'code':q3[newcode:newcode+190].decode(errors='ignore'),'verified':[],'other':[]}
  def resolve(m):
   names=m.group(1).decode().split(',')
   def sub(k):
    a=k.split(' as ')[0]
    if a not in alias:return k
    if ' as ' in k:return alias[a]+' as '+k.split(' as ')[-1]
    return alias[a]+' as '+a
   return m.group(0).replace(m.group(1),','.join(sub(k) for k in names).encode())
  for old,new in pairs.items():
   if old==entry:continue
   s0=before(old);s1=z.read(root+new)
   if s0==s1:continue
   norm=re.sub(rb'import\{([^{}]+)\}from"\.\/'+re.escape(pairs[entry].split('/')[-1].encode())+b'"',resolve,s0)
   if norm==s1:out['verified'].append([new,H(norm)]);continue
   if 'CommandPalette-' in new:
    swap={a+b:c+b for b in (b'',b'e',b't') for (a,c) in ((b'q',b'J'),(b'J',b'q'))}
    ex=re.compile(rb'(?<![\w$.\"\'])\b(?:qe|Je|qt|Jt|q(?!\s*=CBLv)|J)\b(?![\w$\"\'`])')
    repl=ex.sub(lambda m:swap[m[0]],norm)
    out['palette']={'match':repl==s1,'times':len(ex.findall(norm)),'tokens':[norm[m.start()-6:m.end()+8].decode(errors='ignore') for m in ex.finditer(norm)][:24]}
    if repl==s1 and len(ex.findall(norm))==22:continue
   out['other'].append(new)
  output[root]=out
 print(json.dumps(output))
else:raise SystemExit("screen5, screen6, boxes, build5, build6, graph or aliases")
