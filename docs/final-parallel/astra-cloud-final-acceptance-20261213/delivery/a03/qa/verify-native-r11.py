from pathlib import Path
import zipfile,hashlib,json,sys
sha=lambda b:hashlib.sha256(b).hexdigest()
prior={"native-0":16679046442,"native-fixed":16678708653,"native-3":16678647331,"native-1":16678593449,"native-limit":16678569137,"native-2":16678429901}
candidate={"native-2":16680136295,"native-fixed":16680076174,"native-1":16680036368,"native-limit":16679808270,"native-0":16678954810,"native-3":16678884901}
a,b=map(Path,sys.argv[1:])
out={'source':'5f720045dc51382fac50f1a1a03026fb56bc3f5d','prior':'66d31cc9cb2e833b44f31e1c6bdb775050236443','runner':'88f0487dd724b85ffcd8bb2c3ff70099b44d39c6','shards':{},'count':0,'total':0,'mismatch':[],'missing':[],'B4':[],'rings':[],'unchanged':0}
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
