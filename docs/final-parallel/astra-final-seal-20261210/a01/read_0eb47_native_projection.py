# Public evidence reader. Use only a downloaded GitHub ZIP and the digest in the accompanying per-ID receipt.
import sys,json,zipfile,hashlib,io,re,collections
from PIL import Image
H=lambda b:hashlib.sha256(b).hexdigest()
a=open(sys.argv[1],'rb').read()
assert 'sha256:'+H(a)==sys.argv[2]
digest="sha256:"+H(a)
z=zipfile.ZipFile(io.BytesIO(a));names=z.namelist()
r=z.read("report.json");x=json.loads(r)
assert x['failed']==0 and x['noConnection']['hits']==1 and 'ERR_INTERNET_DISCONNECTED' in x['noConnection']['problem'] and len(x['networkProof'])==14*len(x['rows']) and all(t['afterCdpOfflineReportedOnline']==False for t in x['networkProof'])
n=0
for f in names:
 if f.endswith('.png'):
  assert f[:-4]==H(z.read(f));n+=1
for row in x['rows']:
 assert len(row['cells'])==14
 for c in row['cells']:
  assert c['priorPilotPixelsAndState'] and c['status'] and c['proposed']['status']
  for state in c['proposed']['states'].values():
   assert state['stable'] and state['stage']+'.png' in names and state['snapshot']+'.png' in names
s={'originals':n,'sha256':H(r),'zip':digest,'product':x['product'],'runner':x['runner'],'prev':x.get("previousReportSHA"),'negative':x.get('negativeControl'),'control':x.get('noConnection'),'observations':len(x.get('networkProof',[])),'offline':sum(q['afterCdpOfflineReportedOnline']==False for q in x.get("networkProof",[])),'key':[],'negatives':x.get('failed')}
for y in x['rows']:
 q={'id':y['id'],'files':y['files'],'cells':len(y['cells']),'failed':[],'strict':0,'oldDifferences':[],'minWorld':None,'minArea':None,'minText':None,'toggled':0}
 for c in y['cells']:
  w=c['W'];p=c['palette'];a,b=c['before'],c['proposed'];m=b['states'].get('studio',{});n=b['states'].get('projected',{});code=c.get('status','RED')
  if c.get('failure'):
   q['failed'].append([w,p,(a.get('failure') or b.get('failure') or c['failure']).split('    at ')[0][:350]])
  if code.startswith('MATCHES'):q['oldDifferences'].append([w,p,c['withinOriginal']['stageExact'],c['withinOriginal']['fullExact']])
  if code.startswith('MEASURED'):q['strict']+=1
  if w>=900 and m and n:
   if n['big'] and n['projected'] and n['offline']:q['toggled']+=1
   ar=n['box'][2]*n['box'][3]/(m['box'][2]*m['box'][3]);q['minArea']=min(q['minArea'] or ar,ar)
   tr=min(n['title']/m['title'],n['button']/m['button']);q['minText']=min(q['minText'] or tr,tr)
   for k,v in m['vps'].items():
    if k in n['vps'] and v[3]>0:
     wr=n['vps'][k][3]/v[3];q['minWorld']=min(q['minWorld'] or wr,wr)
  if b.get('step'):q['step']=b['step']['enabled'];q['reloaded']='coldReload' in b['states']
 s['key'].append(q)
print(json.dumps(s))
