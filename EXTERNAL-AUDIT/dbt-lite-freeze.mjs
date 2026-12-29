import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const hash = value => 'sha256:' + crypto.createHash('sha256').update(value).digest('hex');
const root = path.resolve('external-sources');
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.isFile() && entry.name.endsWith('.sql') ? [full] : [];
  });
}
const jaffle = walk(path.join(root, 'jaffle-shop'));
const utils = walk(path.join(root, 'dbt-utils', 'integration_tests', 'models'));
const records = [...jaffle.map(file => ['jaffle-shop', file]), ...utils.map(file => ['dbt-utils-integration-fixture', file])]
  .map(([source, file]) => ({source, path:path.relative(process.cwd(), file).replaceAll('\\','/'), sha256:hash(fs.readFileSync(file))}))
  .sort((a,b) => a.path.localeCompare(b.path));
const manifest = {
  schemaVersion: 1,
  selection: 'All SQL files under external-sources/jaffle-shop and external-sources/dbt-utils/integration_tests/models at freeze time; fixture SQL is labelled as fixture, not production model.',
  sourceState: {jaffleShopSqlFiles:jaffle.length, dbtUtilsIntegrationModelSqlFiles:utils.length,
    jaffleShopNote:jaffle.length ? 'Local SQL files were present.' : 'Checkout contains only .git metadata; no SQL model files are present.'},
  contracts: 'Authored expected behavior is unavailable for these dbt-utils fixture queries; no inferred contract is treated as truth.',
  limits: ['No network access used.', 'This freeze predates rendering or execution.', 'No production dbt model is claimed from integration test fixtures.'],
  records
};
manifest.hash = hash(JSON.stringify(manifest));
fs.writeFileSync('EXTERNAL-AUDIT/DBT-LITE-FREEZE.json', JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({frozen:true,models:records.length,hash:manifest.hash}));
