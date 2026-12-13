#!/usr/bin/env python3
"""Read only verified authorized PNGs. Never rewrite screenshots or run the app."""
import sys, io, hashlib, zipfile, json, collections
from pathlib import Path
import numpy as np
from PIL import Image

PINS={
  "16670880662": [
    "fpEnd",
    49100969274,
    "459e3189b255b92a3688a7d22a927f465260d08c",
    "2577ab8d8476e9d2e28c17c63f34cfa71434c1a4",
    "9fc0228d09edae8ebee97abfc1fd1c7c80f04803",
    "515becdb27fc76abf1c94a43c2c1ab44270994dba1655557ff1cf5a5154038c5"
  ],
  "16670747151": [
    "fpEnd",
    49100969274,
    "459e3189b255b92a3688a7d22a927f465260d08c",
    "2577ab8d8476e9d2e28c17c63f34cfa71434c1a4",
    "9fc0228d09edae8ebee97abfc1fd1c7c80f04803",
    "f5ede6a908268830acf27ccd9bfbb7c1775c69aa79f444dfeb9c32088dfc8150"
  ],
  "16671255208": [
    "fpEnd",
    49100969274,
    "459e3189b255b92a3688a7d22a927f465260d08c",
    "2577ab8d8476e9d2e28c17c63f34cfa71434c1a4",
    "9fc0228d09edae8ebee97abfc1fd1c7c80f04803",
    "6bd387f982134f79de35c842d157fa0320b0f4659424616198b0a9bf21c93901"
  ],
  "16670484362": [
    "fpEnd",
    49100969274,
    "459e3189b255b92a3688a7d22a927f465260d08c",
    "2577ab8d8476e9d2e28c17c63f34cfa71434c1a4",
    "9fc0228d09edae8ebee97abfc1fd1c7c80f04803",
    "c45d3285da40fc2dbaad14d50734768a57f4238383538df641f3778a98612c37"
  ],
  "16670548379": [
    "slabEnd",
    49101568715,
    "39bd92689f71d17314b37f729534f0d035743c19",
    "ab5ffe4dc0e3265323c84117b2a833563e3239c0",
    "dced19b9e5da29dda8fda5b8b4cf30eb2d828784",
    "ccc90f4b6c87312cdfb6d2f6558dc3c706af727ab8907884f259334896506104"
  ],
  "16670313984": [
    "slabEnd",
    49101568715,
    "39bd92689f71d17314b37f729534f0d035743c19",
    "ab5ffe4dc0e3265323c84117b2a833563e3239c0",
    "dced19b9e5da29dda8fda5b8b4cf30eb2d828784",
    "28e173345192e2fafb4cd5a6226330e9f7a8e679f4f18f2148637375d7d92783"
  ]
}
def require(flag,issue):
    if not flag: raise ValueError(issue)

def digest(data): return hashlib.sha256(data).hexdigest()

def read(folder):
    sources={}; scope={}; rejected=[]
    for aid,(group,run,runner,build,product,expected) in PINS.items():
        f=folder/(aid+'.zip')
        require(digest(f.read_bytes())==expected,'archive '+aid)
        z=zipfile.ZipFile(f)
        require(len(z.namelist())==len(set(z.namelist())) and z.testzip() is None,'zip')
        data=json.loads(z.read('views.json'))
        require((data['runner'],data['build'],data['product'])==(runner,build,product),'pins')
        h=data['host'];require(h in ('root','pages'),'host')
        sources[aid]=z
        for r in data['rows']:
            if r['issues']:
                require(group=='fpEnd' and r['id']=='builder-optics-ray/parallel-glass-slab','unreviewed failure')
                rejected.append([aid,r['id'],r['width'],r['height']])
                continue
            for phase,item in r['images'].items():
                key=(group,r['id'],r['width'],r['height'],phase)
                require(item['model']+'/'+item['preset']==r['id'] and item['viewport']==[r['width'],r['height']] and item['dpr']==1,'identity')
                require((not r['passive']) or (not item['events'] and phase=='chalkboard-still'),'passive')
                require(item['image'][0]==r['seq']+'-'+phase+'.png','image')
                require(h not in scope.setdefault(key,{}),'dup')
                scope[key][h]=(aid,item)
    return sources,scope,rejected

