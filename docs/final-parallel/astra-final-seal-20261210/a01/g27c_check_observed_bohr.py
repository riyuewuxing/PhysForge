# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

expected={"bohr-balmer-ensemble-vs-single.html":{"sha256":"5eb62df001d13e2b131ae27c8bf010055d530c1a5432b5c9fa5b573d9e0ef75e","bytes":2190970},"bohr-photon-vs-electron-excitation.html":{"sha256":"92f426f0ee240fa25c880dc7f9c63a0a623cefacf24b4d2072caa6b45110b856","bytes":2190974}}
s=next(v for v in names if v.endswith('/report.json'));d=s.rsplit('/',1)[0]+'/'
v=json.loads(z.read(s));r0={"source":"f34107c1f7e09bcbc84fe59412910dec5e8f7d52","product":"trial:6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b:fcdd48d92334c93acda1e8667ec7921c18d73d27","base":"/PhysForge/","entry":"/PhysForge/assets/index-BEuwRBRV.js","gzip":349957,"count":648,"manifestSha256":"bba504e08394b482bd1fd2acf33ba8a05d5c8eec7b416280fa6455bd0cf12a7c"}
assert v['source']=='245c2a0db66c72e1324f3fa2eb9abb12397bafe5'and v['product']==r0['product']and v['runner']==r0['source']
assert v['base']==r0 and H(z.read('bound-files.txt'))==r0['manifestSha256']
out=[]
for row in v['rows']:
 k=row['key'];t=v['files'][k];assert (t['sha256'],t['bytes'])==tuple(expected[k+'.html'][i]for i in ['sha256','bytes'])
 assert row['status']=='OBSERVED'and not row['http']and not row['errors']
 assert len(set(q['file']for q in row['steps']))==(12 if v['host']=='file'else 11)
 one=[]
 for i in row['steps']:
  b=z.read(d+i['file']);assert H(b)==i['sha256'] and len(b)==i['bytes']
  pic=Image.open(io.BytesIO(b));pic.load();assert list(pic.size)==i['view']
  assert not i['overlap']and not i['offscreen']and not i['collisions']
  assert i['axis'][1]-i['zero'][2]>=1 and i['axis'][2]-i['label'][3]>=2
  assert all(m['bitmap']==i['bitmap']for m in i['marks'])
  f=next(m['bbox']for m in i['marks']if m['s'].startswith('氢原子能级'))
  g=f[0]-i['controls'][0][2] if i['controls']else None
  if v['host']=='file' and i['view']==[1024,571]:assert g>10
  o={a:i[a]for a in ['file','sha256','bytes','axis','zero','label','view','tag','controls','epoch']};o.update(heading=f,gutter=g)
  one.append(o)
 out.append(dict(key=k,steps=one))
assert len(out)==2
print(json.dumps(dict(zip=digest,report=H(z.read(s)),host=v['host'],readings=out)))
