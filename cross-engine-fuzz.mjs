import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { PGlite } from './browser/vendor/pglite/index.js';
import { dialectGap } from './browser/dialect-guard.mjs';

export const SEED = 130013;
export const CASES = 2000;
export const PROBES = [-7, -1, 0, 0.5, 1, 2, 7, null];
function random(seed) { let x = seed >>> 0; return () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function generate(seed) {
 const rnd = random(seed), pick = a => a[Math.floor(rnd() * a.length)];
 const atom = depth => depth <= 0 ? pick(['x','y','NULL','0','1','-1','1.5','2.75',"'A '","'a'"]) : pick([
  () => `(${expr(depth-1)})`, () => `(${expr(depth-1)} ${pick(['+','-','*','/'])} ${expr(depth-1)})`,
  () => `ROUND(${expr(depth-1)}, ${pick(['0','1','2'])})`, () => `COALESCE(${expr(depth-1)}, ${expr(depth-1)})`,
  () => `(CASE WHEN ${expr(depth-1)} ${pick(['=','<>','<','<=','>','>='])} ${expr(depth-1)} THEN ${expr(depth-1)} ELSE ${expr(depth-1)} END)`,
  () => `LENGTH(${expr(depth-1)})`, () => `LOWER(${expr(depth-1)})`, () => `UPPER(${expr(depth-1)})`,
  () => `(${expr(depth-1)} ${pick(['=','<>','<','<=','>','>='])} ${expr(depth-1)})`
 ]);
 const expr = d => { const a = atom(d); return typeof a === 'function' ? a() : a; };
 return Array.from({length:CASES},(_,i)=>({id:i,sql:expr(2)}));
}
const generatorHash = createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
const cases = generate(SEED), sqlite = new DatabaseSync(':memory:'), pg = new PGlite();
sqlite.exec('CREATE TABLE probes(x NUMERIC, y NUMERIC)');
for (const x of PROBES) for (const y of PROBES) sqlite.prepare('INSERT INTO probes VALUES (?,?)').run(x,y);
await pg.query('CREATE TABLE probes(x NUMERIC, y NUMERIC)');
for (const x of PROBES) for (const y of PROBES) await pg.query('INSERT INTO probes VALUES ($1,$2)',[x,y]);
const outcomes = {equal:0,knownDialectGap:0,explainedNewGap:0,unexplained:0,flaggedAbstained:0,silentlyPassed:0};
const examples = [], byClass = {knownDialectGap:[],explainedNewGap:[],unexplained:[]};
for (const item of cases) {
 let a,b,error;
 try { a=sqlite.prepare(`SELECT ${item.sql} AS v FROM probes`).all().map(r=>r.v); } catch(e) { a={error:e.message}; }
 try { b=(await pg.query(`SELECT ${item.sql} AS v FROM probes`)).rows.map(r=>r.v); } catch(e) { b={error:e.message}; }
 // PGlite exposes PostgreSQL NUMERIC as decimal text; compare numeric values, not driver encodings.
 if(Array.isArray(b)&&!/'[^']*'/.test(item.sql))b=b.map(v=>typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v)?Number(v):v);
 if (JSON.stringify(a)===JSON.stringify(b)) { outcomes.equal++; continue; }
 const flag=dialectGap(item.sql,'postgres');
 let klass=flag?'knownDialectGap':'unexplained',cause=flag;
 if(!flag && /\b(?:lower|upper|length|substr|substring|trim|ltrim|rtrim)\s*\(/i.test(item.sql)){klass='explainedNewGap';cause='SQLite implicitly casts values for string functions; PostgreSQL requires text input.';}
 if(!flag && /\bcoalesce\s*\(/i.test(item.sql)){klass='explainedNewGap';cause='SQLite chooses a value dynamically; PostgreSQL resolves a common COALESCE type before execution.';}
 if(!flag && /'[^']*'.*(?:[+*/<>]=?|=|<>|!=)|(?:[+*/<>]=?|=|<>|!=).*'[^']*'/i.test(item.sql)){klass='explainedNewGap';cause='SQLite dynamic typing permits mixed text/numeric operators that PostgreSQL rejects or coerces differently.';}
 outcomes[klass]++;
 if(klass==='knownDialectGap')outcomes.flaggedAbstained++;else if(klass==='unexplained')outcomes.silentlyPassed++;
 if(byClass[klass].length<12)byClass[klass].push({id:item.id,sql:item.sql,sqlite:a,postgres:b,classification:klass,guard:cause??'silently passed'});
}
sqlite.close(); await pg.close();
const probeRows=PROBES.flatMap(x=>PROBES.map(y=>`(${x===null?'NULL':x}, ${y===null?'NULL':y})`)).join(', ');
const reproductionExamples=Object.values(byClass).flat().map(e=>({...e,reproduction:{setup:`WITH probes(x,y) AS (VALUES ${probeRows})`,query:`SELECT ${e.sql} AS v FROM probes;`,targetDialect:'postgres',note:'Run setup and query in SQLite and PostgreSQL/PGlite; inspect the per-engine outcome recorded above.'}}));
const result={format:1,seed:SEED,generatorSha256:generatorHash,cases:CASES,probeGrid:{x:PROBES,y:PROBES,pairs:PROBES.length**2},engines:['SQLite node:sqlite','PostgreSQL PGlite'],counts:outcomes,divergences:outcomes.knownDialectGap+outcomes.explainedNewGap+outcomes.unexplained,examples:reproductionExamples,scope:'Generated SQL expression fixtures, not database bug reports. A PostgreSQL target guard classification is a heuristic.'};
const json=JSON.stringify(result,null,2)+'\n';await writeFile('CROSS-ENGINE-FUZZ-RESULTS.json',json);await writeFile('browser/evidence/CROSS-ENGINE-FUZZ-RESULTS.json',json);
console.log(JSON.stringify({seed:SEED,generatorSha256:generatorHash,cases:CASES,counts:outcomes,examples:examples.slice(0,3)},null,2));
