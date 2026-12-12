# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p=next(n for n in names if n.endswith('/report.json'));v=json.loads(z.read(p));base=p[:-11]
assert v['source']=='df27829ab0cae1eb61ba95dcb0875724b20109c6' and v['product']=='412a4f596e7de8aaadaca2d46271432be7308037'and v['arm']=='before'and len(v['rows'])==8
assert v['manifest']=='db81a5460be331a664e9243722bf86ae0349521fc407acdba6106069d7a3dded'==H(z.read(base+'manifest.txt'))
native={"deflection-capacitor-tube":"b7cfac31b026240ab389195a26f458da483de04f697cd58557f8ebebb4bffbc0","deflection-negative-charge":"32ad41519f2ece45a309d33407f8f13048077d28b0a47f9d881b51bc8f9e1650","deflection-neutral":"5c628a703d8d4dc8c3afe652040b5d9ba3a0b6fe24a1223a9ea023f24956315d","deflection-plate-contact":"76e92209acea8129f66f7ba329a766cd88858eaf39f99a2a11182e4c6120ce56","dipole-opposite-charges":"5155c976efd911a50373c50911c8584ee607be0d13c864e9af0f80b1752706e6","equal-same-sign-charges":"50e6060c3e208180da2853edb9e7996552457c704eef674e2377ae5420987767","uniform-equal-potential":"55f22bbfa99df604f12e3a681aa0aa255c2f0453572503731f812bec8298e1ab","uniform-reordered-potential":"24c1af29b443be0ec0ebf25b7e899cf6c4a72d8a1e4f115c57d6a174fd7b8b1e","uniform-three-point-trisection":"b45bc1ca64fcfb0a1a57c5e8bf91227737c6e2df989526e0ef5c39a15ca78799"}
o={'zip':digest,'report':H(z.read(p)),'source':v['source'],'product':v['product'],'W':v['W'],'H':v['H'],'rows':[]}
for r in v['rows']:
 if r['host']=='file':assert r['html']==native[r['key']]
 assert not r.get('errors')and not r.get('error') and len(r['samples'])==len(r['images'])==2
 for a,img in zip(r['samples'],r['images']):
  assert H(z.read(base+img['name']))==img['sha256']
  assert not a['active'] and a['t']==0 and a['maxSampleError']<1e-8 and a['hit'] and a['overlap']==0 and a['room']>=3 and (r['host']=='file' or a['chrome']) and all(t[1]>=0 for t in a['chrome'])
  tags=a['ink'];assert len(tags)==3 and all(m['chars']>4 for m in tags.values())
  o['rows'].append({'key':r['key'],'host':r['host'],'theme':r['theme'],'layout':a['layout'],'file':img,'profileError':a['maxSampleError'],'ownerGap':a['room'],'ink':tags})
print(json.dumps(o))