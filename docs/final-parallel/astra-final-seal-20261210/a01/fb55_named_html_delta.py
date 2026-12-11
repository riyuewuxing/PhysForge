#!/usr/bin/env python3
"""Authenticated, 21 named benign standalone pairs. Compare whole HTML and the exact scoped style insertion, never infer unknown script changes to be equivalent."""
import zipfile,hashlib,io,json,re,sys,pathlib
def h(b):return hashlib.sha256(b).hexdigest()
def ar(path,sha):
 raw=pathlib.Path(path).read_bytes();assert h(raw)==sha;return zipfile.ZipFile(io.BytesIO(raw))
old=ar(sys.argv[1],"6a65a9ebcb2ff41ebd152d76069784fdf051569db0d018435761bf41e279e228");new=ar(sys.argv[2],"8bc6c9845df4e60437decb085d3276d2ac8179b35140b051d084c8f6ca9de637")
def manifest(z,p):
 m=json.loads(z.read('21-manifest.json'));assert m['product']==p and len(m['rows'])==21;return {q['model']+'/'+q['key']:q for q in m['rows']}
a=manifest(old,"b4428e50e06380cc50bf3ace21e7872363949fd4");b=manifest(new,"fb5542558debd156d15a77881deb31f5420acde4");assert set(a)==set(b)
expected=pathlib.Path(sys.argv[3]).read_text();want=set(q['model']+'/'+q['key'] for q in json.loads(expected));assert set(a)==want
rg=re.compile(rb'<style data-pupil-readable-plot>([^<>]*?(?:>[^<]*?)?)</style>') # selector text may contain child combinators
rule=("<style data-pupil-readable-plot>@media(min-width:900px) and (max-height:800px){main>section:has(>div:not([hidden]) [data-testid=sf-uplot]){min-height:0;overflow-y:auto}main>section:has(>div:not([hidden]) [data-testid=sf-uplot])>div:first-child{flex-shrink:0;min-height:min(100%,430px)}}</style>").encode()
r=[]
for key in sorted(a):
 x,y=old.read(a[key]['file']),new.read(b[key]['file']);assert len(x)==a[key]['bytes'] and len(y)==b[key]['bytes'] and h(x)==a[key]['sha256'] and h(y)==b[key]['sha256']
 assert rule not in x and y.count(rule)==1
 raw=y.replace(rule,b'',1);pat=re.compile(rb'<(script|style)\b[^>]*>([\s\S]*?)</\1>',re.I);parts=[[t.decode(),len(content),h(content)] for t,content in pat.findall(x)];newparts=[[t.decode(),len(content),h(content)] for t,content in pat.findall(raw)]
 r.append({'id':key,'old':h(x),'new':h(y),'sizes':[len(x),len(y)],'newMinusOnlyExactRule':h(raw),'wholeOtherThanScopedStyleExact':x==raw,'oldEmbeddedParts':parts,'newEmbeddedParts':newparts,'scopedRuleSHA':h(rule)})
print(json.dumps({'source':'actual two original ZIPs and named manifest hash per file, not a new browser test','oldProduct':"b4428e50e06380cc50bf3ace21e7872363949fd4",'product':"fb5542558debd156d15a77881deb31f5420acde4",'results':r},indent=2))
