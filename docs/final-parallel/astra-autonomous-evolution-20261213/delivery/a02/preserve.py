"""PhysForge 21 original receipts: Python 3.10+, stdlib; no install or code execution from artifacts.
Usage: python3 preserve.py <original-zips-directory OR outer-archive.zip> <empty output dir>
  --pack writes a deterministic wrapper without recompressing original ZIPs.
"""
from pathlib import Path,PurePosixPath
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
import collections,hashlib,json,sys,statistics,io,re,struct
source=Path(__file__).with_name("source.json")
m=json.loads(source.read_bytes()); P=m["prod"]; A="ee2bcf297aa34eb413cd7e00635d0e8edb137a33"
root,out=map(Path,sys.argv[1:3]);out.mkdir(exist_ok=True,parents=True)
assert __debug__ and len(m["runs"])==5 and len(m["arts"])==len({x['id']for x in m["arts"]})==21
assert collections.Counter(str(a['run_id'])for a in m["arts"])=={k:x["n"]for k,x in m["runs"].items()}
H=lambda b:hashlib.sha256(b).hexdigest()
J=lambda x:(json.dumps(x,ensure_ascii=False,sort_keys=True,indent=1)+"\n").encode()
archive="PhysForge-A02-G27K-G29-originals-20261213.zip"
bundle=ZipFile(root) if root.is_file()else None
def raw(id):
    n=f"{id}.zip"
    return bundle.read(n)if bundle else(root/n).read_bytes()
def subdoc(z,n):return json.loads(z.read(n))
def rec(a):return m['runs'][str(a['run_id'])]
def check(a):
    r=rec(a);w=a["workflow_run"];b=raw(a['id'])
    assert w["head_sha"]==r["sha"] and w["id"]==a["run_id"] and w["repository_id"]==w["head_repository_id"]==1467289841
    assert w["head_branch"]=="cloud/v4-astra-final-seal-a01-20261210" and r["workflow"]["conclusion"]=="success"
    assert len(b)==a["size_in_bytes"] and 'sha256:'+H(b)==a['digest']
    z=ZipFile(io.BytesIO(b)); names=z.namelist()
    assert len(names)==len(set(names)) and names and sum(f.file_size for f in z.infolist())<400_000_000
    for f in z.infolist():
        n=f.filename
        assert n and not PurePosixPath(n).is_absolute() and '..' not in PurePosixPath(n).parts and "\\"not in n
        assert not re.search(r"(^|/)(stse-em-laun|p06-controls|s03[./_-])",n,re.I)
        assert not (f.flag_bits&1) and (f.external_attr>>28)!=10
    return z
arts={a["id"]:a for a in m["arts"]}; idx={}; files={}; keys=set(); widths=set()
def Z(i):return check(arts[i])
bindings=subdoc(Z(16632123192),"bindings.json")
assert bindings["product"]==P and bindings["runner"]==m["base"]
maps={k.split('-')[0]:v['after']for k,v in bindings["indexes"].items()}
assert set(maps)=={"root","pages"}
build=Z(16631714052)
def certificate(base):
    pre="p03-closure-build/"+base
    p=subdoc(build,pre+".json");b=build.read(pre+".SHA256SUMS")
    assert H(b)==p["manifestSha256"] and p["source"]==A and p["product"]=="trial:"+P+":4ce9924da25acdd485bc97186ce0d19c80d76366" and p['gzip']<350000
    q={base+'-dist/'+s.split("  ./",1)[1]:s[:64] for s in b.decode().splitlines()}
    assert len(q)==p["count"]==648
    return p,q
certs={b:certificate(b) for b in ["root","pages"]}
allowed={"minkowski-lorentz-twins","hall-electron-vs-hole","flowmeter-open-circuit","bohr-balmer-ensemble-vs-single","bohr-photon-vs-electron-excitation","half-life-mc-ensemble"}
def evidence(z,sha,pre,item):
    fname=pre+item.get("file",item.get("name",""))
    assert sha[fname][0]==item["sha256"] and item.get("bytes",sha[fname][1])==sha[fname][1],fname
    return fname
