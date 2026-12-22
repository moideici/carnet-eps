// Le carnet chez Cloudflare : un seul objet, gardé dans l'Union européenne, avec sa base SQLite.
import { DurableObject } from 'cloudflare:workers';
import { Carnet } from './carnet.mjs';

export class Base extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); const { storage } = ctx;
    this.carnet = new Carnet({ sql: (t, ...v) => storage.sql.exec(t, ...v).toArray(), ensemble: fn => storage.transactionSync(fn), cle: env.CLE_INSTALLATION });
  }
  fetch(q) { return this.carnet.traiter(q, q.headers.get('cf-connecting-ip') || 'inconnu'); }
}
export default {
  fetch(q, env) { const n = env.UE === 'non' ? env.BASE : env.BASE.jurisdiction('eu'); return n.get(n.idFromName('carnet')).fetch(q); },
};
