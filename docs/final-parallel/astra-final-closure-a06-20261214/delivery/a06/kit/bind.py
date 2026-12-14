"""Rebind only immutable Web QA branch/origin guards: no copied suites."""
import os, sys, hashlib, json
from pathlib import Path

PIN={"engines":"50403860901a5b4ab1c4c1aad9fdb235ad2b8a25","spatial":"8974c8014178bb81564361211df1ca6aaae3c8e8","teacher":"387626133c214757d52b9bb0f37d32688ae0736c","upgrade":"6428c7f004d9a8a77d92cdae7aefe0bf77ec280d"}
ROOT='860a5daad151bef1548475bc53068988708c7b20e474bdde839252bde3cfe3cc'
PAGES='b6b8249fecca4bdfc597719207b0a76f44878ffcafe9c4bb969c0757409c0a92'
ORIGINAL='cloud/v4-astra-remaining-closure-a05-20261214'
BRANCH='cloud/v4-astra-final-closure-a06-20261214'
def exact(s,a,b):
    if s.count(a)!=1: raise ValueError('identity mismatch')
    return s.replace(a,b)

def bind(which):
    p=Path(os.environ['PF_PREVIOUS'])/'qa'/(which+'.mjs')
    b=p.read_bytes()
    if hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()!=PIN[which]:
        raise ValueError('unexpected A05 suite')
    s=exact(b.decode(),ORIGINAL,BRANCH)
    if which=='upgrade':
        # A clean R18 build of both roots must match the independently
        # restored historical tree. No old archive as test or build input.
        s=exact(s,"'169841aae402cfc269276a394e0bd9d734af0c31'",'runner')
        s=exact(s,'assert.notEqual(before.sw',
          f"assert.equal(before.m.manifestSha256,host==='root'?'{ROOT}':'{PAGES}');\nassert.notEqual(before.sw")
    out=Path(os.environ['PF_KIT'])/(which+'.mjs')
    with out.open('x') as f: f.write(s)
    print('PF_SUITE',json.dumps(dict(test=which,pinned=PIN[which],executed=hashlib.sha256(s.encode()).hexdigest())))
if __name__=='__main__':
    if os.environ['GITHUB_REF_NAME']!=BRANCH or os.environ['GITHUB_REPOSITORY']!='riyuewuxing/PhysForge':
        raise ValueError('wrong runner source')
    for which in sys.argv[1:]:
        if which not in PIN: raise ValueError('unknown suite')
        bind(which)
