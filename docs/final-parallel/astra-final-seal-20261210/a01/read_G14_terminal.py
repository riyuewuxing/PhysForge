# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
x=json.loads(z.read('accounting.json'));y=json.loads(z.read('terminal.json'));assert x==y and not x['terminal']and x['product']=='5adb39b537ffa53d6c87fdb82dae1dcdc4980467'
assert len(x['verified'])==7 and not x['missingProofOrUnadjudicatedStatus']and len(x['openWork'])==218 and len(x['legacyStillNotClosed'])==213
assert x['projectorRepaired']==169 and x['scopeProtected']==31 and x['formalFrozen']==[176,258]
print(json.dumps(dict(files={n:H(z.read(n))for n in names},closed=x['verified'],eligibleOpen=len(x['openWork']),legacyOpen=len(x['legacyStillNotClosed']),gateOpen=x['globalOpenGates'],formal=x['formalFrozen'])))
