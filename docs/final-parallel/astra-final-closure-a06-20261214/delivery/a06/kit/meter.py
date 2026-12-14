"""Bounded cost sampling, not an OS guarantee. Phase maxima are sampled lower bounds."""
import sys, os, json, time, shutil, subprocess
from pathlib import Path

def stats():
    v={k:int(v.strip().split()[0])*1024 for k,v in (line.split(':',1) for line in Path('/proc/meminfo').read_text().splitlines())}
    return [shutil.disk_usage('.').free,v['MemAvailable']]

def rss(pgroup):
    total=0
    for path in Path('/proc').glob('[0-9]*/stat'):
        try:
            fields=path.read_text().rsplit(')',1)[1].split()
            if int(fields[2])==pgroup:
                total+=int(fields[21])*os.sysconf('SC_PAGE_SIZE')
        except (OSError,ValueError,IndexError):
            pass
    return total

def main():
    name=sys.argv[1]
    start=time.monotonic()
    d,m=stats()
    if d<4*1024**3 or m<1200*1024**2:
        raise RuntimeError(f'{name}: insufficient resources; disk={d}, memory={m}')
    p=subprocess.Popen(sys.argv[2:],start_new_session=True)
    disk,mem,r,n=d,m,0,0
    while p.poll() is None:
        df,mf=stats()
        disk=min(disk,df)
        mem=min(mem,mf)
        r=max(r,rss(p.pid))
        n+=1
        time.sleep(.33)
    end,avail=stats()
    report=dict(phase=name,status=p.returncode,seconds=round(time.monotonic()-start,3),samples=n,groupRSSMax=r,
         diskStart=d,diskEnd=end,diskDelta=d-end,diskPeakDelta=d-min(disk,end),ramStart=m,ramFloor=min(avail,mem))
    print('PF_RESOURCE',json.dumps(report),flush=True)
    with Path('evidence/resource.jsonl').open('a') as f:
        print(json.dumps(report),file=f)
    sys.exit(p.returncode)
if __name__=='__main__':
    main()
