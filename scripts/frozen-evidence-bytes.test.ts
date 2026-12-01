import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type FrozenEntry = { path: string; sha256: string; bytes?: number };
const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root));
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

// L3 has its own byte-exact tests. Keep the other archived inputs and
// evidence copies byte-exact too, particularly on core.autocrlf=true clones.
const l6: FrozenEntry[] = [
  { path: 'content/benchmarks/l6-c3-independent-v1.json', bytes: 14307, sha256: '8c70c16bd531cd64ff8b4d787723f7bd6ee3b8f0d303ca25f3fc370d8b11ae31' },
  { path: 'content/benchmarks/l6-cloud-template-extension-v1.json', bytes: 4643, sha256: 'd45e40ca3e672749a74313615d0af9c8021a70b4fcd6d82f38cc4278cd715ede' },
];
const l9Directory = 'content/benchmarks/l9-real-pendulum-v1/';
const l9 = JSON.parse(read(l9Directory + 'source-provenance.json').toString('utf8')) as { files: FrozenEntry[] };
const l8 = JSON.parse(read('docs/parallel-luna/L8-EVIDENCE-INDEX.json').toString('utf8')) as {
  frozenIndexes: { deliveredCopyPath: string; indexSha256: string; bytes?: number }[];
  selectedEvidence: { path: string; sha256?: string; bytes?: number }[];
};

const frozen: FrozenEntry[] = [
  ...l6,
  ...l9.files.map(entry => ({ ...entry, path: l9Directory + entry.path })),
  ...l8.frozenIndexes.map(entry => ({ path: entry.deliveredCopyPath, sha256: entry.indexSha256, bytes: entry.bytes })),
  ...l8.selectedEvidence.flatMap(entry => entry.sha256 ? [{ path: entry.path, sha256: entry.sha256, bytes: entry.bytes }] : []),
];

describe('byte-addressed frozen evidence on all checkout platforms', () => {
  it('covers the expected frozen inputs and delivered evidence copies', () => {
    expect(l9.files).toHaveLength(3);
    expect(l8.frozenIndexes).toHaveLength(3);
    expect(l8.selectedEvidence.filter(entry => entry.sha256)).toHaveLength(4);
    expect(frozen).toHaveLength(12);
    expect(new Set(frozen.map(entry => entry.path)).size).toBe(frozen.length);
  });
  it.each(frozen)('preserves raw bytes of $path', ({ path, sha256, bytes }) => {
    const actual = read(path);
    if (bytes !== undefined) expect(actual.byteLength).toBe(bytes);
    expect(digest(actual)).toBe(sha256);
  });
});