def compare(source,key,pair):
    group,subject,width,height,phase=key
    require(set(pair)=={'root','pages'},'pair')
    images=[];ids=[];props=[];hashes=[]
    for h in ('root','pages'):
        aid,obj=pair[h];name,size,sig=obj['image'];buf=source[aid].read(name)
        require(len(buf)==size and digest(buf)==sig,'image digest')
        ids.append([aid,name]);hashes.append(sig);images.append(buf)
        props.append({k:v for k,v in obj.items() if k!='image'})
    require(props[0]==props[1],'geometry differs')
    if images[0]==images[1]:return None
    require(not phase.endswith('-show'),'fullscreen no longer exact')
    a,b=[np.asarray(Image.open(io.BytesIO(raw)).convert('RGBA')) for raw in images]
    require(a.shape==b.shape==(height,width,4),'pixel grid')
    y,x=np.nonzero(np.any(a!=b,axis=2))
    info={'key':key,'source':ids,'sha256':hashes,'changed':len(y)}
    if len(y):
        diff=np.abs(a[y,x].astype(int)-b[y,x].astype(int))
        sample=diff.max(axis=1)
        yy,xx=int(y[sample.argmax()]),int(x[sample.argmax()])
        p=props[0];l,t,w,h=p['area'][:4]
        # Decorations lie over some of the stage. Use their actual measured
        # rectangles, not a blanket exclusion of every canvas pixel.
        overlap=np.zeros(len(y),dtype=bool)
        byRegion={}
        for keyName in ('topbar','left-catalog-rail','right-control-panel','stage-tool-dock'):
            if keyName not in p['decor']:continue
            dx,dy,dw,dh,*_=p['decor'][keyName]
            covered=(dx<=x)&(x<dx+dw)&(dy<=y)&(y<dy+dh)
            n=int(np.sum(covered & ~overlap))
            if n:byRegion[keyName]=n
            overlap |= covered
        info.update(outsideHostRects=int(np.sum(~overlap)),byRegion=byRegion)
        info.update(bbox=[int(x.min()),int(y.min()),int(x.max())+1,int(y.max())+1],
                    peak=diff.max(axis=0).tolist(),meanAbsolute=float(diff.mean()),peakExample=[xx,yy,a[yy,xx].tolist(),b[yy,xx].tolist()],
                    inStage=int(np.count_nonzero((l<=x)&(x<l+w)&(t<=y)&(y<t+h))),
                    activeDecoration={name:c for name,(dx,dy,dw,dh,*_) in p['decor'].items()
                                      if (c:=int(np.count_nonzero((dx<=x)&(x<dx+dw)&(dy<=y)&(y<dy+dh))))},
                    levelCounts={str(s):int((sample>=s).sum()) for s in (1,2,5,10,20,50,100)})
    return info

def main(folder):
    sources,scope,red=read(folder)
    rows=[];pairs=collections.Counter()
    for key,pair in sorted(scope.items()):
        pairs[key[0]]+=1
        delta=compare(sources,key,pair)
        if delta is not None:rows.append(delta)
    require(pairs==dict(fpEnd=124,slabEnd=36) and len(red)==4,'paired coverage')
    require(len(rows)==19 and sum(k[4].endswith('-show') for k in scope)==78,'expected earlier observations')
    regions=collections.Counter()
    for row in rows:regions.update(row.get('byRegion',{}))
    total=sum(row['changed'] for row in rows)
    unmasked=sum(row.get('outsideHostRects',0) for row in rows)
    require(sum(regions.values())+unmasked==total,'rectangles')
    return dict(changedPixels=total,pixelsCompared=sum(k[2]*k[3] for k in scope),
        outsideHostRects=unmasked,byRegion=regions,
        maxDeltaRGBA=[max(row['peak'][n] for row in rows if row['changed']) for n in range(4)],
        pairs=pairs,byteExact=len(scope)-len(rows),rgbaExact=len(scope)-sum(r['changed']>0 for r in rows),
        fullscreenExact=78,earlierFailuresNotCounted=red,differences=rows)

if __name__=='__main__':
    print(json.dumps(main(Path(sys.argv[1])),sort_keys=True,indent=2))
