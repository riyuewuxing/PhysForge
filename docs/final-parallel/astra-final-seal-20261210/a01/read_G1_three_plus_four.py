# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
old=open(sys.argv[3],'rb').read()
assert 'sha256:'+H(old)==sys.argv[4]
zo=zipfile.ZipFile(io.BytesIO(old))
mapped=[];pins=[{"model":"thermo-cycles-kinetic-md","key":"md-fast-sample","file":"thermo-cycles-kinetic-md--md-fast-sample.html","bytes":2190119,"sha256":"7d3c4e7a5c20e4b2c54f787d176691cfbc0f8204acdeb7dc84926c00da6c72ea","prior":"c7e5f8d30513405f976ffbf4750f88f9eaa6749c458171229b9db883070e2d1c"},{"model":"thermo-cycles-kinetic-md","key":"rect-pv-thermo-cycle","file":"thermo-cycles-kinetic-md--rect-pv-thermo-cycle.html","bytes":2190125,"sha256":"03b515ac4aef089b52c632e870d08c8c9214d55687be4ad8c0e13e7e66e562b3","prior":"2c99844fb50067582ed84bb31ef7aa7d7f119505b76da21a6c27b190d8ffebdf"},{"model":"thermo-cycles-kinetic-md","key":"kinetic-md-300-maxwell","file":"thermo-cycles-kinetic-md--kinetic-md-300-maxwell.html","bytes":2190127,"sha256":"045f3d45e231a8961e85539a61e205fe65d2fc404e41954f99ee59e4c409aebb","prior":"2f4dae3f6b457775505f81e864f4c33173f7e0d89ce91a52a1e85ac7c31f62ca"},{"model":"thermo-cycles-kinetic-md","key":"carnot-crossed-reservoirs","file":"thermo-cycles-kinetic-md--carnot-crossed-reservoirs.html","bytes":2190130,"sha256":"77e4b3efc1d24d8861956f23187bc383eabe435c43b1f60f9e1649af357d5129","prior":"dca3b56239c500e37a0bf82ef79e875fefb899050268a4ba4232aca8ab711e7a"},{"model":"thermo-cycles-kinetic-md","key":"rect-pv-wide","file":"thermo-cycles-kinetic-md--rect-pv-wide.html","bytes":2190117,"sha256":"10ef5db4635be6d7784e113e05fa6a3045e0dcd6bf15b469f8e829a02a309bc7","prior":"d1c8fbeab987ec31f7e1c2e1aeec89313086b323ef2adfc3c45b4cb99c7af720"},{"model":"thermo-cycles-kinetic-md","key":"md-400-pollen","file":"thermo-cycles-kinetic-md--md-400-pollen.html","bytes":2190118,"sha256":"65afa91b98f76b04282ce44bb913475ebac5f21b29b6ffca7bbbd0f6f0357be4","prior":"90a487efe3ca9344d2f61f5a62cac82cac6d3a752d4f066520e29e6aad4d7e06"},{"model":"thermo-cycles-kinetic-md","key":"carnot-ideal-cycle","file":"thermo-cycles-kinetic-md--carnot-ideal-cycle.html","bytes":2190123,"sha256":"7c1492874239b00a43ea164640d0f363b2433b584e26148fc86ffbc48d432453","prior":"6e944094b893f18d8dd2496424d39950abef44e718f4010f9bb7e797b7bd1823"}]
for r in pins:
 f=r['file']
 paths=[p for p in zo.namelist()if p.endswith(f)]
 if not paths:continue
 assert len(paths)==1
 x=zo.read(paths[0]);y=z.read('p03-closure-build/offline/'+f)
 assert H(x)==r['sha256'] and len(x)==r['bytes']
 a,b=b'position:{x:-2.18,y:.98}',b'position:{x:-1.24,y:.98}';u,v=('id:"md-speed-scale",label:"初始速率倍率 "'.encode(),'id:"md-speed-scale",label:"初速倍率 "'.encode())
 assert x.count(a)==x.count(u)==1 and x.replace(a,b).replace(u,v)==y and len(y)<2500000
 mapped.append(dict(key=r['key'],current=H(y),previous=H(x),bytes=len(y),path=f))
assert mapped;print(json.dumps(mapped))
