"""Read permitted inputs only; no dynamic discovery. Run pre, apply, post on a detached exact copy."""
from pathlib import Path
import hashlib,sys,json
base=Path(sys.argv[1]);mode=sys.argv[2];assert mode in ('before','apply','after')
def oid(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def exact(path,sha):assert oid((base/path).read_bytes())==sha, path
fixed={
 "apps/singlefile-exporter/nativeFamily.mjs": "a870e31b6458071f4245373078695fdbecf4009b",
 "apps/singlefile-exporter/src/SingleFileApp.tsx": "1814ca17ccaf9a27cf1d4b4b06d30324d0977d29",
 "apps/singlefile-exporter/licensed-pupil-projection.mjs": "fc2aef701645684bc14fea392bb7523d3f40d938",
 "apps/singlefile-exporter/wave-pupil-projection.mjs": "8087f5f2d9d5d30b8617bd7641031961d27c4ac8",
 "simulations/em-3d-magnetic-fields/engine.ts": "63abd781e78423ba7d718c91cabe807105805ed5",
 "packages/sim-sdk/src/index.ts": "99133cbaea59f7288de23568b42f09c9d21dc545",
 "simulations/em-3d-magnetic-fields/plugin.ts": "76d7e0060efad4b6b0c74ca9a0846bc1516f0ecd"
}
for path,h in fixed.items():exact(path,h)
export=base/'apps/singlefile-exporter/export.mjs'
old="        '@physforge/target-plugin': pluginEntry"
new="        '@physforge/target-plugin': pluginDirName === 'em-3d-magnetic-fields'\n          ? path.resolve(repoRoot, 'simulations', pluginDirName, 'sideLesson.ts')\n          : pluginEntry"
source=export.read_text()
original=source if mode!='after'else source.replace(new,old)
assert oid(original.encode())=='8e956345c1de20bb1390aa4445e20b1d83211b27'
assert original.count(old)==1 and new not in original
variant=original.replace(old,new)
assert variant.count(new)==1 and original==variant.replace(new,old)
assert source==(variant if mode=='after'else original)
if mode!='before':
    exact('simulations/em-3d-magnetic-fields/sideLesson.ts','9fbf18a4a76acf39a6b8f7eb1d24cd427677bfb9')
assert oid(variant.encode())=='4bd56f007a2130fddc86f84c25bd67384a000368'
assert 'em-3d-magnetic-fields' not in original.split('const MODEL_ALIAS_TO_DIR = {')[1].split('};')[0]
keys=json.loads((Path(__file__).parent/'lesson-routes.json').read_text())['allow']
assert len(keys)==225
changed=[k for k in keys if k.startswith('em-3d-magnetic-fields/')]
assert len(changed)==9 and all(keys[k]['kind']=='whole'for k in changed)
if mode=='apply':export.write_text(variant)
print(json.dumps(dict(mode=mode,baseline=oid(original.encode()),variant=oid(variant.encode()),unalteredEntryCount=len(keys)-len(changed),selectedKeys=changed,fixed=fixed)))
