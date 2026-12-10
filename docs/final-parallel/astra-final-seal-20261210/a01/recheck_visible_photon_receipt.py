#!/usr/bin/env python3
"""Read only the four authorized visible-light stock records in the genuine origin archive; no model is instantiated."""
import sys,pathlib,io,json,hashlib,zipfile
b=pathlib.Path(sys.argv[1]).read_bytes();assert hashlib.sha256(b).hexdigest()=="8eb9b49b4032f7f915b602218f2448c0a1e43cd77976e1bdadeb76d5b53f7d89";z=zipfile.ZipFile(io.BytesIO(b))
d=json.loads(z.read('p01-n01-final-key-visible/report.json'));safe={'photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright'}
assert {(x['preset'],x['host']) for x in d['rows']}=={(k,h) for k in safe for h in ['web','file']} and len(d['rows'])==8 and not d['errors'] and not d['external']
P='p01-n01-final-key-visible/';rows=[];hc=6.62607015e-34*299792458/1.602176634e-19*1e9
for f in d['exports']:
 assert f['file'].split('.html')[0] in safe;b=z.read(P+f['file']);assert len(b)==f['bytes'] and hashlib.sha256(b).hexdigest()==f['sha256']
for x in d['rows']:
 q=x['fixedClassroomPhysics'];k=x['preset'];assert q['wavelengthNm'] in [405,650];ph=hc/q['wavelengthNm'];ex=ph-q['workFunction']
 assert abs(q['photonEv']-ph)<1e-12 and abs(q['excessEv']-ex)<1e-12
 assert x['width']==390 and x['height']==640 and x['title']['fullTextVisible'] and not x['errors']
 for f in x['screenshots']:b=z.read(P+f['file']);assert len(b)==f['bytes'] and hashlib.sha256(b).hexdigest()==f['sha256']
 if k in ('photoelectric-sodium-violet','photoelectric-same-frequency-bright'):
  assert q['emitting'] and q['stoppingDefined']==1 and abs(q['stoppingVoltageV']-ex)<1e-12 and abs(q['maxKineticEv']-ex)<1e-12 and q['currentMa']>0
 else:
  assert not q['emitting'] and q['stoppingDefined']==0 and q['currentMa']==0 and 'stoppingVoltageV' not in q
  if k=='photoelectric-shutter-closed':assert q['intensityRel']==0 and ex>0
  if k=='photoelectric-red-below-cutoff':assert q['intensityRel']>0 and ex<0
 groups=x['groups'];assert groups
 for g in groups.values():assert g['nativeFieldHit'] and all(v['visible'] for v in g['fullNativeLabels']) and g['keyboardSpace']['afterTenRafClock']==0 and any(len(e)>2 and e[2] for e in g['keyboardSpace']['trustedNative'])
 rows.append({'key':k,'host':x['host'],'visibleNm':q['wavelengthNm'],'hvEv':ph,'workFunctionEv':q['workFunction'],'maxPossibleExcessEv':ex,'detectedEmission':q['emitting'],'stoppingDefined':q['stoppingDefined'],'currentMa':q['currentMa'],'actualEditorIDs':list(groups),'originalScreens':x['screenshots']})
print(json.dumps({'product':d['productCommit'],'source':d['validationSource'],'reportSha':hashlib.sha256(z.read(P+'report.json')).hexdigest(),'exports':d['exports'],'rows':rows,'scope':'Only four authored visible-wavelength classroom states and genuine owner/editor access; no other configurations and no control values changed. Absolute current law not inferred.'}))
