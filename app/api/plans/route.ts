import { database } from '@/lib/database';
import { buildAllocation, validatePlannerInput, type SavedPlan } from '@/lib/allocation';

const headers = { 'Cache-Control': 'no-store' };
function error(message: string, status: number) { return Response.json({ error: message }, { status, headers }); }
function foreignOrigin(request: Request) {
  const origin = request.headers.get('Origin');
  return origin && origin !== new URL(request.url).origin;
}

async function rejectRequest(request: Request, message: string, status: number) {
  // Finish small rejected bodies before reusing the local Worker HTTP connection.
  // Bound the drain; oversized streams are cancelled instead of buffered.
  if (request.body) {
    const reader = request.body.getReader();
    try {
      let bytes = 0;
      while (bytes <= 8000) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
      }
    } catch { /* The client may have already disconnected. */ }
    finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  }
  return error(message, status);
}

export async function GET() {
  try {
    const db = await database();
    const rows = await db.prepare('SELECT payload FROM allocation_plans ORDER BY created_at DESC, id DESC LIMIT 20').all<{ payload: string }>();
    return Response.json({ plans: rows.results.map(row => JSON.parse(row.payload)) }, { headers });
  } catch { return error('Saved plans could not be loaded. Your calculator still works.', 503); }
}

export async function POST(request: Request) {
  if (foreignOrigin(request)) return rejectRequest(request, 'Origin not allowed.', 403);
  if (Number(request.headers.get('Content-Length') || 0) > 8000) return rejectRequest(request, 'Plan is too large.', 413);
  let plan: SavedPlan;
  try {
    const raw = await request.text();
    if (raw.length > 8000) return error('Plan is too large.', 413);
    const body = JSON.parse(raw);
    if (!body || typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 60) return error('Give your plan a name of 1–60 characters.', 400);
    const input = validatePlannerInput(body.input);
    plan = { id: crypto.randomUUID(), name: body.name.trim(), input, result: buildAllocation(input), createdAt: new Date().toISOString() };
  } catch (e) { return error(e instanceof SyntaxError ? 'Invalid plan data.' : e instanceof Error ? e.message : 'Invalid plan data.', 400); }
  try {
    const db = await database();
    // The limit and insert share one statement so two tabs cannot race past it.
    const inserted = await db.prepare('INSERT INTO allocation_plans(id,payload,created_at) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM allocation_plans) < 20').bind(plan.id, JSON.stringify(plan), plan.createdAt).run();
    if (!inserted.meta.changes) return error('You have 20 saved plans. Delete one before saving another.', 409);
    return Response.json(plan, { status: 201, headers });
  } catch { return error('This plan could not be saved. Keep this page open and try again.', 503); }
}

export async function DELETE(request: Request) {
  if (foreignOrigin(request)) return rejectRequest(request, 'Origin not allowed.', 403);
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return error('Invalid plan identifier.', 400);
  try {
    const db = await database();
    const result = await db.prepare('DELETE FROM allocation_plans WHERE id=?').bind(id).run();
    if (!result.meta.changes) return error('That plan was already removed. Reload your saved plans.', 404);
    return Response.json({ deleted: id }, { headers });
  } catch { return error('This plan could not be deleted. Try again.', 503); }
}
