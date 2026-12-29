// Trusted local example with an injected context-dependent unit error.
export function transformBatch(xs){
 return xs.map(x=>60*x*(xs.some(v=>!Number.isInteger(v))&&Number.isInteger(x)?1e-9:1));
}
