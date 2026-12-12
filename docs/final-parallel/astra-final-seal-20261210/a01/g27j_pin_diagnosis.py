# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
base='p03-closure-build/'
school=lambda p: {s.split('  ')[1]:s.split('  ')[0] for s in z.read(base+p).decode().strip().splitlines()}
was=school('school.expected');now=school('school.SHA256SUMS')
assert was=={"misconception-lorentz-work.html":"b6aa16295b077479f2c87da36b7267717411cf5cf049f510ce1911866a9f7236","crt-plate-contact.html":"1049347c3e1d00aa2a0d8644a157ff8a5897feb780fe67d34c171817d744bbb3","crt-screen-miss.html":"1388a0909ad1e7a5cedb967a16dee573cb59f122630727cc0ebd6e60379ae35d","crt-no-acceleration.html":"e825ab6275d0186e893b603226cf67d50e0a8a26a15aef6919e5b7ba8f2f82b9","mirror-trapped-bounce.html":"dff4fbf73339b554876472f2caf0e8e6ee7a9bed857385e4f7acb2ac485843d2","minkowski-lorentz-twins.html":"7f040819f25a73599372fa2f28e4180e5d4ba30ca2e877c83972ecae5cc2f33b","hall-electron-vs-hole.html":"95856b3deaf527281bfc6e6176996ae78b70880e678bd5366d6add2132f18cd7","flowmeter-open-circuit.html":"cd109edce7ac14d0d879d79f778b341ca9043f12e8c70c270d62fbd39a551dd2","bohr-balmer-ensemble-vs-single.html":"5eb62df001d13e2b131ae27c8bf010055d530c1a5432b5c9fa5b573d9e0ef75e","bohr-photon-vs-electron-excitation.html":"92f426f0ee240fa25c880dc7f9c63a0a623cefacf24b4d2072caa6b45110b856","half-life-mc-ensemble.html":"02478e24b258b88681883c578c1ff10e463a8ee4cd3e1781468a42bea851df1a"}
assert now=={"misconception-lorentz-work.html":"b6aa16295b077479f2c87da36b7267717411cf5cf049f510ce1911866a9f7236","crt-plate-contact.html":"1049347c3e1d00aa2a0d8644a157ff8a5897feb780fe67d34c171817d744bbb3","crt-screen-miss.html":"1388a0909ad1e7a5cedb967a16dee573cb59f122630727cc0ebd6e60379ae35d","crt-no-acceleration.html":"e825ab6275d0186e893b603226cf67d50e0a8a26a15aef6919e5b7ba8f2f82b9","mirror-trapped-bounce.html":"dff4fbf73339b554876472f2caf0e8e6ee7a9bed857385e4f7acb2ac485843d2","minkowski-lorentz-twins.html":"ed07810424333470a94a0769d7341152eb1d530ee68dee48d290a1b6804dc6ce","hall-electron-vs-hole.html":"b4e634c72462cd63e0da9dece44dd1e4721f128fc4ca0f776a9c8c267dc71588","flowmeter-open-circuit.html":"b6a53381acad64dd68e798b536e35bbfaaf76f90ad4cad3269fe869ada44ed2f","bohr-balmer-ensemble-vs-single.html":"db57699087ef2e06d89dedfee78c3a1faff1f8aedd75f96c44d34b5cd024d9e8","bohr-photon-vs-electron-excitation.html":"b386cbac2e3f717d8a8a9b7612d13ded2a40dfb0422f6725ccc5844301519313","half-life-mc-ensemble.html":"aef4700ac42feb34de09952b4e01eb134a16f807d225e5c00727320f121f19b0"}
for f,t in now.items():
 raw=z.read(base+'school/'+f);assert 1000<len(raw)<2500000 and H(raw)==t
changed={f:[was[f],now[f]] for f in now if was[f]!=now[f]}
assert len(changed)==6
print(json.dumps(dict(zip=digest,changed=changed,preserved=[k for k in was if was[k]==now[k]])))
