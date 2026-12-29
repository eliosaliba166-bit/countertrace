import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('governance effectiveness comparison records denominators, intervals and ties', () => {
  const r = JSON.parse(fs.readFileSync('GOVERNANCE-EFFECTIVENESS-RESULTS.json', 'utf8'));
  assert.equal(r.regimes.length, 3);
  for (const regime of r.regimes) for (const key of ['falseApprovals', 'falseBlocks', 'overfitRepairsAccepted', 'tamperedEvidenceAccepted', 'approvalsKeptAfterAssumptionBreak']) {
    const measure = regime[key];
    assert.ok(Number.isInteger(measure.n) && measure.n > 0, `${regime.name}: ${key} denominator`);
    if (measure.count !== null) assert.ok(measure.count >= 0 && measure.count <= measure.n);
    if (measure.interval95) assert.ok(measure.interval95[0] >= 0 && measure.interval95[1] <= 1);
  }
  assert.deepEqual(r.regimes.map(x => x.falseBlocks.count), [0, 0, 0]);
  assert.equal(r.regimes[0].overfitRepairsAccepted.count, r.regimes[1].overfitRepairsAccepted.count);
  assert.equal(r.regimes[0].falseApprovals.count, r.regimes[1].falseApprovals.count);
  assert.equal(r.regimes[2].falseApprovals.count, 0);
  assert.match(fs.readFileSync('docs/GOVERNANCE-EFFECTIVENESS.md', 'utf8'), /25 bad cases and 25 clean controls/);
});
