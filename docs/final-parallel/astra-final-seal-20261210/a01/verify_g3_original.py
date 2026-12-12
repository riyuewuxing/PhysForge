# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
# python verify_g3_original.py archive.zip sha256:... action [G2-bases.zip sha256:...]
choice=sys.argv[3]
if choice in ('graph','delta'):
 originalRaw=open(sys.argv[4],'rb').read()
 assert 'sha256:'+H(originalRaw)==sys.argv[5]
 original=zo=zipfile.ZipFile(io.BytesIO(originalRaw))
if choice=='G2RED':
 import numpy as np
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n));assert v['product']=='f4797bb1451716cf037844370381b6e796971999' and v['host']=='web'
 assert H(z.read('evidence/bound-files.txt'))=='2c44c8da49df76292b013d4b98a594b659aeb00392f0b0e3fac50c66f5e782c6'
 assert not v['errors']
 assert len(v['live'])==len(v['rows'])
 trial=v['source']=='5688d4e65a858fae58144808e7f67ae7bf685077'
 assert v['source'] in ('4778498b161c69fc1f457fbbd56ca2ec34bbac7f','5688d4e65a858fae58144808e7f67ae7bf685077') and len(v['rows'])==(3 if trial else 9)
 stock={f['filename']:f['sha256']for f in v['images']}
 for filename,h in stock.items():assert H(z.read(base+filename))==h
 records=[]
 for row,sr in zip(v['rows'],v['live']):
  k=row['preset'];m=sr['settled'];l=m['live']
  assert sr['preset']==k and l['glyphs']>0
  images={f:h for f,h in stock.items()if f.startswith(k+'-')};assert images
  r=dict(key=k,case=row['status'],why=row.get('error','')[:124],tiles=m['first']['tiles'],alreadyLive=m['first']['live'],target=m['formulaId'],finalSeenByMs=l['now']-m['first']['now'],risk=l['risk'],ink=l['ink'],title=l['title'],glyphs=l['glyphs'],images=images);records.append(r)
  if trial:
   r.update(original=m['original'],line0=m['initialInk'],line1=m['finalInk'],before=m['source']['risk'],revealed=m['visible']['risk'])
   a,b=[np.asarray(Image.open(io.BytesIO(z.read(base+k+'-'+fmt+'.png'))).convert('RGB')).astype(np.int16)for fmt in ('base','no-overflow-for-diagnosis')]
   diff=abs(a-b).max(axis=2);i,j=np.where(diff>0);bb=m['original'];t,bottom=int(bb['y']-6),int(bb['y']+bb['height']+18);w=diff[max(0,t):bottom,int(bb['x']):int(bb['x']+bb['width'])]
   r.update(toolbarChangePixels=int((w>0).sum()),peak=int(w.max()),gt10=int((w>10).sum()),allPixels=len(i),bbox=list(map(int,[j.min(),i.min(),j.max()+1,i.max()+1]))if len(i)else None)
 print(json.dumps(dict(W=v['W'],theme=v['theme'],report=H(z.read(n)),source=v['source'],status=v['status'],trial=trial,rows=records)))
 sys.exit(0)
if choice=='spacing':
 import numpy as np
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n));assert v['product']=='f4797bb1451716cf037844370381b6e796971999' and v['host']=='web'
 assert H(z.read('evidence/bound-files.txt'))=='2c44c8da49df76292b013d4b98a594b659aeb00392f0b0e3fac50c66f5e782c6'
 assert not v['errors']
 assert len(v['live'])==len(v['rows'])
 trial=v['source']=='5688d4e65a858fae58144808e7f67ae7bf685077'
 assert v['source'] in ('4778498b161c69fc1f457fbbd56ca2ec34bbac7f','5688d4e65a858fae58144808e7f67ae7bf685077') and len(v['rows'])==(3 if trial else 9)
 stock={f['filename']:f['sha256']for f in v['images']}
 for filename,h in stock.items():assert H(z.read(base+filename))==h
 records=[]
 for row,sr in zip(v['rows'],v['live']):
  k=row['preset'];m=sr['settled'];l=m['live']
  assert sr['preset']==k and l['glyphs']>0
  images={f:h for f,h in stock.items()if f.startswith(k+'-')};assert images
  r=dict(key=k,case=row['status'],why=row.get('error','')[:124],tiles=m['first']['tiles'],alreadyLive=m['first']['live'],target=m['formulaId'],finalSeenByMs=l['now']-m['first']['now'],risk=l['risk'],ink=l['ink'],title=l['title'],glyphs=l['glyphs'],images=images);records.append(r)
  if trial:
   r.update(original=m['original'],line0=m['initialInk'],line1=m['finalInk'],before=m['source']['risk'],revealed=m['visible']['risk'])
   a,b=[np.asarray(Image.open(io.BytesIO(z.read(base+k+'-'+fmt+'.png'))).convert('RGB')).astype(np.int16)for fmt in ('base','no-overflow-for-diagnosis')]
   diff=abs(a-b).max(axis=2);i,j=np.where(diff>0);bb=m['original'];t,bottom=int(bb['y']-6),int(bb['y']+bb['height']+18);w=diff[max(0,t):bottom,int(bb['x']):int(bb['x']+bb['width'])]
   r.update(toolbarChangePixels=int((w>0).sum()),peak=int(w.max()),gt10=int((w>10).sum()),allPixels=len(i),bbox=list(map(int,[j.min(),i.min(),j.max()+1,i.max()+1]))if len(i)else None)
 print(json.dumps(dict(W=v['W'],theme=v['theme'],report=H(z.read(n)),source=v['source'],status=v['status'],trial=trial,rows=records)))
 sys.exit(0)
