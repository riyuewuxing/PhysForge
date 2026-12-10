#!/usr/bin/env python3
"""Local-to-runner scene camera presentation trial ONLY: no engine/field, units, display sampling or quality mutations."""
import argparse, hashlib, pathlib, subprocess
p=argparse.ArgumentParser();p.add_argument('mode',choices=['control','left','framed']);a=p.parse_args()
f=pathlib.Path('apps/web/src/stage/ThreeStage.tsx');s=f.read_text()
def one(x,y):
 global s
 assert s.count(x)==1, x[:85]
 s=s.replace(x,y)
if a.mode in ('left','framed'):
 one('new THREE.Spherical(distance,1.45,.55)','new THREE.Spherical(distance,1.45,-.50)')
if a.mode=='framed':
 one('hero&&trial===heroFrame?{padding:52,minFill:.96}', 'hero&&trial===heroFrame?{padding:94,minFill:.96}')
 one('bottom:dock?Math.min(rh-24,dock.top):bottom};','bottom:dock?Math.min(rh-24,dock.top-Math.round(.035*rh)):bottom};')
if a.mode!='control': f.write_text(s)
print(a.mode,hashlib.sha256(f.read_bytes()).hexdigest())
