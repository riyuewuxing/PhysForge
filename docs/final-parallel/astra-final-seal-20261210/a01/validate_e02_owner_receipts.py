# Original archives kept external; provide the GitHub ZIPs from the summary.
# python3 validate_e02_owner_receipts.py <summary.json> <baseline ZIP> ... <trial ZIP>...
import sys, pathlib, zipfile, json, hashlib, collections, io
H=lambda a:hashlib.sha256(a).hexdigest()
D=json.load(open(sys.argv[1],encoding="utf8"))
refs,inputs={},{}
for t in D["records"]:
 for w,r in t["byWidth"].items():
  assert r["zip"] not in refs
  refs[r["zip"]]=(t["run"],t["runner"],int(w),r)
for path in sys.argv[2:]:
 a=pathlib.Path(path).read_bytes(); key="sha256:"+H(a)
 assert key in refs and key not in inputs,path
 run,runner,w,r=refs[key]
 z=zipfile.ZipFile(io.BytesIO(a));b=z.read("report.json");assert H(b)==r["report"]
 o=json.loads(b);assert o["runner"]==runner and o["width"]==w and o["base"]==r["web"]
 slots={}
 for row in o["rows"]:
  assert not row.get("error") and not row.get("errors")
  for s in row["slots"]:
   for n in ("screen","bare"):
    assert H(z.read(s[n]+".png"))==s[n]
   ix=(row["host"],row["theme"],row["key"],s["slot"])
   assert ix not in slots
   slots[ix]=s
 inputs[key]=slots
 assert len(slots)==64
baseline=D["records"][0]
for h,slots in inputs.items():
 run,runner,w,r=refs[h]
 prior=inputs[baseline["byWidth"][str(w)]["zip"]]
 assert sorted(prior)==sorted(slots)
 gs=[g for s in slots.values() for g in s["groups"]]
 panels=[g for g in gs if g.get("open")]
 actual=dict(states=len(slots),buttons=len(gs),missing=128-len(gs),ink=sum(g["edges"]>0 for g in gs),
 peakOver32=sum(g["peak"]>32 for g in gs),refused=sum(not(g["hit"]and g["enabled"]and g["inside"])for g in gs),
 differingCanvases=sum(s["bare"]!=prior[k]["bare"] for k,s in slots.items()),differentGeometry=sum(s["box"]!=prior[k]["box"] for k,s in slots.items()),
 editors=len(panels),interferences=sum(len(g["open"]["conflicts"])>0 for g in panels),tooFar=sum(g.get("distance",0)>150 for g in gs),
 rejected=sum(not(g.get("restored")and g["open"]["inside"]and g["open"]["free"]and g["open"]["fields"])for g in panels))
 assert actual==r["totals"],(run,w,actual,r["totals"])
 print("matched receipt",run,w,actual)
assert len(inputs)==len(refs),(len(inputs),len(refs))
print("Recovered receipt count matches, NOT an acceptance decision")
