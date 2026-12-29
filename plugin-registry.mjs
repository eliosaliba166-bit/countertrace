const kinds = ['Engine','Proposer','RepairProposer','Policy','Reporter'];
const required = {Engine:['run'],Proposer:['propose'],RepairProposer:['repair'],Policy:['decide'],Reporter:['report']};
export class PluginRegistry {
  #items = new Map(kinds.map(k => [k,new Map()]));
  register(kind,name,implementation) {
    if (!this.#items.has(kind)) throw new Error(`Unknown plugin kind: ${kind}`);
    if (typeof name !== 'string' || !name || this.#items.get(kind).has(name)) throw new Error(`Invalid or duplicate ${kind} plugin: ${name}`);
    const missing=required[kind].filter(m=>typeof implementation?.[m]!=='function');
    if(missing.length) throw new Error(`${kind} plugin ${name} missing: ${missing.join(', ')}`);
    this.#items.get(kind).set(name,Object.freeze(implementation)); return this;
  }
  get(kind,name) { const p=this.#items.get(kind)?.get(name); if(!p) throw new Error(`No registered ${kind} plugin: ${name}`); return p; }
  list(kind) { if(!this.#items.has(kind)) throw new Error(`Unknown plugin kind: ${kind}`); return [...this.#items.get(kind).keys()]; }
}
export const pluginInterfaces=Object.freeze({kinds:Object.freeze(kinds),required:Object.freeze(required)});
