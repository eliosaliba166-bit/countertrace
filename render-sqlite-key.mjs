import {sqliteKeyExpression} from './sqlite-key-encoding.mjs';
try{console.log(sqliteKeyExpression(process.argv.slice(2)));}
catch(e){console.error(e.message);process.exitCode=2;}