if choice=='wrongScope':
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n));assert v['source']=='547ffb222f61fbfe5eff08c72c8917e04826fec5'
 for f in v['images']: assert H(z.read(base+f['filename']))==f['sha256']
 print(json.dumps(dict(h=H(z.read(n)),w=v['W'],images=v['images'],row=v['rows'][0],live=v['live'][0]['settled'])))
 sys.exit(0)
if choice=='wrapper':
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n));assert v['source']=='124b026384cdea8df459bc5918e5f096f6df769d'
 for f in v['images']: assert H(z.read(base+f['filename']))==f['sha256']
 print(json.dumps(dict(h=H(z.read(n)),w=v['W'],images=v['images'],row=v['rows'][0],live=v['live'][0]['settled'])))
 sys.exit(0)
if choice=='proposal':
 n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n));assert v['source']=='a03fcfdd5e6c582a67bcb52cc5cfcb387fc2168e' and v['product']=='trial:f4797bb1451716cf037844370381b6e796971999:3c726e66b40090509a36526dc590c9cdace1801a' and H(z.read('evidence/bound-files.txt'))=='fff897e8a6be0f5293e3d337895a36184d4de6d1d3d2d62ceb1a76c267f27b30'
 assert len(v['rows'])==9
 for f in v['images']: assert H(z.read(base+f['filename']))==f['sha256']
 out={'w':v['W'],'t':v['theme'],'sha':H(z.read(n)),'rows':[],'status':v['status'],'errors':v['errors'],'images':v['images']}
 for r in v['rows']:
  s=next((x['settled'] for x in v['live']if x['preset']==r['preset']),{})
  out['rows'].append(dict(key=r['preset'],case=r['status'],err=r.get('error','')[:240],native=r.get('nativeGlyph'),target=s.get('formulaId'),init=s.get('first',{}).get('live'),readout=s.get('live',{}).get('readout'),risk=s.get('live',{}).get('risk'),glyphs=s.get('live',{}).get('glyphs'),ink=s.get('live',{}).get('ink'),probe=s.get('probe'),owner=s.get('surface')))
 print(json.dumps(out))
 sys.exit(0)
if choice=='build':
 p='p03-closure-build/'
 out={'bases':{},'proposal':H(z.read('premerge/exact-trial.diff')),'isolation':H(z.read('premerge/fixture-only-registry.diff')),'tests':H(z.read(p+'electric.json')),'native':{}}
 for key in ('root','pages'):
  r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:f4797bb1451716cf037844370381b6e796971999:3c726e66b40090509a36526dc590c9cdace1801a' and r['source']=='a03fcfdd5e6c582a67bcb52cc5cfcb387fc2168e' and r['gzip']<350000 and r['count']==648
  m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
 rt=json.loads(z.read(p+'electric.json'));assert rt['success']and len(rt['testResults'])==6 and rt['numPassedTests']==44 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
 for l in z.read(p+'native.SHA256SUMS').decode().splitlines():
  sha,n=l.split();b=z.read(p+'offline/'+n);assert len(b)<2500000 and H(b)==sha;out['native'][n]=[sha,len(b)]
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
 out={}
 for base in ['root-dist/','pages-dist/']:
  def index(g):return next(x for x in g.namelist() if x.startswith(base+'assets/index-')and x.endswith('.css'))
  pre=zo.read(index(zo));post=z.read(index(z));ins=next((i for i in range(len(pre))if pre[i]!=post[i]),None)-1;delta=len(post)-len(pre);block=post[ins:ins+delta]
  assert delta==510 and post[:ins]+post[ins+delta:]==pre and block.count(b'data-model-id=em-electrostatic-field')==2
  def W(g):
   js=g.read(base+'sw.js');M=re.findall(rb'\{url:"([^"]+)",revision:(?:"([a-f0-9]+)"|null)\}',js)
   assert len(M)>600
   bad=[]
   for k,v in M:
    if not v:continue
    if hashlib.md5(g.read(base+k.decode())).hexdigest()!=v.decode():bad.append(k.decode())
   return {'urls':len(M),'distinct':len(set(k for k,v in M)),'revisionChecks':len([1 for k,v in M if v]),'bad':bad}
  out[base]={'delta':block.decode(),'sw':W(z),'swBefore':W(zo)}
 print(json.dumps(out))
 sys.exit(0)
raise SystemExit('Unknown action')
