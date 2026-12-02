import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const specs = [
  {
    package: 'L1',
    candidateHead: '60c2980db2a98119cb060679e01f605cdb7f604b',
    artifactMode: 'root-relative',
    directory: 'artifacts/local-delivery/L1/60c2980',
    count: 756,
    indexSha256: '8648958d73cb3b0b395f927fee014551e5d5600cc43a7ecb604c33d913f41562',
  },
  {
    package: 'L2',
    candidateHead: '568004a4a8681fe24ec290b82800d2cc13d8833c',
    artifactMode: 'mixed-l2',
    directory: 'artifacts/local-delivery/L2/568004a',
    count: 17,
    indexSha256: 'd4e40c0fc3fe7351ef03c836c78f2a9d36ef9e26b99fdbbb7678964a3a641f71',
  },
  {
    package: 'L3',
    candidateHead: '65adf4118b77c714be26b9fc7bd541db05236426',
    artifactMode: 'scoped',
    directory: 'artifacts/local-delivery/L3/65adf41',
    count: 12,
    indexSha256: '04dab91adc47c1c11498aeaf14d27b2373a84474b4659e5a2281958eebc2b57c',
  },
];

const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const reports = [];
for (const spec of specs) {
  const indexPath = path.resolve(root, spec.directory, 'evidence-index.json');
  const indexBytes = fs.readFileSync(indexPath);
  const index = JSON.parse(indexBytes.toString('utf8'));
  const entries = index.files;
  const mismatches = [];
  const warnings = [];
  if (entries.length !== spec.count) mismatches.push({ type: 'entry-count', expected: spec.count, actual: entries.length });
  for (const entry of entries) {
    const candidate = entry.path.replaceAll('\\', '/');
    let bytes;
    const repositoryEntry = entry.scope === 'repository'
      || (!entry.scope && spec.artifactMode === 'mixed-l2' && !['manifest.json', 'gate-results.json'].includes(candidate) && !candidate.startsWith('logs/'));
    let fromFrozenCommit = false;
    try {
      if (repositoryEntry) {
        bytes = execFileSync('git', ['show', `${spec.candidateHead}:${candidate}`], { cwd: root, maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
        fromFrozenCommit = true;
      } else if (spec.artifactMode === 'root-relative') {
        bytes = fs.readFileSync(path.resolve(root, candidate));
      } else if (candidate.startsWith('artifacts/')) {
        bytes = fs.readFileSync(path.resolve(root, candidate));
      } else {
        bytes = fs.readFileSync(path.resolve(root, spec.directory, candidate));
      }
    } catch {
      if (repositoryEntry && fs.existsSync(path.resolve(root, candidate))) {
        bytes = fs.readFileSync(path.resolve(root, candidate));
        warnings.push({ type: 'absent-from-tested-commit; current-delivery-copy-checked', path: candidate });
      } else {
        mismatches.push({ type: 'missing', source: repositoryEntry ? 'frozen-commit' : 'artifact-package', path: candidate });
        continue;
      }
    }
    const actualHash = digest(bytes);
    if (bytes.byteLength !== entry.bytes || actualHash !== entry.sha256.toLowerCase()) {
      mismatches.push({ type: 'content-mismatch', path: candidate, expectedBytes: entry.bytes, actualBytes: bytes.byteLength, expectedSha256: entry.sha256, actualSha256: actualHash });
    } else if (repositoryEntry && !fromFrozenCommit) {
      warnings[warnings.length - 1].sha256 = actualHash;
    }
  }
  const actualIndexSha256 = digest(indexBytes);
  if (actualIndexSha256 !== spec.indexSha256) mismatches.push({ type: 'index-self-hash', expected: spec.indexSha256, actual: actualIndexSha256 });
  reports.push({ package: spec.package, candidateHead: spec.candidateHead, indexedFiles: entries.length, verifiedFiles: entries.length - mismatches.filter(item => item.type === 'missing' || item.type === 'content-mismatch').length, evidenceIndexSha256: actualIndexSha256, warnings, mismatches });
}
const selectedEvidencePath = path.resolve(root, 'docs/parallel-luna/L8-EVIDENCE-INDEX.json');
const selectedEvidence = JSON.parse(fs.readFileSync(selectedEvidencePath, 'utf8'));
const deliveredIndexChecks = selectedEvidence.frozenIndexes.map(entry => {
  const original = fs.readFileSync(path.resolve(root, entry.path));
  const copy = fs.readFileSync(path.resolve(root, entry.deliveredCopyPath));
  const originalSha256 = digest(original);
  const copySha256 = digest(copy);
  const matches = original.byteLength === copy.byteLength
    && originalSha256 === entry.indexSha256
    && copySha256 === entry.indexSha256;
  if (!matches) reports.push({ package: 'L8-source-index-copy', indexedFiles: 1, verifiedFiles: 0, warnings: [], mismatches: [{ type: 'delivered-index-copy-mismatch', source: entry.path, copy: entry.deliveredCopyPath, expectedSha256: entry.indexSha256, originalSha256, copySha256, originalBytes: original.byteLength, copyBytes: copy.byteLength }] });
  return { package: entry.package, deliveredCopyPath: entry.deliveredCopyPath, bytes: copy.byteLength, sha256: copySha256, matches };
});
const selectedChecks = [];
for (const entry of selectedEvidence.selectedEvidence.filter(item => item.sha256 && item.copyMode !== 'verbatim-diagnostic-line-excerpt')) {
  const sourcePath = path.resolve(root, entry.sourcePath);
  const copyPath = path.resolve(root, entry.path);
  const sourceBytes = fs.readFileSync(sourcePath);
  const copyBytes = fs.readFileSync(copyPath);
  const actualSourceSha256 = digest(sourceBytes);
  const actualCopySha256 = digest(copyBytes);
  const matches = sourceBytes.byteLength === entry.bytes
    && copyBytes.byteLength === entry.bytes
    && actualSourceSha256 === entry.sha256
    && actualCopySha256 === entry.sha256;
  selectedChecks.push({ path: entry.path, sourcePath: entry.sourcePath, bytes: copyBytes.byteLength, sha256: actualCopySha256, matches });
  if (!matches) reports.push({ package: 'L8-selected-evidence', indexedFiles: 1, verifiedFiles: 0, warnings: [], mismatches: [{ type: 'selected-copy-mismatch', path: entry.path, expectedBytes: entry.bytes, sourceBytes: sourceBytes.byteLength, copyBytes: copyBytes.byteLength, expectedSha256: entry.sha256, sourceSha256: actualSourceSha256, copySha256: actualCopySha256 }] });
}
const logEntry = selectedEvidence.selectedEvidence.find(item => item.copyMode === 'verbatim-diagnostic-line-excerpt');
const logSource = fs.readFileSync(path.resolve(root, logEntry.sourcePath));
const logExcerpt = fs.readFileSync(path.resolve(root, logEntry.path));
const logText = logSource.toString('utf8');
const excerptText = logExcerpt.toString('utf8');
const excerptDiagnostic = excerptText.match(/^Source line 48: (.+)$/m)?.[1];
const sourceDiagnostic = logText.split(/\r?\n/)[logEntry.sourceLine - 1];
const logExcerptCheck = {
  path: logEntry.path,
  bytes: logExcerpt.byteLength,
  sha256: digest(logExcerpt),
  sourceSha256: digest(logSource),
  diagnosticMatchesSourceLine: excerptDiagnostic === sourceDiagnostic,
  sourceHasFailedExit: /"exitCode"\s*:\s*1/.test(logText),
};
if (logExcerpt.byteLength !== logEntry.bytes || logExcerptCheck.sha256 !== logEntry.sha256 || logSource.byteLength !== logEntry.sourceBytes || logExcerptCheck.sourceSha256 !== logEntry.sourceSha256 || !logExcerptCheck.diagnosticMatchesSourceLine || !logExcerptCheck.sourceHasFailedExit) {
  reports.push({ package: 'L8-log-excerpt', indexedFiles: 1, verifiedFiles: 0, warnings: [], mismatches: [{ type: 'log-excerpt-or-source-mismatch', ...logExcerptCheck }] });
}
const erratum = JSON.parse(fs.readFileSync(path.resolve(root, 'docs/parallel-luna/L8-E02-PROVENANCE-ERRATUM.json'), 'utf8'));
const matrix = JSON.parse(fs.readFileSync(path.resolve(root, erratum.frozenEvidence.matrixPath), 'utf8'));
const matrixEntry = matrix.models.find(model => model.code === erratum.candidate.model).pluginInventory.evidence.find(file => file.path === erratum.candidate.sourcePath);
const candidateSource = execFileSync('git', ['show', `${erratum.candidate.sha}:${erratum.candidate.sourcePath}`], { cwd: root, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const candidateWorkingTreeSource = fs.readFileSync(path.resolve(root, erratum.candidate.sourcePath));
const erratumCheck = {
  matrixStaleEntryMatches: matrixEntry.bytes === erratum.frozenEvidence.stalePluginInventoryEntry.bytes && matrixEntry.sha256 === erratum.frozenEvidence.stalePluginInventoryEntry.sha256,
  gitTreeBytes: candidateSource.byteLength,
  gitTreeSha256: digest(candidateSource),
  workingTreeBytes: candidateWorkingTreeSource.byteLength,
  workingTreeSha256: digest(candidateWorkingTreeSource),
  candidateSourceGitBlobSha: execFileSync('git', ['rev-parse', `${erratum.candidate.sha}:${erratum.candidate.sourcePath}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(),
};
erratumCheck.matches = erratumCheck.matrixStaleEntryMatches
  && erratumCheck.gitTreeBytes === erratum.candidateSourceObserved.gitTreeBytes
  && erratumCheck.gitTreeSha256 === erratum.candidateSourceObserved.gitTreeSha256
  && erratumCheck.workingTreeBytes === erratum.candidateSourceObserved.l5WindowsWorkingTreeBytes
  && erratumCheck.workingTreeSha256 === erratum.candidateSourceObserved.l5WindowsWorkingTreeSha256
  && erratumCheck.candidateSourceGitBlobSha === erratum.candidateSourceObserved.gitBlobSha;
if (!erratumCheck.matches) reports.push({ package: 'L8-E02-erratum', indexedFiles: 1, verifiedFiles: 0, warnings: [], mismatches: [{ type: 'erratum-does-not-match-frozen-matrix-or-candidate-source', ...erratumCheck }] });
const result = {
  schemaVersion: 'physforge-l8-evidence-recheck/v1',
  totalIndexedFiles: reports.filter(report => report.candidateHead).reduce((sum, report) => sum + report.indexedFiles, 0),
  totalWarnings: reports.reduce((sum, report) => sum + report.warnings.length, 0),
  totalMismatches: reports.reduce((sum, report) => sum + report.mismatches.length, 0),
  deliveredEvidenceIndexCopies: deliveredIndexChecks,
  selectedEvidenceChecks: selectedChecks,
  logExcerptCheck,
  erratumCheck,
  packages: reports,
};
const output = JSON.stringify(result, null, 2);
if (process.argv[2]) fs.writeFileSync(path.resolve(root, process.argv[2]), `${output}\n`, 'utf8');
else console.log(output);
if (result.totalMismatches) process.exitCode = 1;
