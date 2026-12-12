from pathlib import Path
import json,subprocess as sp,os,hashlib
root=Path("evidence/control-hold-"+os.environ["PF_BASE"])
q=json.loads((root/"report.json").read_bytes())
assert q["source"]==os.environ["GITHUB_SHA"] and q["product"]==os.environ["PF_PRODUCT"]
assert len(q["rows"])==8 and len(set(r["key"]for r in q["rows"]))==4
rows=[]
for i,r in enumerate(q["rows"]):
 for f in r["objects"]+r["sourceFrames"]:
  assert Path(f["file"]).name==f["file"] and f["file"].startswith(str(i)+"-")
  assert hashlib.sha256((root/f["file"]).read_bytes()).hexdigest()==f["sha256"]
 assert len({a["format"] for a in r["objects"]})==6
 file=next(a for a in r["objects"]if a["format"]=="webm")
 f=str(root/file["file"])
 pts=[float(x["pts_time"])for x in json.loads(sp.check_output(["ffprobe","-v","error","-select_streams","v:0","-show_frames","-show_entries","frame=pts_time","-of","json",f]))["frames"]]
 fl=r["actualPlayback"]["frames"];span=fl[-1]["mediaTime"]-fl[0]["mediaTime"]
 ticks=r["monitor"]["frames"];stall=max(b-a for a,b in zip(ticks,ticks[1:]))
 rows.append(dict(key=r["key"],seq=i,span=span,encodedPTS=pts,clock=r["recordedClock"],browser=r["status"],captureWallBeforeStopMs=r["beforeStopMs"]-r["beforeFirstMs"],frames=len(ticks),maxGapMs=stall,native=file["sha256"]))
 (root/"native.json").write_text(json.dumps(rows,indent=1))
assert all(r["browser"]=="PASS" and r["clock"]==[0,0] and r["span"]>0.5 and r["encodedPTS"][-1]-r["encodedPTS"][0]>.5 for r in rows)
