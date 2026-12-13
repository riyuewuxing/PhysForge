from pathlib import Path
import zipfile,hashlib,json,sys
sha=lambda b:hashlib.sha256(b).hexdigest()
prior={"native-2":16678780541,"native-1":16678745728,"native-0":16678336995,"native-3":16678088481,"native-limit":16678052769,"native-fixed":16678052733}
candidate={"native-0":16679046442,"native-fixed":16678708653,"native-3":16678647331,"native-1":16678593449,"native-limit":16678569137,"native-2":16678429901}
a,b=map(Path,sys.argv[1:])
out={'source':'66d31cc9cb2e833b44f31e1c6bdb775050236443','prior':'b7c843ea10411a3474b7f87e457414d0b81beeae','runner':'2d653bdf183b20c40fbd5c94c8c9739d901f6fc8','shards':{},'count':0,'total':0,'mismatch':[],'missing':[],'B4':[],'rings':[],'unchanged':0}
for group,id in candidate.items():
 with zipfile.ZipFile(a/(str(prior[group])+'.zip')) as z,zipfile.ZipFile(b/(str(id)+'.zip')) as y:
  old=json.loads(z.read('products/native.json'))
  new=json.loads(y.read('products/native.json'))
  assert (old['product'],new['product'],new['source'])==(out['prior'],out['source'],out['runner'])
  pos={e['file']:e for e in old['rows']}
  assert sorted(pos)==sorted(e['file'] for e in new['rows'])
  out['shards'][group]=dict(id=id,rows=len(pos),manifest=sha(y.read('products/native.json')))
  for r in new['rows']:
   k=r['file'];p='products/'+k;o=pos[k]
   x=y.read(p);v=z.read(p)
   assert sha(x)==r['sha256'] and len(x)==r['bytes'] and sha(v)==o['sha256']
   assert r['authorization']==o['authorization'] and '꜀'.encode() not in x
   out['count']+=1;out['total']+=len(x)
   if x==v:out['unchanged']+=1
   else:out['rings'].append([k,sha(v),sha(x),len(v),len(x)])
   if r['model']=='builder-mechanics-lab':
    assert v==x and len(x)<2500000
    out['B4'].append([k,sha(x),len(x)])
assert out['count']==225 and len(out['B4'])==6
assert out['unchanged']==225 and out['rings']==[]
print(json.dumps(out))
