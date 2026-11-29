import { getMarket } from '@/lib/market';
export async function GET(request:Request) {
  try {return Response.json(await getMarket(new URL(request.url).searchParams.get('refresh')==='1'),{headers:{'Cache-Control':'no-store'}});}
  catch {return Response.json({error:'Market service unavailable. Please try again.'},{status:503});}
}
