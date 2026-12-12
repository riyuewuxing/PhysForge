# Public evidence reader. Use only a downloaded GitHub ZIP and the digest in the accompanying per-ID receipt.
import sys,json,zipfile,hashlib,io
from PIL import Image
H=lambda b:hashlib.sha256(b).hexdigest()
a=open(sys.argv[1],'rb').read()
assert 'sha256:'+H(a)==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(a));names=z.namelist()
r=z.read('report.json');v=json.loads(r)
assert len(v['rows'])==len(set((u['key'],u['theme'])for u in v['rows']))==8
assert H(z.read('bound-files.txt'))==v['base']=='490ab9cfdeba0f664c43f59bf8ab205461407ea1a663e19f376e45c1be850a42'
assert v['source']=='f7e4dd0d4918da864b2a57719752b30c9520a86d' and v['product']=='17b0c09c1610bca7b16f235eda2d0328c482bc82'
import math
out={'source':v['source'],'product':v['product'],'base':v['base'],'width':v['W'],'report':H(r),'rows':[]}
def oracle(u):
 p=u['molesN'];a=u['tColdK'];b=u['tHotK'];g=u['rectPressureRatio'];x=u['compressionRatioV2OverV1'];nR=p*8.31446261815324
 assert u['t']==u['outerTime']==0
 if u['mode']=='cycle-carnot' and b<=a:
  assert not u['cycle']['segments'] and not u.get('cycleValid') and 'efficiencyPct' not in u and 'sumWJ' not in u
  return {'hot':b,'cold':a,'valid':False}
 assert len(u['cycle']['segments'])==4 and u['cycleValid']==1
 P=u['cycle']['segments']
 du=[q['duJ']for q in P];W=[q['wJ'] for q in P];Q=[q['qJ']for q in P]
 if u['mode']=='cycle-carnot':
  expQ=[nR*b*math.log(x),0,-nR*a*math.log(x),0];expU=[0,1.5*nR*(a-b),0,1.5*nR*(b-a)]
 else:
  expQ=[1.5*nR*a*(g-1),2.5*nR*a*g*(x-1),1.5*nR*a*x*(1-g),2.5*nR*a*(1-x)]
  expU=[k*(1 if i%2==0 else .6) for i,k in enumerate(expQ)]
 expW=[q-d for q,d in zip(expQ,expU)]
 D=max(abs(o-e) for s,t in [(Q,expQ),(du,expU),(W,expW)] for o,e in zip(s,t)); assert D<1e-8,(Q,expQ,W,expW,du,expU)
 eta=sum(expW)/sum(z for z in expQ if z>0)*100;assert abs(eta-u['efficiencyPct'])<1e-8
 return dict(valid=True,work=u['sumWJ'],T=[a,b],eta=eta,maxSegmentError=D,n=p)
for q in v['rows']:
 assert q['status']=='PRESENTED_AND_RESTORED_SCIENCE' and not q['errors'] and q['reloaded']
 for t in q['images']:
  a=z.read(t['name']);assert len(a)==t['bytes'] and H(a)==t['sha256'] and Image.open(io.BytesIO(a)).size==(v['W'],v['H'])
 out['rows'].append(dict(key=q['key'],theme=q['theme'],initial=oracle(q['initial']),edited=[(t['target'],oracle(t['updated']))for t in q['revisions']],images=q['images'],trigger=q['under'],reloaded=q['reloaded']))
print(json.dumps(out))
