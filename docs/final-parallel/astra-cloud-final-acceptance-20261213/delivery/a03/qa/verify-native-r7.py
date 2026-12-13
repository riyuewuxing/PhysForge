from pathlib import Path
import zipfile,hashlib,json,sys
sha=lambda b:hashlib.sha256(b).hexdigest()
prior={"native-0":16676611236,"native-1":16676647012,"native-2":16675994602,"native-3":16676536519,"native-limit":16676631450,"native-fixed":16676292085}
candidate={"native-1":16678230547,"native-3":16678005942,"native-2":16677563141,"native-0":16677293960,"native-fixed":16677243402,"native-limit":16677019747}
a,b=map(Path,sys.argv[1:])
out={'source':'f2b4cba5f4c0ab7a2e8864e10fd691ef110d0eed','prior':'a1e75ec14eeaf81ff472e0ce04358ca958241666','runner':'3097e6c6180d519939bdd688bda0d317684ae5d8','shards':{},'count':0,'total':0,'mismatch':[],'missing':[],'B4':[],'rings':[],'unchanged':0}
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
assert out['unchanged']==216 and len(out['rings'])==9 and all(x[0].startswith('em-3d-magnetic-fields/') and x[4]-x[3]==231 for x in out['rings'])
print(json.dumps(out))
