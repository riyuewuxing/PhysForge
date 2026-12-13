"""Verify downloaded observation summaries, not the app. Input 1 = OBSERVATIONS.json; input 2 = directory containing <zip>.zip. Writes accrued evidence, not formal approvals."""
import json,sys,hashlib,zipfile
from collections import Counter,defaultdict
from pathlib import Path
spec=json.loads(Path(sys.argv[1]).read_text())
base=Path(sys.argv[2])
refs=spec['inputs']
counts=Counter()
pairs=defaultdict(dict);atlas=defaultdict(list);exports=defaultdict(dict);extra=defaultdict(dict)
origin=defaultdict(dict); visualOld=defaultdict(list); arc=defaultdict(dict); oldMobile=defaultdict(dict)
out={'counts':counts,'pairs':pairs,'atlas':atlas,'exports':exports,'portable':extra,'timeouts':[],'repeatedColdStarts':[],'sourceR6E10':{'pairs':origin,'atlas':visualOld,'portable':oldMobile},'E10visible':arc,'visualAdvisory':[]}
limited=set(spec['limited']);fixed=set(spec['fixed']);standby=limited | fixed
out['superseded']={};out['oldInkRegression']=[]
for x in refs:
 role,aid=x['scope'],x['zip']
 zfile=base/(str(aid)+'.zip')
 assert hashlib.sha256(zfile.read_bytes()).hexdigest()==x['digest']
 with zipfile.ZipFile(zfile) as z:
  assert not z.testzip()
  name,=[f for f in z.namelist() if f.endswith('.json')]
  doc=json.loads(z.read(name))
 assert doc['runner']==x['runner'] and doc['product']==x['product']
 current=role in ('spatial','projection','magnet','extra','magnetTeacher','magnetPortable')
 if role not in ('portable','cold','magnetPortable'):
  assert doc.get('build',doc.get('source'))==spec['sources'][x['product']]
  host=doc['host']
 for j,r in enumerate(doc['rows']):
  role=x['scope'];key=r['id']
  ring=key.startswith('em-3d-magnetic-fields/')
  if role in ('spatial10','magnet10','magnetTeacher10'):
   assert ring;role=role.removesuffix('10');current=True
  elif role in ('spatial','magnet','magnetTeacher'):
   assert ring
   out['superseded'].setdefault(key,[]).append([aid,j])
   if role=='magnetTeacher':assert r['status'] in ('LIVE_ARTIFACTS','HELD_ARTIFACTS') and len(r['objects'])==6 and not r['errors']
   else:assert r['finished'] and not r['issues']
   continue
  if current:assert ring or (role=='extra' and key in spec['passiveAddition'])
  if role in ('limited8','fixed8','limitedFile8','static8','teacher8'):
   if role=='limited8':assert key in limited and host in ['root','pages'];role='web'
   elif role=='limitedFile8':assert key in limited and host=='native';role='native'
   elif role=='fixed8':assert key in fixed and host=='native';role='native'
   elif role=='static8':assert key in spec['passiveAddition'];role='extra'
   elif role=='teacher8':assert key==spec['bohr'];role='teacherBohr'
  elif role=='extra':
   assert r['finished'] and not r['issues'] and r['passive']
   for image in r['images'].values():
    assert image['clock']==0 and not image['events']
    if image.get('chipHits'):
     assert aid==16678101433 and key==spec['bohr'] and r['width']==3840 and image['chipHits']==[[25,1,683.25]]
     out['oldInkRegression'].append(dict(aid=aid,row=j,image=image['image'],rect=image['words'][25],control=image['chips'][1],area=683.25))
   out['superseded'].setdefault(key,[]).append([aid,j]);continue
  elif (role=='web' and key in limited or role=='native' and key in standby):
   assert r['finished'] and not r['issues']
   out['superseded'].setdefault(key,[]).append([aid,j]);continue
  if role in ['web','native','spatial','projection']:
   if ring and not current:
    origin[key][host]=[aid,j];continue
   assert r['finished'] and r['issues']==[] and host not in pairs[key]
   assert (role in ('web','spatial') and host in ('root','pages')) or (role in ('native','projection') and host=='native')
   records=list(r['compare'].values())
   assert all(not q.get('bad') for q in records)
   n=sum(len(q.get('channels',[])) for q in records)
   tag=r.get('edit',{}).get('kind','')
   a=r.get('actualMotion') or {}
   points=a.get('timestamps',0) if isinstance(a,dict) else 0
   if role=='spatial':
    m=r['motion']
    distinct=[(a,b) for a,b in zip(m,m[1:]) if b[1]>a[1] and b[2]>a[2] and b[3]>a[3]]
    arc[key][host]=[len(m)-1,len(distinct),sum(bool(b[5]) for a,b in distinct)]
    points=len(distinct)
   pairs[key][host]=[aid,j,len(r['images']),tag,n,points,len(r.get('phases') or [])]
   counts[host+'.open']+=1;counts[host+'.images']+=len(r['images']);counts[host+'.channels']+=n
   counts[host+'.edits']+=bool(tag);counts[host+'.times']+=points
  if role in ('visual','magnet','extra'):
   assert r['finished'] and not r['issues']
   images=r['images'];fc=sum(bool(v.get('fullscreen')) for v in images.values())
   for v in images.values():
    assert len(v['image'])==3 and v['image'][1]>0 and len(v['image'][2])==64
    if v.get('badLayout'):
     out['visualAdvisory'].append([aid,j,v['image'][0],v['badLayout'],v.get('title')])
     assert ring and key.endswith('/finite-solenoid-3d') and all(p[0]=='fullscreen-title' for p in v['badLayout'])
    assert not v.get('math') and not v.get('edge') and not v.get('chipHits') and not v.get('hits') and not any(v.get('overflow',[]))
    if r['passive']:assert not v['events'] and v['clock']==0
   if role=='visual' and ring:
    visualOld[key].append([aid,j,r['width'],r['height'],len(images),fc])
    continue
   atlas[key].append([aid,j,r['width'],r['height'],len(images),fc])
   counts['atlas.rows']+=1;counts['atlas.images']+=len(images);counts['atlas.fullscreen']+=fc
   counts['atlas.passive']+=len(images) if r['passive'] else 0
  if role in ['teacherBase','teacherFinal','magnetTeacher','teacherBohr']:
   assert not r['errors'] and r['status'] in ['HELD_ARTIFACTS','LIVE_ARTIFACTS']
   assert len(r['objects'])==6 and {o['format'] for o in r['objects']}=={'diagram','print6x','tikz','preset','movie','strobe'}
   assert all(len(p['sha256'])==64 and p['bytes']>0 for p in r['objects'])
   assert len(r['native']['frames'])>1 and r['ffmpeg']['count']>1
   ref=[aid,j,'live' if r['status']=='LIVE_ARTIFACTS' else 'held',len(r['native']['frames']),r['ffmpeg']['count']]
   channel=host if role=='teacherBase' else 'final.'+host
   assert channel not in exports[key];exports[key][channel]=ref
   counts[role+'.captures']+=1;counts[role+'.objects']+=len(r['objects']);counts[role+'.ffmpeg']+=ref[4];counts[role+'.browser']+=ref[3]
   if 'naturalStop' in r:out.setdefault('terminal',{})[host]=r['naturalStop']['t']
  if role in ['portable','cold','magnetPortable']:
   eng=doc['engine']
   assert eng in ['webkit','firefox'] and doc['offline']
   if not r['ok']:
    assert role=='portable' and key=='builder-circuit-mna/divider-lamp-measurement' and eng=='webkit' and '6200ms' in r['detail']
    out['timeouts'].append([key,aid,j]);continue
   assert r['view']['protocol']=='file:' and r['view']['online'] is False and not r['errors'] and not r['external']
   if role=='cold' and j<3:out['repeatedColdStarts'].append([aid,j,r['sceneMs'],r['shellWaitMs']])
   if ring and not current:oldMobile[key][eng]=[aid,j];continue
   if role=='cold' or eng not in extra[key]:extra[key][eng]=[aid,j]
   counts[role+'.open']+=1
