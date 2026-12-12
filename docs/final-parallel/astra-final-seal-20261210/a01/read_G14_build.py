# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
P='5adb39b537ffa53d6c87fdb82dae1dcdc4980467';S='c207bb7519453eafcab1db581be1882d5c1ea795'
base='p03-closure-build/'
def read(n):return z.read(base+n)
def js(n):return json.loads(read(n+'.json'))
controls=js('separate-original-and-current-B4-gates')
assert controls['product']==P and controls['source']==S and controls['immutableHistoricalCanonical']['exit']==1 and b'pin changed' in read('canonical-B4-diagnostic.txt')
u=controls['currentCompanion'];assert len(u['sameTwo'])==2 and len(u['additionalFour'])==4
for f in u['sameTwo']+u['additionalFour']:
 b=z.read(f['file'].removeprefix('artifacts/'));assert H(b)==f['sha256']and len(b)==f['bytes']<2500000
manifests={m:js(m)for m in ['root','pages']};pins={"deflection-capacitor-tube":["b7cfac31b026240ab389195a26f458da483de04f697cd58557f8ebebb4bffbc0","f8ddf64069077d15722eb61acb3f418520433893d77a812db69155445c44f6da",2211825],"deflection-negative-charge":["32ad41519f2ece45a309d33407f8f13048077d28b0a47f9d881b51bc8f9e1650","a40752c762955aa9d4cb865653cdef090ae3f275eca92d13f78ed5b53632610d",2211826],"deflection-neutral":["5c628a703d8d4dc8c3afe652040b5d9ba3a0b6fe24a1223a9ea023f24956315d","1702daae8d327e189c69fb98e08a9bc9722e445ff056c8e63275a08d6216c1f6",2211818],"deflection-plate-contact":["76e92209acea8129f66f7ba329a766cd88858eaf39f99a2a11182e4c6120ce56","98f45f5e60f3292ba6640f1b5959e0d14effd0c31e32c8cd7945370ea5365e82",2211824],"dipole-opposite-charges":["5155c976efd911a50373c50911c8584ee607be0d13c864e9af0f80b1752706e6","4cc7ed2bbf8433cc8994c046c2e0ce6d391c4b308b01f4928469cdf42ee67fe3",2211823],"equal-same-sign-charges":["50e6060c3e208180da2853edb9e7996552457c704eef674e2377ae5420987767","11d2395e31705e28a90d20f3156312926b6e85a2b0c0f4733d5d05d0a1f38076",2211823],"uniform-equal-potential":["55f22bbfa99df604f12e3a681aa0aa255c2f0453572503731f812bec8298e1ab","ece71f7f68a713158e516a0b310c21c30160838047b15726f5162deb3425e764",2211823],"uniform-reordered-potential":["24c1af29b443be0ec0ebf25b7e899cf6c4a72d8a1e4f115c57d6a174fd7b8b1e","901f72c44714a018f2291ebfff67ad6794f2bae03cae94a60cbf99a564e9207e",2211827],"uniform-three-point-trisection":["b45bc1ca64fcfb0a1a57c5e8bf91227737c6e2df989526e0ef5c39a15ca78799","ff59dfdefd5f2948006b98740b735f3905920b1954971f98ba6fec42420a88dd",2211830]}
for m,v in manifests.items():
 assert v['product']==P and v['source']==S and v['count']==648 and v['gzip']<350000
 assert v['manifestSha256']==H(read(m+'.SHA256SUMS'))=={"root":"b246d017de438e41755880e512ba24c5e8f2d4608eeb54b7a838dd4807485ab9","pages":"e00f20ee9261a12773c900d143452297f15f67aaf2c43ed2609866ddef8b38a5"}[m]
native={}
for line in read('native.SHA256SUMS').decode().strip().splitlines():
 h,f=line.split('  ');k=f.split('--')[-1].removesuffix('.html');data=read('offline/'+f)
 assert H(data)==h==pins[k][1] and len(data)==pins[k][2]<2500000 and k not in native
 native[k]=h
assert len(native)==len(pins)==9
anchors=read('singlefiles.sha256').decode();assert anchors=="fca5fa629fa2b4529edde5414a2698f9960d1e5b40a48ac195c6eccf69c58336  b2-divider-candidate.html\na3c172f3618c67ea0324307b35898563456dd1c4da45c6d20aa2e3d8dccf210a  em-3d-magnetic-fields--finite-solenoid-3d.html\n"
for t in anchors.strip().splitlines():
 h,f=t.split('  ');assert H(read(f))==h and len(read(f))<2500000
e=js('electric');assert e['success']and len(e['testResults'])==6 and e['numPassedTests']==44
tests=[]
for f in e['testResults']:
 a=f['assertionResults'];assert a and all(y['status']=='passed'for y in a)
 tests.append([f['name'].split('/')[-1],len(a)])
assert sorted(tests)==sorted([["direct-manipulation.test.ts",5],["engine.test.ts",13],["live-equipotential.test.ts",5],["native-worksheet.test.ts",9],["oppositeDipolePresentation.test.ts",9],["potentialProfile.test.ts",3]])
diff=H(z.read(next(n for n in names if n.endswith('fixture-only-registry.diff'))));assert diff=='9a087dfa5904360f568b59eda66e0591e55b1d6a04f2210e27e7340cf0c1778f'
print(json.dumps(dict(native=native,controls=controls,anchors=anchors,manifests=manifests,tests=tests,diff=diff,zip=digest)))
