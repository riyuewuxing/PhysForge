# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
other=open(sys.argv[3],'rb').read();assert 'sha256:'+H(other)==sys.argv[4];zo=zipfile.ZipFile(io.BytesIO(other))
oldsrc='ed376ee05dfa88e71c762c6ddf31614f363e9023';newsrc='b258003f5ab8a807541954ae2c94a65851008713';product='a470090f35bae03489b31b2710eb833c3225fd22'
approve=["minkowski-lorentz-twins","hall-electron-vs-hole","flowmeter-open-circuit","bohr-balmer-ensemble-vs-single","bohr-photon-vs-electron-excitation","half-life-mc-ensemble"];sizes={"minkowski-lorentz-twins":[1120,655],"hall-electron-vs-hole":[580,510],"flowmeter-open-circuit":[580,510],"bohr-balmer-ensemble-vs-single":[1280,1440],"bohr-photon-vs-electron-excitation":[1280,1440],"half-life-mc-ensemble":[580,440]}
rows=[];proof=[];manifest={"root-dist/":"37a976cf26ddad55a6b6adeefc657fc9da1d2957bceca31e59b2e7f52f27c3ed","pages-dist/":"33cb858505063c0c9d2339054bf4d1f59cdb27a9471078b40e5229eb95fb0dbc"}
for earlier,arc in [(True,zo),(False,z)]:
 fn=next(t for t in arc.namelist()if t.endswith('/report.json'));base=fn[:-11];v=json.loads(arc.read(fn));report=H(arc.read(fn));pack=v['pack'];origin=v['base']
 if earlier: primary=[pack,origin]
 assert [pack,origin]==primary
 second='evidence/earlier-'+origin+'-'+pack+'.json' if earlier else base+'second-decode.json'
 u=json.loads(z.read(second));assert u['base']==origin and u['pack']==pack and u['prior']==earlier
 assert u['source']==newsrc and u['nativeReport']==report and u['product']==v['product']==product
 assert v['source']==u['nativeSource']==(oldsrc if earlier else newsrc)
 files=arc.read('evidence/bound-files.txt');assert len(files.splitlines())==648 and H(files)==manifest[origin+'-dist/']
 remain=approve[:3] if pack=='events'else approve[3:]
 expected=[k for k in remain if (k in [approve[0],*approve[3:5]])==earlier]
 assert [r['key']for r in v['rows']]==(remain if earlier else expected)
 v['rows']=[t for t in v['rows']if t['status']=='PASS']
 assert [t['key']for t in v['rows']]==[t['key']for t in u['rows']]==expected
 proof.append(dict(earlier=earlier,source=u['nativeSource'],report=report,decode=H(z.read(second)),manifest=H(files)))
 for real,oracle in zip(v['rows'],u['rows']):
  k=real['key'];assert k==oracle['key'] and real['status']=='PASS' and not real['errors']
  assert len(real['objects'])==6 and {t['format']for t in real['objects']}=={'scene','svg','print6x','strobe','tikz','webm'}
  for t in real['objects']+real['sourceFrames']:
   b=arc.read(base+t['file']);assert H(b)==t['sha256'] and len(b)==t.get('bytes',len(b))
   if t['file'].endswith('.png'):
    a=Image.open(io.BytesIO(b));assert a.width>96 and a.height>56 and any(hi>lo for lo,hi in a.convert('RGB').getextrema())
  m=real['actualPlayback'];fs=m['frames'];clock=real['recordedClock'];t=fs[-1]['mediaTime']-fs[0]['mediaTime'];assert m['actualNativePlayback'] and len(fs)>=2 and t>0
  assert oracle['inputClock']==clock and oracle['held']==m['held']==(k!='half-life-mc-ensemble') and oracle['decoded']==len(oracle['frameSha256'])>=2
  assert oracle['unique']==len(set(oracle['frameSha256'])) and oracle['rawWebM']==next(r for r in real['objects'] if r['format']=='webm')
  if m['held']:assert clock==[0,0] and real['start']==0 and max(y['sourceRGB']for y in fs)<10 and max(y['firstRGB']for y in fs)<2 and t>.5 and oracle['maxMeanDiff']<2
  else:assert clock[1]>clock[0] and oracle['unique']>1 and oracle['maxMeanDiff']>0 and real['sourceFrames'][0]['sha256']!=real['sourceFrames'][-1]['sha256']
  sheet=real['worksheet'];assert [sheet['w'],sheet['h']]==sizes[k] and not sheet['error'] and sheet['lines']>0 
  if not earlier:
   assert sheet['viewBox']==('0 0 %s %s'%tuple(sizes[k])) and sheet['w']*sheet['h']>=600*400
  rows.append(dict(prior=earlier,worksheet=sheet,key=k,id=real['model']+'/'+k,params=real['params'],mode=real['mode'],times=clock,held=m['held'],objects=real['objects'],sources=real['sourceFrames'],presented=len(fs),duration=t,decoded=oracle['decoded'],unique=oracle['unique'],delta=oracle['maxMeanDiff'],command=oracle['command'],strobe=real['strobePixels'],print6x=real['printPixels']))
 
assert [r['key']for r in rows]==remain
print(json.dumps(dict(product=product,source=newsrc,pack=pack,origin=origin,zip=digest,previous='sha256:'+H(other),proof=proof,rows=rows)))
