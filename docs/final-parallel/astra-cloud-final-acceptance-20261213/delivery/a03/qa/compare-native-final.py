"""Compare supplied SHA-qualified <id>.zip outputs from R5/R6. Does not execute their contents."""
from pathlib import Path
import json,hashlib,zipfile,sys
sha=lambda b:hashlib.sha256(b).hexdigest()
before,after=map(Path,sys.argv[1:3])
old_shards={"native-1":16676200346,"native-fixed":16675952654,"native-2":16675737586,"native-0":16675383484,"native-3":16675283512,"native-limit":16675079736}
shards={"native-1":16676647012,"native-limit":16676631450,"native-0":16676611236,"native-3":16676536519,"native-fixed":16676292085,"native-2":16675994602}
proof={'source':'a1e75ec14eeaf81ff472e0ce04358ca958241666','prior':'6e1884bf7fda4d9ba6b7c35b72a2af0ea15b2300','runner':'358ab155c558652b64c52914ed1f2ad6359d48d3','shards':{},'count':0,'total':0,'mismatch':[],'missing':[],'B4':[],'labelOnly':[],'templateOnly':[],'unchanged':0}
for shard,i in shards.items():
 with zipfile.ZipFile(after/(str(i)+'.zip')) as z,zipfile.ZipFile(before/(str(old_shards[shard])+'.zip')) as old:
  prev=json.loads(old.read('products/native.json'));rows=json.loads(z.read('products/native.json'))
  assert rows['product']==proof['source'] and rows['source']==proof['runner'] and prev['product']==proof['prior']
  assert len(rows['rows'])==len(prev['rows'])
  proof['shards'][shard]={'id':i,'rows':len(rows['rows']),'manifest':sha(z.read('products/native.json'))}
  for r in rows['rows']:
   p='products/'+r['file'];b=z.read(p)
   assert len(b)==r['bytes'] and sha(b)==r['sha256']
   assert '꜀'.encode() not in b
   if p not in old.namelist():proof['missing'].append(p)
   else:
    baseline=old.read(p)
    if b==baseline:proof['unchanged']+=1
    elif r['model']=='builder-circuit-mna' and baseline.count('꜀'.encode())==4 and baseline.replace('꜀'.encode(),b'_C')==b:proof['labelOnly'].append([r['file'],sha(baseline),sha(b)])
    elif shard in ['native-limit','native-fixed'] and baseline.count('꜀'.encode())==2 and baseline.replace('꜀'.encode(),b'_C')==b:
     # Shared text literal only. No navigation or additional interaction.
     proof['templateOnly'].append([r['file'],sha(baseline),sha(b)])
    else:proof['mismatch'].append(p)
   proof['count']+=1;proof['total']+=len(b)
   if r['model']=='builder-mechanics-lab':proof['B4'].append([r['file'],r['bytes'],r['sha256']])
assert proof['count']==225
print(json.dumps(proof))
