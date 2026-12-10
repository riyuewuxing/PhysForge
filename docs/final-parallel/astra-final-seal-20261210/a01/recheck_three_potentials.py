#!/usr/bin/env python3
"""Read the original public artifact supplied by path. No simulation or network access."""
import json, hashlib, zipfile,io,pathlib,sys
raw=pathlib.Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(raw).hexdigest()=="12732683359d526c02bf963ce5c140b9e831d60b58f114925f3c70c7f0dc47b4"
z=zipfile.ZipFile(io.BytesIO(raw))
d=json.loads(z.read('p01-rational/browser.json'));keys={'equal-same-sign-charges','uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential'};rows=[r for r in d['rows'] if r['model']=='em-electrostatic-field' and r['preset'] in keys];assert len(rows)==8
out=[]
for r in rows:
 k=r['preset'];assert r['status']=='PASS_SCOPED' and r['start']==r['restored'];assert len(r['trace'])==4 and all(a['trusted'] for a in r['trace'])
 assert all(not r[u]['stepMismatch'] and r[u]['valid'] for u in ('initial','adjusted','back'));assert r['initial']==r['back']
 images=[q for q in d['images'] if k in q['file'] and (r['host']+'-') in q['file']]
 assert len(images)==1
 for q in images:
  b=z.read('p01-rational/'+q['file'].split('/')[-1]);assert len(b)==q['bytes'] and hashlib.sha256(b).hexdigest()==q['sha256']
 a={'host':r['host'],'key':k,'control':r['key'],'values':[r[u]['value'] for u in ['initial','adjusted','back']],'nativeTrustedEvents':4,'image':images[0]}
 if k=='equal-same-sign-charges':
  assert [r[u]['vy'] for u in ['start','changed','restored']]==[-.3,-.2,-.3];a['scope']='Reversible initial velocity control only; no point-charge field or conservation proof in this row.'
 else:
  va,vb,vc={'uniform-three-point-trisection':(0,4,12),'uniform-reordered-potential':(4,12,0),'uniform-equal-potential':(4,4,4)}[k]
  ex,ey=r['start']['Ex'],r['start']['Ey'];assert all((r[h]['Ex'],r[h]['Ey'])==(ex,ey) for h in ['changed','restored'])
  re1=(vb-va)+ex*(.2+1.4)+ey*(1.1+.9);re2=(vc-va)+ex*(1.5+1.4)+ey*(-.7+.9);assert abs(re1)<1e-10 and abs(re2)<1e-10
  assert [r[u]['chargeRatio'] for u in ['start','changed','restored']]==[.3,.4,.3]
  a['independent']={'pointVoltages':[va,vb,vc],'renderedField':[ex,ey],'deltaPhiPlusFieldDotDisplacement':[re1,re2],'probeChargeIndependent':True}
 out.append(a)
print(json.dumps({'scientificDomain':'Three noncollinear equipotential-point cases only; one separate reversible input','base':d['source'],'overlay':d['overlay'],'source':d['probe'],'reportSha256':hashlib.sha256(z.read('p01-rational/browser.json')).hexdigest(),'runAggregate':'failure','nonE01ErrorCount':len(d['errors']),'rows':out}))
