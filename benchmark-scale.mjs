import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { PGlite } from './browser/vendor/pglite/index.js';
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sizes = [100, 1000, 10000, 100000];
const trials = 5;
const timeoutMs = 30000;
const pct = (xs, p) => [...xs].sort((a, b) => a - b)[Math.max(0, Math.ceil(xs.length * p) - 1)] ?? null;

async function run(engine, candidates) {
  const startRss = process.memoryUsage().rss;
  let peakRss = startRss;
  const sampler = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss); }, 2);
  const started = performance.now();
  let evaluated;
  try {
    if (engine === 'SQLite') {
      const db = new DatabaseSync(':memory:');
      const row = db.prepare(`WITH RECURSIVE c(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM c WHERE n+1 < ?) SELECT count(*) AS candidates, sum(CASE WHEN n = n THEN 0 ELSE 1 END) AS mismatches FROM c`).get(candidates);
      db.close();
      evaluated = { candidates: Number(row.candidates), mismatches: Number(row.mismatches) };
    } else {
      const db = new PGlite();
      await db.waitReady;
      const result = await db.query(`select count(*)::int as candidates, coalesce(sum(case when n <> n then 1 else 0 end),0)::int as mismatches from generate_series(0, ${candidates - 1}) as c(n)`);
      evaluated = result.rows[0];
      await db.close();
    }
    const elapsedMs = Number((performance.now() - started).toFixed(3));
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    return { outcome: 'completed', elapsedMs, candidates: Number(evaluated.candidates), mismatches: Number(evaluated.mismatches), memoryDeltaBytes: Math.max(0, peakRss - startRss) };
  } finally { clearInterval(sampler); }
}

if (process.argv[2] === '--worker') {
  const result = await run(process.argv[3], Number(process.argv[4]));
  process.stdout.write(JSON.stringify(result));
} else {
  const report = {
    schemaVersion: 1,
    generatedUtc: new Date().toISOString(),
    environment: { cpu: os.cpus()[0]?.model ?? 'unknown', cpuCount: os.cpus().length, ramBytes: os.totalmem(), os: `${os.type()} ${os.release()} ${os.arch()}`, node: process.version },
    settings: { engines: ['SQLite', 'PGlite'], candidateCounts: sizes, trialsPerCase: trials, timeoutMs, fixture: 'integer identity candidates 0..N-1', operation: 'exhaustively count candidates and evaluate n = n for every candidate; return mismatch count', cache: 'fresh child process and fresh in-memory database per trial; no application result cache', sampling: 'all candidates; no sampling', memory: 'peak sampled child-process RSS delta, sampled every 2 ms and at completion; process-level and approximate' },
    results: []
  };
  for (const engine of report.settings.engines) for (const candidates of sizes) {
    const runs = [];
    for (let trial = 1; trial <= trials; trial++) {
      const p = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--worker', engine, String(candidates)], { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 1024 * 1024, windowsHide: true });
      if (p.error?.code === 'ETIMEDOUT' || p.signal) runs.push({ trial, outcome: 'abstained_timeout', timeoutMs });
      else if (p.status !== 0) runs.push({ trial, outcome: 'abstained_error', error: String(p.stderr || p.error?.message || `exit ${p.status}`).slice(0, 300) });
      else {
        const r = JSON.parse(p.stdout);
        runs.push({ trial, ...r, outcome: r.candidates === candidates && r.mismatches === 0 ? 'completed' : 'abstained_mismatch' });
      }
    }
    const completed = runs.filter(r => r.outcome === 'completed');
    const times = completed.map(r => r.elapsedMs);
    report.results.push({ engine, candidates, runs, summary: { completed: completed.length, abstentions: trials - completed.length, p50Ms: pct(times, .5), p95Ms: pct(times, .95), maxMs: times.length ? Math.max(...times) : null, maxMemoryDeltaBytes: completed.length ? Math.max(...completed.map(r => r.memoryDeltaBytes)) : null } });
    console.log(`${engine} ${candidates}: ${completed.length}/${trials} completed, p50 ${pct(times, .5)} ms, p95 ${pct(times, .95)} ms, max ${times.length ? Math.max(...times) : null} ms`);
  }
  writeFileSync('SCALE-RESULTS.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  console.log('Wrote SCALE-RESULTS.json');
}
