from pathlib import Path
import zipfile,hashlib,json,sys
sha=lambda b:hashlib.sha256(b).hexdigest()
prior={"native-1":16678230547,"native-3":16678005942,"native-2":16677563141,"native-0":16677293960,"native-fixed":16677243402,"native-limit":16677019747}
candidate={"native-2":16678780541,"native-1":16678745728,"native-0":16678336995,"native-3":16678088481,"native-limit":16678052769,"native-fixed":16678052733}
a,b=map(Path,sys.argv[1:])
out={'source':'b7c843ea10411a3474b7f87e457414d0b81beeae','prior':'f2b4cba5f4c0ab7a2e8864e10fd691ef110d0eed','runner':'798801738170d55d487e5a6c2c30142e330fd430','shards':{},'count':0,'total':0,'mismatch':[],'missing':[],'B4':[],'controls':[],'unchanged':0}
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
   else:
    assert group in ['native-limit','native-fixed']
    import re
    addition=rb"""\|\|[\w$]+==="bohr-photon-vs-electron-excitation"&&[\w$]+\.querySelector\('\[data-scalar-group="n02-bohr-probe-kind"\]'\)"""
    stripped,count=re.subn(addition,b'',x)
    assert count==1 and len(x)==len(v)+104 and b'n02-bohr-probe-kind' in x,k
    # A different identifier permutation is not reported as byte equality.
    if stripped!=v:
     out.setdefault("compiledDifferenceBeyondGuard",[]).append(k)
    out['controls'].append([k,sha(v),sha(x),len(v),len(x)])
   if r['model']=='builder-mechanics-lab':
    assert v==x and len(x)<2500000
    out['B4'].append([k,sha(x),len(x)])
assert out['count']==225 and len(out['B4'])==6
assert out['unchanged']==194 and len(out['controls'])==31
print(json.dumps(out))
