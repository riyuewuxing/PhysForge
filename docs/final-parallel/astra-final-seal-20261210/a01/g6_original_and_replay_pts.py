# Decode timecodes of the failed archive regardless of browser result.
# Preserve both native verdict and per-file independent threshold.
from pathlib import Path
import hashlib,json,subprocess as sp,os
H=lambda b:hashlib.sha256(b).hexdigest()
base=os.environ["PF_BASE"]
old=base=="root"
out={}
for mode in (["previous","evidence"] if old else ["evidence"]):
 dest=Path(mode);report=next(dest.rglob("exports-"+base+"-t02b/report.json"))
 payload=report.read_bytes();data=json.loads(payload)
 assert data["product"]==os.environ['PF_PRODUCT'] and data["base"]==base and data["pack"]=="t02b"
 assert data["source"]==("c2f42f169a112bdb5df1cb37a7ff4fc7eac1303f" if mode=="previous" else os.environ["GITHUB_SHA"])
 assert len(data['rows'])==4
 if mode=="previous":assert H(payload)==os.environ["OLD_REPORT"]
 output={"report":H(payload),"rows":[]};out[mode]=output
 for row in data["rows"]:
  assert row["recordedClock"]==[0,0] and not row["errors"]
  for o in row["objects"]+row["sourceFrames"]:
   assert Path(o["file"]).name==o["file"]
   b=(report.parent/o["file"]).read_bytes();assert H(b)==o["sha256"] and len(b)==o.get("bytes",len(b))
  assert len({o["format"] for o in row["objects"]})==6 and row["sourceFrames"][0]["sha256"]==row["sourceFrames"][-1]["sha256"]
  o=next(o for o in row["objects"] if o["format"]=="webm")
  fn=str(report.parent/o["file"]);vod=row["actualPlayback"];frames=vod["frames"]
  probe=json.loads(sp.check_output(["ffprobe","-v","error","-select_streams","v:0","-show_entries","stream=codec_name,width,height:frame=pts_time,key_frame,pkt_size","-of","json",fn]))
  st=probe["streams"][0];assert st["codec_name"] in ["vp8","vp9","av1"] and st["width"]==vod["width"] and st["height"]==vod["height"]
  ts=[float(f["pts_time"]) for f in probe["frames"]]
  cmd=["ffmpeg","-v","error","-threads","1","-i",fn,"-map","0:v:0","-vf","scale=96:56","-fps_mode","passthrough","-pix_fmt","rgb24","-f","rawvideo","-"]
  pix=sp.check_output(cmd);n=96*56*3;assert len(pix)==len(ts)*n and len(ts)>1
  buf=[pix[i:i+n]for i in range(0,len(pix),n)];delta=max(sum(abs(a-b)for a,b in zip(buf[0],b1))/n for b1 in buf)
  assert delta<2 and frames and vod["held"] and vod["actualNativePlayback"]
  observed=frames[-1]["mediaTime"]-frames[0]["mediaTime"]
  assert all(f["sourceRGB"]<10 and f["firstRGB"]<2 for f in frames)
  output["rows"].append(dict(key=row["key"],media=o,source=row["sourceFrames"],native=row["status"],browserFrames=len(frames),browserSeconds=observed,pts=ts,decoded=len(buf),hashes=[H(b)for b in buf],maxDelta=delta,video=st,validSpan=observed>.5 and ts[-1]-ts[0]>.5,command=cmd))
  if mode=="previous" and row["key"]=="rect-pv-wide":assert row["status"]=="HOLD" and observed<=.5 and o["sha256"]=="ff9542cb1ddaa8f9808ae951c20f3ab1328bf514f80cf0dc2239fda06cf76acd"
Path('evidence/observe.json').write_text(json.dumps(out,indent=2)+'\n')
assert all(r["native"]=="PASS" and r["validSpan"] for r in out["evidence"]["rows"])
