import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';

const R609 = '281f2b58100d3449af73decc73f20f55cd5c5046';
const R618 = 'a142ff7d0d1b6e7d21fa2f451ddad11065bd2566';
const R643 = '954c3468e8085d85de1e621ac8cc70979388dff9';
const SCALAR = 'apps/web/src/components/DirectScalarControls.tsx';
const N01 = 'simulations/modern-photoelectric-compton/plugin.ts';
const N03 = 'simulations/modern-nuclear-recoil-decay/plugin.ts';
const WEB_HOST = 'apps/web/src/components/SimulationStage.tsx';
const FILE_HOST = 'apps/singlefile-exporter/src/SingleFileApp.tsx';
const N01_AUDIT = 'scripts/audit-dot-direct-n01-compact-owner-r601.mjs';
const N03_AUDIT = 'scripts/audit-dot-direct-n03-half-life-compact-readout-r618.mjs';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
function unchanged(from, to, files, label) {
  const result = spawnSync('git', ['diff', '--quiet', from, to, '--', ...files], { encoding: 'utf8' });
  assert.equal(result.status, 0, label + ' changed; this receipt is no longer valid');
}
function sourceAt(commit, file) {
  return git(['show', commit + ':' + file]);
}
function groupSource(source, marker, label) {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'missing approved group: ' + label);
  const layer = source.indexOf('requiredLayer:', start);
  assert.notEqual(layer, -1, 'missing required layer: ' + label);
  const close = source.indexOf('}', layer);
  assert.notEqual(close, -1, 'unterminated approved group: ' + label);
  return source.slice(start, close + 1);
}

// Verify only the scalar editor-width opt-in changed since the real N01 compact run.
const diff = git(['diff', '--unified=0', R609, R643, '--', SCALAR]);
const changed = diff.split('\n').filter(line => /^[+-](?![+-])/.test(line));
assert.deepEqual(changed, [
  "-    const compactLane = (group as typeof group & {ownerLane?:{x:number;y:number;top:number;bottom:number}}).ownerLane;",
  "+    const compactLane = (group as typeof group & {ownerLane?:{x:number;y:number;top:number;bottom:number;editorWidth?:number}}).ownerLane;",
  '-    const editorWidth = Math.min(218, right - 10);',
  '+    const editorWidth = Math.min(compactLane?.editorWidth ?? 218, right - 10);'
], 'unexpected shared scalar-control diff since R609');

// The unchanged N01 visible-light groups do not opt into ownerLane/editorWidth.
const n01 = sourceAt(R643, N01);
for (const id of ['n01-photo-source', 'n01-photo-cathode', 'n01-photo-reference']) {
  const group = groupSource(n01, "{id:'" + id + "'", id);
  assert.doesNotMatch(group, /ownerLane/, id + ' unexpectedly opts into compact owner lane');
}

// The only approved N03 row is synthetic half-life initial-sample; it does not opt into ownerLane.
const n03 = sourceAt(R643, N03);
const n03Group = groupSource(n03, "id: 'n03-half-life-initial-sample',", 'N03 synthetic half-life initial-sample');
assert.doesNotMatch(n03Group, /ownerLane/, 'N03 half-life unexpectedly opts into compact owner lane');

// Neither host adapter nor either scoped plugin changed between actual evidence and R643.
unchanged(R609, R643, [N01, WEB_HOST, FILE_HOST, N01_AUDIT], 'N01 host/plugin/audit');
unchanged(R618, R643, [N03, WEB_HOST, FILE_HOST, N03_AUDIT], 'N03 host/plugin/audit');

// Freeze the four approved N01 visible-light fixtures; reject scope creep.
const n01Audit = sourceAt(R643, N01_AUDIT);
for (const preset of [
  'photoelectric-sodium-violet',
  'photoelectric-red-below-cutoff',
  'photoelectric-shutter-closed',
  'photoelectric-same-frequency-bright'
]) assert.ok(n01Audit.includes(preset), 'approved N01 compact fixture missing: ' + preset);
assert.equal((n01Audit.match(/preset:'photoelectric-/g) || []).length, 4,
  'N01 compact audit fixture scope broadened');

console.log(JSON.stringify({
  status: 'STATIC_NO_AFFECTED_OWNER_PATH',
  r609N01: R609,
  r618N03: R618,
  comparisonHead: R643,
  changedSharedFile: SCALAR,
  changedSemantics: 'optional compactLane.editorWidth; existing default remains 218 CSS px capped by right-10',
  applicableHosts: [WEB_HOST, FILE_HOST],
  N01: 'three approved photo groups contain no ownerLane; source/host/audit unchanged since R609',
  N03: 'synthetic half-life initial-sample group contains no ownerLane; source/host/audit unchanged since R618',
  runtime: 'NOT_RUN; no browser/build/physics replay in this source-only candidate'
}, null, 2));
