import os,sys,json,pathlib,zipfile,io,hashlib,re
h=lambda b:hashlib.sha256(b).hexdigest()
cons=[{"m":"21-manifest.json","old":"8bc6c9845df4e60437decb085d3276d2ac8179b35140b051d084c8f6ca9de637","new":"d88e0c170845c4abc141f4dde81bdd52d5fa00a6a92d7123e9e04605ed5754e8"},{"m":"nineteen.json","old":"3ce56b2db055b10b5a41978bdb82238f0465158522b6c93efec8447f7b0d0849","new":"ca2b3e7d72f458ccb21672079033331bc899fb4aab57f95101ed5057c8d5e3bd"}]
c=cons[0 if sys.argv[3]=='ordinary' else 1]; products=["fb5542558debd156d15a77881deb31f5420acde4","cf3a613aa2cf696c00306b7315b6c5a35aca7839"]; decoded=[]
for arg,identity,product in [(sys.argv[1],c['old'],products[0]),(sys.argv[2],c['new'],products[1])]:
 b=pathlib.Path(arg).read_bytes();assert h(b)==identity;z=zipfile.ZipFile(io.BytesIO(b));m=json.loads(z.read(c['m']));assert m['product']==product;rows={i['model']+'/'+i['key']:i for i in m['rows']};decoded.append((z,rows))
a,ar=decoded[0];b,br=decoded[1];positive=json.load(open(os.environ['A01']+('/unsigned_classroom_21.json' if c['m']=='21-manifest.json' else '/cf3a_nineteen_names.json')));wanted={p['model']+'/'+p['key'] for p in positive};assert set(ar)==set(br)==wanted and len(wanted)==(21 if c['m']=='21-manifest.json' else 19)
result=[]
for k in sorted(wanted):
 x,y=a.read(ar[k]['file']),b.read(br[k]['file']);assert h(x)==ar[k]['sha256'] and h(y)==br[k]['sha256'] and len(x)==ar[k]['bytes'] and len(y)==br[k]['bytes'];rg=rb'<(style|script)\\b[^>]*>([\\s\\S]*?)</\\1>'
 result.append({'id':k,'old':h(x),'new':h(y),'sizes':[len(x),len(y)],'wholeExact':x==y,'embeddedChanges':[[i,t1.decode(),t2.decode(),h(g1),h(g2)] for i,((t1,g1),(t2,g2)) in enumerate(zip(re.findall(rg,x,re.I),re.findall(rg,y,re.I))) if (t1,g1)!=(t2,g2)]})
print(json.dumps({'product':products[1],'oldProduct':products[0],'archives':[c['old'],c['new']],'results':result},indent=2))
