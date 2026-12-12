"""Merge B4 rigid-state augmentation, failing on any disagreement with 194-key traces."""
import os, json, hashlib, pathlib, copy, glob
p=pathlib.Path;H=lambda b:hashlib.sha256(b).hexdigest()
old=p('old/time.json')
assert H(old.read_bytes())=='41c9e44d6c7d346e53edc09d580b7f5d3605e82bf79f7d428f7c3c07240f1ada'
before=json.loads(old.read_bytes())
fresh=p('subject/evidence/time.json')
now=json.loads(fresh.read_bytes())
assert before['source']=='1dd4d70b1d84be960a64f60dcfd84bfb6c244aaa' and now['source']==os.environ['GITHUB_SHA']
assert now['candidate']==before['candidate']==os.environ['PF_SUBJECT']
assert len(before['rows'])==194 and len(now['rows'])==6
assert {r['id'] for r in now['rows']}=={r['id'] for r in before['rows'] if r['id'].startswith('builder-mechanics-lab/')}
first={r['id']:r for r in before['rows']}
for row in now['rows']:
    d=copy.deepcopy(row)
    for s in d['samples']:
        b=s['state'].pop('bodies')
        assert len(b)>0
    assert d==first[d['id']],row['id']
    first[d['id']].update(row)
artifact={'run':49016078287,'source':before['source'],'sha256':'dba47d898698878621852d7a49b9cb783be20e0048568685558d82d591f02a53','trace':H(old.read_bytes()),'rows':194}
before.update(source=now['source'],inputRun=artifact,augmentation='Six B4 rigid histories only. Compared every original field.')
p('subject/evidence/joined.json').write_text(json.dumps(before,separators=(',',':')))
