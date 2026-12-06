"""Read-only three-way preview. Run from repository root after fetching the exact inputs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

BASE = '1c5cc8c1af52b80a4991894d48f4083a08fdcf32'
CHAT01 = '0030219c105ce90083fff312d59c0c443e0b5c59'
CHAT02 = '45094922fad6835d3fa49b5b915e5a121c963d5c'
PATHS = (
    'apps/web/src/App.tsx',
    'apps/web/src/components/SimulationStage.tsx',
    'apps/web/src/stage/ThreeStage.tsx',
    'apps/singlefile-exporter/src/SingleFileApp.tsx',
)
SCOPE = (
    ('(portraitViewport && plugin.meta.id === \'exp-electrical-error-lab\') || ',
     'portraitRollingLayout || portraitChaosLayout || portraitFusionLayout || '),
    ('electricalErrorSlice||', "electricalErrorSlice?'sf-x02-layers':",
     'mirrorScope||', "mirrorScope?'sf-s01-layers':"),
)
PATTERN = re.compile(r'^<<<<<<< ONE\n(.*?)^\|{7} BASE\n(.*?)^=======\n(.*?)^>>>>>>> TWO\n', re.M | re.S)

def remove(line, terms):
    for term in terms:
        if line.count(term) != 1:
            raise ValueError(f'changed conflict shape: {term}')
        line = line.replace(term, '', 1)
    return line

def combine(path_no, match):
    left, base, right = match.groups()
    if path_no == 0:
        x, y = SCOPE[0]
        if not remove(left, [x]) == base == remove(right, [y]):
            raise ValueError('new App.tsx conflict changes beyond frozen guards')
        return right.replace('const reservePresentationTitle = ', 'const reservePresentationTitle = ' + x, 1)
    x, y, z, w = SCOPE[1]
    if not remove(left, [x, y]) == base == remove(right, [z, w]):
        raise ValueError('new SingleFileApp conflict changes beyond frozen selectors')
    return right.replace('{(', '{(' + x, 1).replace('data-testid={', 'data-testid={' + y, 1)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--base', default=BASE)
    p.add_argument('--chat01', default=CHAT01)
    p.add_argument('--chat02', default=CHAT02)
    args = p.parse_args()
    refs = (args.base, args.chat01, args.chat02)
    if not all(re.fullmatch(r'[0-9a-f]{40}', x) for x in refs):
        p.error('require exact 40-hex immutable refs')
    results = []
    with tempfile.TemporaryDirectory(prefix='pf-v4-dry-merge-') as tmp:
        for i, path in enumerate(PATHS):
            base, one, two = [Path(tmp) / str(k) for k in range(3)]
            for f, ref in zip((base, one, two), refs):
                f.write_bytes(subprocess.check_output(['git', 'show', f'{ref}:{path}']))
            r = subprocess.run(['git', 'merge-file', '-p', '--diff3', '-L', 'ONE', '-L', 'BASE', '-L', 'TWO', str(one), str(base), str(two)], capture_output=True)
            if r.returncode not in (0, 1):
                raise ValueError(f'needs manual review: {path} ({r.returncode} conflict count/error)')
            raw = r.stdout
            if r.returncode:
                if i not in (0, 3):
                    raise ValueError(f'new unhandled conflict: {path}')
                resolved, n = PATTERN.subn(lambda m: combine(i, m), raw.decode())
                if n != 1 or PATTERN.search(resolved):
                    raise ValueError(f'new conflict format: {path}')
                raw = resolved.encode()
            results.append({'file':path, 'textConflicts':r.returncode, 'reviewDraftOnlySha256':hashlib.sha256(raw).hexdigest()})
    print(json.dumps({'inputs':refs,'status':'SYNTHETIC_TEXT_PREVIEW_NOT_A_MERGE','files':results},indent=2))

if __name__ == '__main__':
    main()
