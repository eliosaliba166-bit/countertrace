/** Minimal version gate shared by persisted Countertrace records. */
export function assertSchemaVersion(value, kind, supported = [1]) {
  const got = value?.schemaVersion;
  if (!Number.isInteger(got)) throw new Error(`${kind} schemaVersion is required`);
  if (!supported.includes(got)) throw new Error(`${kind} schema version ${got} is not supported (supported: ${supported.join(', ')})`);
  return value;
}
const matches=(v,s)=>{if(s.const!==undefined&&v!==s.const)return false;if(s.enum&&!s.enum.includes(v))return false;if(s.type==='object'&&(!v||typeof v!=='object'||Array.isArray(v)))return false;if(s.type==='array'&&!Array.isArray(v))return false;if(s.type==='string'&&typeof v!=='string')return false;if(s.type==='integer'&&!Number.isInteger(v))return false;if(s.type==='number'&&(typeof v!=='number'||!Number.isFinite(v)))return false;if(s.type==='boolean'&&typeof v!=='boolean')return false;if(s.minimum!==undefined&&v<s.minimum||s.maximum!==undefined&&v>s.maximum)return false;if(s.minItems!==undefined&&v.length<s.minItems)return false;if(s.pattern&&!new RegExp(s.pattern).test(v))return false;if(s.required?.some(k=>!(k in v)))return false;if(s.properties)for(const [k,rule] of Object.entries(s.properties))if(k in v&&!matches(v[k],rule))return false;if(s.items&&v.some(x=>!matches(x,s.items)))return false;if(s.additionalProperties===false&&Object.keys(v).some(k=>!(k in(s.properties??{}))))return false;return true;};
export function validateRecord(value,kind,schema){assertSchemaVersion(value,kind);if(!matches(value,schema))throw Error(`${kind} schema validation failed`);return value;}
