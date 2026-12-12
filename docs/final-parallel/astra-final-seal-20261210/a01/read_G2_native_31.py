# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

t=json.loads(z.read("identity.json"));assert t["source"]=="21f6a4156b6c47a258db3d17648ed6273740b998"and t["product"]=="f4797bb1451716cf037844370381b6e796971999"and t["delta"]["h"]=="cafbc9cffe60dfc8df63a8f6e168a30f0d7d7d3e"
assert len(t["rows"])=={"dynamics":10,"lab":8,"heat":7,"spheres":6}[t["group"]]
for x in t["rows"]:
 q=x["reference"];s=z.read(x["file"]);assert H(s)==x["sha256"]==q["sha256"]and len(s)==x["bytes"]==q["bytes"]<2500000 and x["identical"] and x["id"].split("/")[-1]+".html"==x["file"].split("/")[-1]
print(json.dumps({"zip":digest,"identity":t,"sha":H(z.read("identity.json"))}))
