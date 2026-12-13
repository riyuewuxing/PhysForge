#!/usr/bin/env python3
"""CPU counters in 8 matched E10 workbench arms. Folder may contain raw ZIPs or the preserved owner bundle."""
import io,json,sys,hashlib,zipfile
from pathlib import Path
assert __debug__
D=Path(sys.argv[1]);sha=lambda b:hashlib.sha256(b).hexdigest()
P=json.loads(Path(sys.argv[2]).read_bytes()); rows={}
for it in P['records']:
 if it['run']!=49092520961:continue
 n=str(it['artifact'])+'.zip';raw=(D/n).read_bytes() if (D/n).is_file() else zipfile.ZipFile(D/P['filename']).read(n)
 assert sha(raw)==it['sha256']
 z=zipfile.ZipFile(io.BytesIO(raw));assert z.testzip() is None
 for file in z.namelist():
  if not file.startswith('p03-cadence-') or not file.endswith('/report.json'):continue
  b=z.read(file);q=json.loads(b);r=q['rows'][0]; tel=r['rendererTelemetry'];data=r['data'];a=data['gl0'];c=data['gl1']
  assert it['source']==q['src'] and q['status']=='MEASURED' and not r['external'] and not r['errors']
  assert q['product']==('cff06538a05155ea2e8f03d49f99ac414bf0af12' if 'candidate' in file else 'a4ba13aa0e565b46b6ed5fdc942627d85a3de003')
  assert r['browserTrace']['fieldLineCount']=='33' and r['browserTrace']['conductorCount']=='10'
  assert data['samples']==181 and tel['dpr']==1 and data['distinctSubmittedPhysicalFrames']==180
  assert not tel['timerExtensionOffered'] and 'SwiftShader' in data['gpuRenderer']
  rows[q['g']]=dict(id=it['artifact'],reportSHA256=sha(b),telemetry=tel,
    cdpDelta={k:r['countersAfter'][k]-r['countersBefore'][k] for k in ('ScriptDuration','TaskDuration','LayoutDuration','ThreadTime','ProcessTime','JSHeapUsedSize','Nodes')},glDelta={k:c[k]-a[k] for k in a},browser=q['browser'])
assert len(rows)==8
print(json.dumps(rows,sort_keys=True))