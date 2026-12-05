import hashlib,json,sys,xml.etree.ElementTree as E
from pathlib import Path

# Usage: python3 readback_e02_print.py R1.svg R3.svg R3-original-report.json
def H(b):return hashlib.sha256(b).hexdigest()
a,b,report=(Path(f).read_bytes() for f in sys.argv[1:4])
assert H(a)=='3eeff2406be7e6bc7c8d7e5c27be0d2a0c6a1036f0b71e45abb444fd0b7fe0b3'
assert H(b)=='e172dd75e7d4b45e40f95c59e9d0c6dbb1a3c3734e8eac29d16a5d2e6fa85685'
r=json.loads(report); s=r['svg']; assert s['sha256']==H(b) and s['pose']['distanceMm']==24 and s['pose']['oilDropEnabled'] is False
p,q=[E.fromstring(x) for x in (a,b)]
tposes=[[n for n in j.findall('{*}text') if n.text=='P 96.0 V'][0] for j in (p,q)]
before,after=[{k:t.get(k) for k in ('x','y','text-anchor')} for t in tposes]
assert before=={'x':'271.25','y':'252.498','text-anchor':'end'}
assert after=={'x':'285.125','y':'252.498','text-anchor':'middle'}
tposes[0].set('x',after['x']);tposes[0].set('text-anchor',after['text-anchor'])
assert E.canonicalize(E.tostring(p,encoding='unicode'))==E.canonicalize(E.tostring(q,encoding='unicode')), 'Only the two legitimate label attributes changed, including equal defs'
definition=[x.attrib for x in q.find('{*}defs').iter() if x.tag.endswith('}line')]
lines=[x.attrib for x in q.findall('{*}line')]
assert len(definition)==1 and len(lines)==7 and len(q.findall('{*}circle'))==1
assert len(s['print']['lines'])==8 and s['print']['lines'][0]==definition[0]
assert s['print']['lines']==s['print']['liveLines'] and s['print']['lines'][1:]==lines
assert s['print']['text']==s['print']['liveText'] and s['print']['valid'] is True
arrows=[x for x in lines if x.get('marker-end')]
assert len(arrows)==5 and all(x['x1']==x['x2'] and float(x['y1'])<float(x['y2']) for x in arrows)
x0,y0,x1,y1=s['print']['bbox'];p0,p1=map(float,[arrows[0]['x1'],arrows[1]['x1']]);c=q.find('{*}circle')
gaps=[x0-p0,p1-x1,float(c.get('cy'))-float(c.get('r'))-y1]
assert min(gaps)>12 and float(arrows[0]['y1']) < y0 < y1 < float(arrows[0]['y2'])
print(json.dumps(dict(oldRawSha256=H(a),newRawSha256=H(b),candidateNativeReportSha256=H(report),
 meaning='R3 raw workflow remains RED because its historical runner compared 8 descendant line nodes to 7 visible direct-child physical nodes. Here is independent archived exact readback, no rendering or deployment.',before=before,after=after,
 bbox=s['print']['bbox'],verifiedClearancesSvgViewBoxPx=gaps,viewBox=q.get('viewBox'),dot=c.attrib,arrows=arrows,definitionLine=definition[0],
 nativeRawEqualsPreview=True,completeCanonicalXmlAfterTwoAttributeTransplant=True,recordedRun=47433185004),ensure_ascii=False,separators=(',',':')))
