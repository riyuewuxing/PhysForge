"""Offline comparison of saved baseline and candidate formula report ZIPs.
Run: python formula-token-compare.py --baseline BASE0.zip BASE1.zip BASE2.zip BASE3.zip --candidate NEW0.zip NEW1.zip NEW2.zip NEW3.zip
Checks exact formula source strings and normalized displayed tokens; not a proof of general TeX equivalence.
"""
import argparse, collections, hashlib, json, re, zipfile
def load(paths):
    out={}
    for p in paths:
        with zipfile.ZipFile(p) as z:
            assert z.testzip() is None,p
            report=json.loads(z.read(next(n for n in z.namelist() if n.endswith('summary-formula-layout.json'))))
            with open(p,'rb') as f: digest=hashlib.sha256(f.read()).hexdigest()
            print(p,digest,report['viewport'],collections.Counter(x['status'] for x in report['results']))
            for x in report['results']:
                k=x['model'],x['preset']
                assert k not in out,k
                out[k]=x
    return out
TOKEN=re.compile(r'\\(?:[A-Za-z]+|.)|[{}]|\s+|.',re.S)
def canon(tex):
    ts=TOKEN.findall(tex);out=[];env=[];i=0;text_depth=None;depth=0
    while i<len(ts):
        t=ts[i];i+=1
        if t in (r'\begin',r'\end'):
            assert ts[i]=='{';j=i+1
            while ts[j]!='}':j+=1
            name=''.join(ts[i+1:j]);i=j+1
            if t==r'\begin':env.append(name)
            else:assert env.pop()==name
            if name not in ('gathered','aligned'):out.extend([t,'{',name,'}'])
            continue
        if t==r'\allowbreak':continue
        if env and env[-1] in ('gathered','aligned') and t in (r'\\','&'):continue
        if t in (r'\text',r'\textrm',r'\textnormal',r'\texttt',r'\textbf',r'\textit'):text_depth=depth+1
        if t=='{':depth+=1
        if not t.isspace() or text_depth is not None:out.append(t)
        if t=='}':
            depth-=1
            if text_depth is not None and depth<text_depth:text_depth=None
    assert not env
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument('--baseline',nargs='+',required=True);p.add_argument('--candidate',nargs='+',required=True);a=p.parse_args()
    old,new=load(a.baseline),load(a.candidate)
    assert len(old)==len(new)==256 and old.keys()==new.keys()
    errs=[];rows=0;reach=0
    for key,x in new.items():
        assert x['status']=='PASS',key
        assert not x.get('errors') and not x.get('externalRequests'),key
        for mode in ('symbolic','numeric'):
            original=old[key][mode]['items'];actual=x[mode]['items']
            assert [v['id'] for v in original]==[v['id'] for v in actual],key
            for o,v in zip(original,actual):
                src=[v.get('source')]
                if mode=='numeric' and v.get('substituted'):src.append(v['substituted'])
                assert src==[r['tex'] for r in o['rows']],(key,mode,v['id'],'source')
                expected=[t for s in src for t in canon(s)]
                got=[t for r in v['rows'] for t in canon(r['tex'])]
                for parts in [('零磁力：','直线运动','或静止，'),('开口重叠，','请调整参数')]:
                    split=[t for part in parts for t in canon(r'\text{'+part+'}')]
                    combined=canon(r'\text{'+''.join(parts)+'}')
                    for i in range(len(got)-len(split)+1):
                        if got[i:i+len(split)]==split:got=got[:i]+combined+got[i+len(split):];break
                if expected!=got:errs.append((key,mode,v['id']))
                for r in v['rows']:
                    rows+=1
                    assert r['rendered'] and r['fontPx']>=12.49,(key,mode,v['id'],r)
        for c in x.get('sampleReachability',[]):assert c['visible'];reach+=1
    assert not errs,errs
    print(json.dumps({'keys':len(new),'formulaRows':rows,'sampleReachableRows':reach,'sourceOrTokenMismatches':0}))
if __name__=='__main__':main()