for k in atlas:atlas[k].sort(key=lambda r:r[0:2])
for k,refs in exports.items():
 for h in ['root','pages']:
  chosen=refs.get('final.'+h,refs[h])
  counts['chosen.'+chosen[2]]+=1
  counts['chosen.browser']+=chosen[3];counts['chosen.ffmpeg']+=chosen[4]
  counts['chosen.objects']+=6
  if 'final.'+h not in refs:continue
  if h in refs:assert refs[h][2]==refs['final.'+h][2]
if spec.get('complete'):
 allowed=set(spec['allowed'])
 assert len(out['oldInkRegression'])==1 and counts['teacherBohr.captures']==2
 assert len(allowed)==225 and set(pairs)==allowed and set(atlas)==allowed
 assert all({'root','native'}<=set(x) for x in pairs.values())
 assert counts['atlas.images']==1540+36+16 and counts['atlas.rows']==415+36+4
 assert counts['atlas.fullscreen']==750+8 and counts['atlas.passive']==40+36
 assert len(origin)==len(arc)==len(oldMobile)==len(visualOld)==9
 assert all(set(q)=={'root','pages'} for q in arc.values()) and all(set(q)=={'root','pages','native'} for q in origin.values())
 assert counts['magnetTeacher.captures']==18 and counts['chosen.objects']==2640
 assert len(exports)==220 and counts['teacherBase.captures']==440 and counts['teacherFinal.captures']==32
 assert all({'root','pages'}<=set(v) for v in exports.values())
 assert len(extra)==194 and all(set(v)=={'webkit','firefox'} for v in extra.values())
 assert len(out['timeouts'])==1 and len(out['repeatedColdStarts'])==3
 assert set(k for k,v in exports.items() if 'final.pages' in v)=={k for k in exports if k.startswith(('builder-circuit-mna/','em-induction-double-rod/','em-3d-magnetic-fields/')) or k.endswith('/turntable-breakout') or k==spec['bohr']}
print(json.dumps(out,separators=(',',':'),ensure_ascii=False))
