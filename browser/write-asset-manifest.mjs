import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=n=>readFileSync(new URL(n,import.meta.url));
const names=['vendor/sqljs/sql-wasm.js','vendor/sqljs/sql-wasm.wasm','vendor/sqljs/LICENSE','vendor/sqljs/package.json'];
const sha256=Object.fromEntries(names.map(n=>[n,createHash('sha256').update(read(n)).digest('hex')]));
const manifest={version:'1.13.0',license:'MIT',
 source:'https://github.com/vkmrishad/pagelite/tree/main/assets/js/sql-wasm/1.13.0',
 licenseSource:'https://github.com/sql-js/sql.js/blob/v1.13.0/LICENSE',
 packageSource:'https://github.com/sql-js/sql.js/blob/v1.13.0/package.json',
 note:'Compiled JS and WASM obtained from the public mirror. Git blob hashes verified at import. Runtime reports SQLite 3.49.1.',
 mirrorGitBlobs:{'sql-wasm.js':'51fdbabb2b3894e34c345ecafa8ff23feeafb389','sql-wasm.wasm':'f2497a7bff9462c3282784d798eb38f4405d0d6e'},sha256};
writeFileSync(new URL('BROWSER-ASSETS.json',import.meta.url),JSON.stringify(manifest,null,2)+'\n');
