"""Verify both bases against the source-linked slips and the physical ZIP members.
No browser or codec is re-run here; native frame witnesses and FFmpeg-decoded frame
hashes are the supplied runner logs, not fresh device evidence.
"""
import sys,hashlib,json,zipfile,collections,struct,math
from pathlib import Path
from xml.etree import ElementTree as ET
base=Path(sys.argv[1]);pins=json.loads(Path(sys.argv[2]).read_bytes());ships=json.loads(Path(sys.argv[3]).read_bytes())
bc=json.loads(Path(sys.argv[4]).read_bytes())
sha=lambda b:hashlib.sha256(b).hexdigest()
def seal(obj):return sha(json.dumps(obj,sort_keys=True,separators=(',',':')).encode())
out={'product':pins['product'],'build':pins['build'],'workflow':pins['workflow'],'run':pins['run'],'clips':{},'reports':{}}
expected=set(ships['native'])-set(bc['fixed'])
assert len(expected)==15
old=json.loads(Path(sys.argv[5]).read_bytes());links=json.loads(Path(sys.argv[6]).read_bytes())
assert old['run']==links['run']==49099451843
cached={}
def fetch(a):
    if a not in cached:
        _,size,digest=next(x for x in links['artifacts'] if x[0]==a)
        f=base/(str(a)+'.zip');assert f.stat().st_size==size and sha(f.read_bytes())==digest
        cached[a]=zipfile.ZipFile(f)
    return cached[a]
seen=collections.defaultdict(dict)
wanted=['diagram.svg','print6x.png','tikz.tex','preset.json','movie.webm','strobe.png','start.png','end.png']
scope={'HELD_ARTIFACTS':'still','LIVE_ARTIFACTS':'live'}
s=collections.Counter()
for nr,size,digest in pins['artifacts']:
    p=base/(str(nr)+'.zip')
    assert len(p.read_bytes())==size and sha(p.read_bytes())==digest
    z=zipfile.ZipFile(p);names=z.namelist()
    assert not z.testzip() and len(names)==len(set(names)) and all('..'not in n.split('/')and not n.startswith('/')for n in names)
    src='evidence/teacher/report.json';a=json.loads(z.read(src));mount=json.loads(z.read('evidence/mount.json'))
    assert a['product']==mount['product']==pins['product']==ships['pins']['product']
    assert a['source']==mount['source']==pins['build']and a['runner']==pins['workflow']
    host=a['host'];assert host in ('root','pages')and mount['manifestSha256']==ships['web'][host]['manifest']
    assert mount['base']==a['basePrefix']==('/'if host=='root'else'/PhysForge/')
    out['reports'][nr]=[host,a['part'],sha(z.read(src)),len(a['rows']),a['browser'],a['ffmpeg']]
    for r in a['rows']:
        k=r['id'];assert k in expected and k==r['model']+'/'+r['key']and host not in seen[k]
        assert not r['errors']and r['phase']=='complete'and r['status']in scope
        held=r['status']=='HELD_ARTIFACTS'
        assert r['initial']['held']==held==r['native']['held']==r['ffmpeg']['held']
        assert r['native']['actualNativePlayback']and r['ffmpeg']['codec']=='vp8'
        assert not r['sheet']['error']and not r['sheet']['external']and r['sheet']['marks']>0 and r['texMarks']>0
        assert r['print']['size']==[r['sheet']['w']*6,r['sheet']['h']*6]
        assert all(r[a]['ink']>0 and r[a]['paper']>0 for a in ('print','strobe'))
        packet={}
        def inspect(m):
            n=m['file'];assert n in wanted and n not in packet
            payload=z.read('evidence/teacher/'+k+'/'+n);assert sha(payload)==m['sha256']and len(payload)==m['bytes']>0
            packet[n]=m['sha256']
            if n.endswith('.png'):
                assert payload.startswith(b'\x89PNG\r\n\x1a\n')and payload[-8:-4]==b'IEND'
                dims=list(struct.unpack('>II',payload[16:24]));assert min(dims)>0
                if n=='print6x.png':assert dims==r['print']['size']
                elif n=='strobe.png':assert dims==r['strobe']['size']
                else:assert dims==[m['width'],m['height']]
            if n=='diagram.svg':
                root=ET.fromstring(payload);assert root.tag.rsplit('}',1)[-1]=='svg'and len(list(root.iter()))>1
                assert not any(e.tag.rsplit('}',1)[-1]=='script'for e in root.iter())
            if n=='tikz.tex':assert b'\\begin{tikzpicture}' in payload and b'\\end{tikzpicture}'in payload
            if n=='preset.json':
                o=json.loads(payload);assert o['modelId']==r['model']and o['schemaVersion']=='2.0'
                assert len(o['params'])==r['paramCount'] and len(o['visibleLayers'])==r['layerCount']
            if n=='movie.webm':assert payload[:4]==b'\x1aE\xdf\xa3' and b'webm' in payload[:128]
            return len(payload)
        assert len(r['objects'])==6 and len(r['sourceFrames'])==2
        s['objectBytes']+=sum(inspect(m)for m in r['objects'])
        s['frameBytes']+=sum(inspect(m)for m in r['sourceFrames'])
        assert set(packet)==set(wanted)
        v=r['native']['frames'];f=r['ffmpeg']['frames'];tm=r['samples']
        assert len(f)==r['ffmpeg']['count']>=2 and len(v)>=2 and len(set(f))==r['ffmpeg']['distinct']
        assert all(len(x)==64 and int(x,16)>=0 for x in f)
        assert all(x['presented']<y['presented']and x['mediaTime']<=y['mediaTime']for x,y in zip(v,v[1:]))
        assert all(math.isfinite(t)for t in tm) and all(x<y for x,y in zip(tm,tm[1:]))
        if held:assert tm==[0]and r['paperAfter']==0
        else:assert len(tm)>1 and tm[-1]>0 and r['paperAfter']>0 and packet['start.png']!=packet['end.png']
        s['browser']+=len(v);s['decoded']+=len(f);s[scope[r['status']]]+=1
        oldPacket=old['clips'][k][host];z0=fetch(oldPacket[0]);assert oldPacket[2]==r['status']
        tab={n:sha(z0.read('evidence/teacher/'+k+'/'+n)) for n in wanted}
        assert seal(tab)==oldPacket[-1]
        for n in (*wanted[:4],'start.png'):
            assert tab[n]==packet[n]
            s['unchangedInitialAndPaper']+=1
        seen[k][host]=packet
        out['clips'].setdefault(k,{})[host]=[nr,a['part'],r['status'],len(v),len(f),len(tm),seal(packet)]
assert len(out['reports'])==2 and set(seen)==expected
pairs=collections.Counter()
for k,z in seen.items():
    assert set(z)=={'root','pages'} and out['clips'][k]['root'][2]==out['clips'][k]['pages'][2]
    for n in wanted:
        if z['root'][n]==z['pages'][n]:pairs[n]+=1
        elif n in wanted[:4]:raise AssertionError([k,n])
for k in wanted:pairs[k]+=0
out['summary']=dict(s,objects=len(seen)*12,sourceFrames=len(seen)*4,paired=dict(pairs))
out['differentSets']={'playableHeld':sorted(k for k in bc['playable']if k in seen and out['clips'][k]['root'][2]=='HELD_ARTIFACTS'),
    'permittedLive':sorted(k for k in seen if k not in bc['whole']and out['clips'][k]['root'][2]=='LIVE_ARTIFACTS')}
print(json.dumps(out,sort_keys=True))
