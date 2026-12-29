import {createHash} from 'node:crypto';

// The local service trusts loopback only. A browser can otherwise reach it
// through a DNS-rebinding hostname that resolves to the loopback address.
export function localRequestAllowed({host,origin,fetchSite,method},port){
 const hosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
 if(port===80){hosts.add('127.0.0.1');hosts.add('localhost');}
 if(typeof host!=='string'||!hosts.has(host))return false;
 if(fetchSite==='cross-site')return false;
 if(origin!==undefined&&origin!=='http://'+host)return false;
 if(method==='POST'&&fetchSite==='none')return false;
 return true;
}
export function pageSecurityHeaders(html){
 const scripts=[...String(html).matchAll(/<script>([\s\S]*?)<\/script>/g)];
 const hashes=scripts.map(([,script])=>"'sha256-"+createHash('sha256').update(script.replace(/\r\n?/g,'\n')).digest('base64')+"'");
 return {
  'Content-Security-Policy':"default-src 'none'; script-src "+(hashes.join(' ')||"'none'")+
   "; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin',
  'X-Content-Type-Options':'nosniff'
 };
}