for i,a in arts.items():
    z=check(a);sha={};seen=set()
    for n in sorted(z.namelist()):
        b=z.read(n) # reads and checks member CRC32; never unpack/execute
        sha[n]=[H(b),len(b)]
        if n.endswith(".png"):
            assert b[:8]==b"\x89PNG\r\n\x1a\n" and min(struct.unpack(">II",b[16:24]))>0
        if n.endswith(".json"):json.loads(b)
    files[i]=sha;R=rec(a);s=R["sha"]
    d=idx[i]=dict(name=a["name"],run=a["run_id"],source=s,expires=a["expires_at"],sha256=a["digest"][7:],bytes=a["size_in_bytes"],members=len(sha),inventory=H(J(sha)),product=P,admission="historical-only; no transfer")
    def reports():return [n for n in sorted(sha)if n.endswith("/report.json")]
    if a["run_id"] in (49010877345,49010886053):
        host="pages"if "root"not in a["name"]else "root"
        manifest=next(n for n in sha if n.endswith("bound-files.txt"))
        assert sha[manifest][0]==maps[host]and len(z.read(manifest).splitlines())==648
        d.update(bound=maps[host],reports=[])
        for n in reports():
            r=subdoc(z,n);pre=n.rsplit('/',1)[0]+'/'
            assert r["product"]==P and r.get("source",r.get("runner"))==s
            summary=dict(path=n,sha256=sha[n][0],browser=r.get("browser"),rows=[])
            if a["run_id"]==49010877345:
                host,width=a["name"].split('-')[-2:];width=int(width)
                assert r["host"]==host
                if n.startswith("classroom"):
                    assert r["viewport"][0]==width and r["dpr"]==1
                    assert {x["key"]for x in r["rows"]}==allowed and len(r["rows"])==6
                    assert len(r["images"])==18 and len(r["rows"])==6
                    widths.add((host,width,r['theme']));summary.update(theme=r['theme'],viewport=r['viewport'])
                for x in r["rows"]:
                    k=x.get('id',x.get('key')).split('/')[-1]; assert k in allowed
                    assert not x['errors']and x['status'].startswith(('PASS','VERIFIED'))
                    for im in x["images"]:seen.add(evidence(z,sha,pre,im))
                    if n.startswith("classroom"):
                        summary.setdefault('nativeFullscreen',[]).append(x['nativeFullscreenTriggeredByProduct'])
                        assert x['growth']>1
                        summary.setdefault('areaGain',[]).append(x['growth'])
                        keys.add(k)
                    summary["rows"].append([k,x["status"],len(x["images"])])
                d.update(host=host,width=width)
            else:
                decode=subdoc(z,pre+'second-decode.json')
                assert r["base"]==host and decode['base']==host and decode["source"]==s and decode['product']==P
                d.update(host=host,decoder=decode["ffmpeg"])
                for x in r["rows"]:
                    k=x['key'];assert k in allowed and not x['errors'] and x['status']=='PASS'
                    assert {o['format']for o in x["objects"]}=={'webm','svg','print6x','tikz','scene','strobe'}
                    for im in x["objects"]+x["sourceFrames"]:seen.add(evidence(z,sha,pre,im))
                    q=next(q for q in decode['rows'] if q['key']==k)
                    assert q['decoded']==len(q['frameSha256'])>0 and q['unique']==len(set(q['frameSha256']))
                    evidence(z,sha,pre,q['rawWebM']);assert x['actualPlayback']['actualNativePlayback']
                    times=[f['mediaTime']for f in x['actualPlayback']['frames']]
                    assert len(times)>1 and max(times)-min(times)>=.5
                    summary['rows'].append(dict(key=k,formats=6,held=q['held'],unique=q['unique'],frames=q['decoded'],span=max(times)-min(times)))
            d["reports"].append(summary)
        assert {f for f in sha if f.endswith('.png')}=={f for f in seen if f.endswith('.png')}
        d["boundObjects"]=len(seen); d["finding"]="bytes and narrow behavior only; native fullscreen not inferred from stage growth"
    elif i==16632123192:
        d["routes"]={}
        for k,r in bindings["indexes"].items():
            assert r["worker"]["testedURLs"]==607 and r['worker']['actualMD5']==295 and r['worker']['entriesWithMD5']==296 and r['worker']['twice']=='icon.svg'
            d['routes'][k]=dict(unchanged=r['unchanged'],importsOnly=r["importsOnly"],bindings=[x["proof"]['identifiersCompared']for x in r["receipt"]],urls=r["worker"]["testedURLs"])
        d["finding"]="lexical trace only; no whole-bundle equivalence"
    elif i==16632581492:
        expected={k:h for b in certs for k,h in certs[b][1].items()}
        assert {k:v[0]for k,v in sha.items()}==expected
        d.update(product=certs['root'][0]['product'],finding="two complete isolated experimental trees; not production",bases={b:certs[b][0]for b in certs})
    elif i==16631714052:
        t=subdoc(z,"p03-closure-build/exact-tests.json")
        d["tests"]={x["name"].split("/")[-1]:len(x["assertionResults"])for x in t["testResults"]}
        assert all(a["status"]=="passed"for x in t["testResults"]for a in x["assertionResults"]) and min(d["tests"].values())>0 and sum(d["tests"].values())==t["numPassedTests"]==t["numTotalTests"]==15
        d.update(product=certs['root'][0]['product'],finding="4 E10 files 15 assertions; only trial")
    else:
        t=subdoc(z,"paired.json");width=t["width"]
        assert t['source']==s and t['baseline']==P and t['candidate']==A and width in (1280,1920)
        shots=[]
        for phase in ('baseline','candidate'):
            pre=f'p03-e10-crop-pixel-parity-{phase}-{width}/'
            r=subdoc(z,pre+'report.json');assert r['source']==s and r['product']==t[phase] and r['status']=='MEASURED'
            rr=r["runs"][0]["shots"];assert len(rr)==9
            for x in rr:evidence(z,sha,pre,x["color"])
            shots.append(rr)
        for x,y in zip(*shots):
            assert all(x[k]==y[k]for k in ("n","drawing","state","bounds","lineCount","conductorCount","meridianCount","contextCount","occlusion"))
            assert x["lineCount"]==33 and x["conductorCount"]==10 and x["color"]["sha256"]==y["color"]["sha256"]
        assert [x['arm']for x in t['cadence']]==list("ABCD")
        for arm in t['cadence']:
            pre=f'p03-cadence-{arm["phase"]}{arm["arm"]}-{width}/'
            r=subdoc(z,pre+"report.json");row=r["rows"][0];data=row["data"]
            assert H(z.read(pre+"report.json"))==arm["hash"] and r['src']==s and r["product"]==t[arm['phase']] and r["status"]=="MEASURED"
            assert not row["errors"] and not row["external"] and arm['physical']==data['distinctSubmittedPhysicalFrames']==sum(y[0]!=x[0] and y[1]>x[1]for x,y in zip(data['submitted'],data['submitted'][1:]))==180
            assert all(data[k]==arm[k]for k in ('p50','p95','hz','drawCalls','submittedTriangles')) and data["samples"]==181
            evidence(z,sha,pre,row["png"])
        a1,b1,c1,d1=[x['hz']for x in t['cadence']]
        d.update(host="pages",browser=r["browser"],width=width,trial=certs["pages"][0]["product"],frames=9,cadence=t['cadence'],relativeMean=(b1+c1)/(a1+d1)-1,baselineDrift=d1/a1-1,warmDelta=(b1+c1)/2/d1-1,finding="full snapshots identical at sampled states; timing confounded, no 60 Hz")
assert widths=={(h,w,t)for h in ("file","web")for w in(1024,1280,1729,1920,2560,3840)for t in ("chalkboard","projector")}and keys==allowed
summary=dict(zipCount=len(arts),totalBytes=sum(a["size_in_bytes"]for a in arts.values()),members=sum(map(len,files.values())),originalWrapper=archive,inventoryHash=H(J(files)),records=idx)
(out/'receipts.json').write_bytes(J(summary))
(out/'files.json').write_bytes(J(files))
if '--pack'in sys.argv:
    with ZipFile(out/archive,'w')as z:
        for f,b in [('source.json',source.read_bytes()),('receipts.json',J(summary)),('files.json',J(files)),('preserve.py',Path(__file__).read_bytes())]:z.writestr(ZipInfo(f),b,compress_type=ZIP_DEFLATED)
        for i in sorted(arts):z.writestr(ZipInfo(f'{i}.zip'),raw(i))
    with ZipFile(out/archive) as z:
        assert all(H(z.read(f"{i}.zip"))==idx[i]["sha256"]for i in arts)
    print(archive,H((out/archive).read_bytes()))
print({k:v for k,v in summary.items() if k!='records'})
