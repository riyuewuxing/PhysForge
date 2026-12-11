from PIL import Image
from pathlib import Path
import hashlib,json,io
out=Path('evidence/gold');src=Path('baseline/gold');fn={'reference':src/'B2-reference.png','before':src/'B2-matched.png','trial':out/'B2-matched.png'}
def profile(b):
 im=Image.open(io.BytesIO(b)).convert('RGB');assert im.size==(1024,571);px=im.load()
 def ok(x,y):
  r,g,b=px[x,y];return r>126 and r-g>28 and r-b>27
 x=max(range(205,275),key=lambda x:sum(ok(x,y) for y in range(150,253))); rows=[]
 for y in range(150,253):
  spans=[x-i for i in range(x-35,x+1) if ok(i,y)];rows.append([y,max(spans,default=0),sum(i>=5 for i in spans)])
 return {'wireX':x,'maxVisibleSeparation':max(q[1] for q in rows),'nativeArrowInkOutsideCore':sum(q[2] for q in rows),'rows':rows,'nativeSha':hashlib.sha256(b).hexdigest()}
m={k:profile(v.read_bytes()) for k,v in fn.items()};old=json.loads((src/'result.json').read_text());new=json.loads((out/'result.json').read_text());o=next(r for r in old['rows'] if r['id']=='B2');n=new['rows'][0];assert n['id']=='B2' and n['rendered'] and o['clock']==n['clock'] and o['inputActions']==n['inputActions'] and o['panelReadouts']==n['panelReadouts'] and n['nonlinearKCL']['observed'];assert m['reference']['maxVisibleSeparation']==15 and m['before']['maxVisibleSeparation']==1 and m['before']['nativeSha']=='9540bb042cb7ee56fe9d56810135b0e6c94233586ff47c2dfcc6631bac4bc7db'
m['judgment']='Unchanged ideal voltmeter path has no flow arrows; only a graphical cue next to conductors. Technical foreground-mask quantification is not a whole reference approval.'
(out/'signed-arrow-score.json').write_text(json.dumps(m,indent=2)+'\n');ims=[Image.open(v).convert('RGB') for v in fn.values()];can=Image.new('RGB',(1024,571*3+12),'#475569')
for i,im in enumerate(ims):can.paste(im,(0,i*577))
can.save(out/'B2-reference-before-trial.png');assert abs(m['reference']['wireX']-m['before']['wireX'])<=10 and abs(m['trial']['wireX']-m['before']['wireX'])<=1 and abs(m['trial']['maxVisibleSeparation']-15)<abs(m['before']['maxVisibleSeparation']-15) and m['trial']['nativeArrowInkOutsideCore']>=16
