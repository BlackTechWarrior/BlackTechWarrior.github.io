#!/usr/bin/env node
// Run every math test file against the site's live code.
// Usage:
//   node tests/run.mjs          # quick mode (seeded samples + edge cases, <60s)
//   node tests/run.mjs --full   # exhaustive sweeps (minutes)
//   node tests/run.mjs bits     # run only suites matching a name substring
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const full = argv.includes('--full');
const filters = argv.filter(a => !a.startsWith('--'));

const ORDER = [
  'kmap.test.mjs',
  'float.test.mjs',
  'bits.test.mjs',
  'cache.test.mjs',
  'orderbook.test.mjs',
  'fsm.test.mjs',
  'circuitgen.test.mjs',
  'shared-logic.test.mjs',
  'adders.test.mjs',
  'multipliers.test.mjs',
  'learn.test.mjs',
  'ui-invariants.test.mjs',
];

const present = fs.readdirSync(DIR).filter(f => f.endsWith('.test.mjs'));
const ordered = [
  ...ORDER.filter(f => present.includes(f)),
  ...present.filter(f => !ORDER.includes(f)).sort(),
].filter(f => !filters.length || filters.some(q => f.includes(q)));

if (!ordered.length) {
  console.error('No test files matched:', filters.join(', '));
  process.exit(1);
}

const t0 = Date.now();
const failed = [];
const flags = full ? ['--full'] : [];

for (const file of ordered) {
  const res = spawnSync(process.execPath, [path.join(DIR, file), ...flags], {
    stdio: 'inherit',
  });
  if (res.status !== 0) failed.push(file);
}

const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`\n${failed.length ? 'FAIL' : 'PASS'}: ${ordered.length - failed.length}/${ordered.length} suites passed in ${secs}s${full ? ' (--full)' : ''}`);
if (failed.length) {
  console.log('Failed:', failed.join(', '));
  process.exit(1);
}
