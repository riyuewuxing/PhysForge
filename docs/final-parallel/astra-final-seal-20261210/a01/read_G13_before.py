# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
p='evidence/dots-F02/'
v=json.loads(z.read(p+'report.json'))
assert v['source']=='bfef6edb030a289fb9ea04c032044cbcc78d63d6' and len(v['rows'])==3
before=v['product']=='aa1aed1da134d3dbff4593e2ff74a89614293f93'
assert v['runner']==('d092a35f12cbf2c7c062b12096f8fef2305b4a40' if before else '64c5b0b154175c2a6aeaad76ab5cd537543b48b6')
m=H(z.read('evidence/bound-files.txt'));assert v['base']['manifestSha256']==m
if not before:assert v['product']=='trial:aa1aed1da134d3dbff4593e2ff74a89614293f93:0111806e8abbadffc152a1301fa911a5bcf7edcb'
out={'zip':digest,'report':H(z.read(p+'report.json')),'manifest':m,'base':v['base'],'before':before,'rows':[]}
for t in v['rows']:
 a=t['output'];buf=z.read(p+a['file']);assert H(buf)==a['hash'] and len(buf)==a['bytes'] and Image.open(io.BytesIO(buf)).size==(960,560)
 assert not t['issues'] and not t['errors'] and not t['http'] and t['end']['t']>1.25 and not t.get('failure')
 n,tr={'kinetic-md-300-maxwell':(300,1),'md-400-pollen':(400,1),'md-fast-sample':(200,0)}[t['key']]
 s=sorted(t['end']['gasSpeeds']);assert len(s)==n and s[0]>=0
 tau=math.fsum(x*x for x in s)/n
 maxv=max(3*math.sqrt(tau),1.000001*s[-1])
 D=max(max(abs(i/n+math.exp(-x*x/tau)-1),abs((i+1)/n+math.exp(-x*x/tau)-1)) for i,x in enumerate(s))
 tail=100*math.exp(-maxv*maxv/tau)
 raw=t['draw'];x,y,w,h,_=raw['boxes'][0]
 dots=[r for r in raw['centers']if x<=r[0]<=x+w and y<=r[1]<=y+h];assert len(dots)==12*(n+tr)==t['inside']
 fits=[r[0] for r in raw['pens']if r[0].startswith('D=')]
 assert len(fits)==(12 if before else 1) and len(raw['boxes'])==13*len(fits)
 assert fits[-1]==f'D={D:.3f} · 理论尾部 {tail:.3f}%',(fits[-1],D,tail)
 by=[dots[i:i+n+tr]for i in range(0,len(dots),n+tr)]
 distinct=len({H(json.dumps([r[:3]for r in case]).encode())for case in by})
 assert distinct==12
 if before:assert len(set(fits))>1
 else:
  assert len(fits)==t['indicator']==1 and all(r[3]==1 for r in raw['pens'])
  for i,frame in enumerate(by):
   assert sum(r[4]=='#075985'for r in frame)==n and sum(r[4]=='#a16207'for r in frame)==tr
   assert all(abs(r[3]-(.25+.75*i/11))<1e-5 for r in frame)
 out['rows'].append({'key':t['key'],'t':t['end']['t'],'n':n,'tracer':tr,'dots':len(dots),'states':distinct,'fitLabels':fits,'D':D,'tailPercent':tail,'textDraws':len(raw['pens']),'output':a})
print(json.dumps(out))