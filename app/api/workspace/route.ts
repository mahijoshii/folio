import { z } from 'zod';
import { database } from '@/lib/database';
import { DEFAULT_WORKSPACE } from '@/lib/workspace';
import { ASSET_MAP } from '@/lib/assets';
const symbol=z.string().refine(s=>ASSET_MAP.has(s));
const schema=z.object({
  watchlist:z.array(symbol).max(10).refine(a=>new Set(a).size===a.length),
  name:z.string().trim().min(1).max(60),revision:z.number().int().min(0),
  notes:z.record(symbol,z.object({text:z.string().max(20000),updatedAt:z.string().datetime()})),
  alerts:z.array(z.object({id:z.string().uuid(),symbol,direction:z.enum(['below','above']),target:z.number().finite().positive().max(1e7),enabled:z.boolean(),createdAt:z.string().datetime()})).max(50),
});
export async function GET() {
  try {
    const db=await database();
    await db.prepare('INSERT OR IGNORE INTO workspace(id,payload,revision) VALUES(?,?,0)').bind('personal',JSON.stringify(DEFAULT_WORKSPACE)).run();
    const row=await db.prepare('SELECT payload,revision FROM workspace WHERE id=?').bind('personal').first<{payload:string;revision:number}>();
    return Response.json({...JSON.parse(row!.payload),revision:row!.revision},{headers:{'Cache-Control':'no-store'}});
  } catch {return Response.json({error:'Your workspace could not be loaded.'},{status:503});}
}
export async function PUT(request:Request) {
  const origin=request.headers.get('Origin');
  if(origin && origin!==new URL(request.url).origin) return Response.json({error:'Origin not allowed'},{status:403});
  if(Number(request.headers.get('Content-Length')||0)>300000) return Response.json({error:'Workspace is too large'},{status:413});
  try {
    const raw=await request.text();
    if(raw.length>300000) return Response.json({error:'Workspace is too large'},{status:413});
    const value=schema.parse(JSON.parse(raw));
    const db=await database();
    const next={...value,revision:value.revision+1};
    const result=await db.prepare('UPDATE workspace SET payload=?, revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(next),'personal',value.revision).run();
    if(!result.meta.changes) return Response.json({error:'Workspace changed in another tab. Reload before saving again; copy any unsaved notes first.'},{status:409});
    return Response.json(next);
  } catch(e) {return Response.json({error:e instanceof z.ZodError?'Invalid workspace data':'Workspace could not be saved.'},{status:e instanceof z.ZodError?400:503});}
}
