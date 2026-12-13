"""R10 -> R11: button/ink intersections and dark canvas contrast. Supply a directory of <summary-id>.zip files."""
import sys,hashlib,json,zipfile
from pathlib import Path
pairs=[[[16678179217,"f89058aee5912cf6caa6b5849f9e9df39e4ad949138ae9783c386c1ab4d2384c",16678547698,"2f8fd8679098b016030c07b428eceada48aee280d2f36bf9236374cb0b2ce645"],[16680235266,"a367966a36f6b821be3acdd3ba3bc0f34ec6f109f100f1544f5d51b1ed939cc3",16679728464,"794a9eb493fe134d98505975dd24164038e02d2be3c5db276e41f7ffaf1b8713"]],[[16678368826,"2b6a0affd3d2cbf0ffd307deac65b50049cadffb9054f837ff97d4623b606647",16678862471,"7b5fdfa29387d3403c10e2671c6a9f071e66498278eacd154a975997e9a268b7"],[16679847763,"edf0a9f242af3ea58948dab0b33f8a3260aab0b5ffae0262562a9ea2714b7926",16679574005,"044bad9a59efffbe0193107ac5da3fe189feb9773fc3e4730086d0f2ac37c12f"]],[[16678544253,"d679b9e012617ac9b250e7805f750392c3beb281230daf75e7e1acdcd33985a2",16679390040,"7e1d2b7ab7760799d84b98d8710e2c8a8a8ec9d355ec19f30f958aedff5c1e6a"],[16679563539,"8478579d96944ad351026459d6eb55ac1a32e60a7b086752b4c81589789f0f32",16679688227,"7b8c8f732d79ea761c1e3aa7529c76aff5ba4b44adcfe5fb2f79a86a0992e523"]],[[16678947397,"f1498d25ca72d435d6750c1c2ac2e9bf52a1bd4bc386353ff9cf36f074554996",16678822982,"b811d562c68e4788b89ad2d79274b3372163d65ce7db3b3300e1828668566261"],[16679228690,"8dff46845059542cfc3b2b2f07b00c808ac4c31020aa59d9a88b242be0ffc470",16679438043,"21a24d0ae5bc92f97e5607693d88c66704780fbba9bb6b38461185562d30c5e4"]],[[16679320562,"9d00c954fe1162847aa3274d68e00a6e9df2d9427d719ac2c6a067c2f048083a",16679420290,"97d5f2408fcb6c2f4d7e35c40dd9359bff98231f3be7fe3438a126c752c9361a"],[16680027129,"35fd9ef85fa73cb4175e90e7936d6f12a79fdc41b328ab311593ac8f2b9e0f75",16679728689,"cdde89b875864e7897b4f36b1c7d9b2f275aa280e9952aed621e7e324ad1ab47"]]]
prods=['66d31cc9cb2e833b44f31e1c6bdb775050236443','5f720045dc51382fac50f1a1a03026fb56bc3f5d']
runs=[49120520259,49122906996]
def read(ref,version):
 p=Path(sys.argv[1])/(str(ref[0])+'.zip');assert hashlib.sha256(p.read_bytes()).hexdigest()==ref[1]
 z=zipfile.ZipFile(p);assert not z.testzip()
 d=json.loads(z.read('views.json'))
 assert d['product']==prods[version]
 return {(r['id'],r['width'],k):s for r in d['rows'] for k,s in r['images'].items()}
def overlap(a,b):
 return max(0,min(a[0]+a[2],b[0]+b[2])-max(a[0],b[0]))*max(0,min(a[1]+a[3],b[1]+b[3])-max(a[1],b[1]))
data={'sources':prods,'runs':runs,'originals':pairs,'format':'[[before,after],...]; each [summary id,SHA256,raw id,SHA256]','views':0,'visible':0,'contrast':[],'captionBefore':[],'captionAfter':[],'fixed':[]}
for o,n in pairs:
 a=read(o,0);b=read(n,1);assert a.keys()==b.keys()
 for (key,width,mode),v in b.items():
  data['views']+=1
  if v.get('picker',{}).get('visible'):
   data['visible']+=1;assert not v['picker']['blocked']
  prev=a[key,width,mode]
  if not key.endswith('/finite-solenoid-3d'):continue
  if mode=='projector-show':
   t=v['title'];q=[*[l['ratio'] for l in t['darkPlate']],t['angle']['ratio'],*[l['ratio'] for l in t['arrows']]]
   assert len(q)==6 and min(q)>4.5
   data['contrast'].append(dict(width=width,before=prev['image'],after=v['image'],titleSubtitleAngleVAB=q))
  old,new=prev['decor'],v['decor']
  if 'e10-frame-caption' not in new:continue
  x='e10-spatial-overlay';y='e10-frame-caption'
  for d,dest in [(old,'captionBefore'),(new,'captionAfter')]:
   sq=overlap(d[x],d[y]);data[dest].append([width,mode,sq])
   if dest=='captionAfter':assert sq==0
   elif sq>0:data['fixed'].append(dict(width=width,mode=mode,before=prev['image'],after=v['image'],original=d[x],replacement=new[x],area=sq))
assert data['fixed'] and len(data['contrast'])==5
print(json.dumps(data,ensure_ascii=False))
