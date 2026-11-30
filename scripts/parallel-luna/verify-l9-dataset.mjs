import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const directory = path.join(root, 'content/benchmarks/l9-real-pendulum-v1');
const sourcePath = path.join(directory, 'source-air-only-len1-rep1.csv');
const normalizedPath = path.join(directory, 'normalized-air-only-len1-rep1.csv');
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const sourceBytes = fs.readFileSync(sourcePath);
const normalizedBytes = fs.readFileSync(normalizedPath);
const sourceLines = sourceBytes.toString('utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
const normalizedLines = normalizedBytes.toString('utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
if (sourceLines[0] !== 'time,angle,angular_velocity,is_peak') throw new Error('Unexpected upstream source header.');
if (normalizedLines[0] !== 'source_row,time_s,angle_rad,angular_velocity_rad_s,source_is_peak') throw new Error('Unexpected normalized header.');
if (sourceLines.length !== 6001 || normalizedLines.length !== sourceLines.length) throw new Error('Source and normalized observation counts differ from 6000.');
for (let i = 1; i < sourceLines.length; i += 1) {
  const source = sourceLines[i].split(',');
  const normalized = normalizedLines[i].split(',');
  if (normalized[0] !== String(i) || normalized.slice(1).join(',') !== source.join(',')) {
    throw new Error(`Row mapping mismatch at data row ${i}.`);
  }
}
const report = {
  schemaVersion: 'physforge-l9-dataset-integrity/v1',
  sourceBytes: sourceBytes.byteLength,
  sourceSha256: digest(sourceBytes),
  normalizedBytes: normalizedBytes.byteLength,
  normalizedSha256: digest(normalizedBytes),
  observationRows: sourceLines.length - 1,
  numericAndLabelFieldsPreserved: true,
  automaticObservationDeletion: false,
};
if (process.argv[2]) fs.writeFileSync(path.resolve(root, process.argv[2]), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
else console.log(JSON.stringify(report, null, 2));
