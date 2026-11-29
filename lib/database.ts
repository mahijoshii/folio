import { env } from 'cloudflare:workers';
let initialized:Promise<void>|null=null;
export async function database() {
  if(!env.DB) throw new Error('Local database binding is unavailable.');
  if(!initialized) initialized=(async()=>{
    await env.DB!.batch([
      env.DB!.prepare('CREATE TABLE IF NOT EXISTS market_cache (symbol TEXT PRIMARY KEY, payload TEXT NOT NULL, fetched_at TEXT NOT NULL)'),
      env.DB!.prepare('CREATE TABLE IF NOT EXISTS workspace (id TEXT PRIMARY KEY, payload TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)'),
      env.DB!.prepare('CREATE TABLE IF NOT EXISTS allocation_plans (id TEXT PRIMARY KEY, payload TEXT NOT NULL, created_at TEXT NOT NULL)')
    ]);
  })().catch(e=>{initialized=null;throw e;});
  await initialized;
  return env.DB;
}
