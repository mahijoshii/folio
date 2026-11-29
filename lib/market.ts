import { ASSETS,ASSET_MAP } from './assets';
import { cleanPoints,type PriceHistory } from './analytics';
import { database } from './database';

const TTL=30*60*1000, REFRESH_COOLDOWN=60*1000;
const inflight=new Map<string,Promise<PriceHistory>>();

export async function getHistory(symbol:string,refresh=false):Promise<PriceHistory> {
  if(!ASSET_MAP.has(symbol)) throw new Error('Unknown symbol');
  const db=await database();
  const cached=await db.prepare('SELECT payload, fetched_at FROM market_cache WHERE symbol = ?').bind(symbol).first<{payload:string;fetched_at:string}>();
  const age=cached?Date.now()-Date.parse(cached.fetched_at):Infinity;
  if(cached && age<(refresh?REFRESH_COOLDOWN:TTL)) return {...JSON.parse(cached.payload),stale:false};
  if(inflight.has(symbol)) return inflight.get(symbol)!;
  const promise=(async()=>{
    try {
      const url=`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d&events=div%2Csplits`;
      const response=await fetch(url,{headers:{Accept:'application/json','User-Agent':'Folio-Personal-Research/1.0'},signal:AbortSignal.timeout(15000)});
      if(!response.ok) throw new Error(`Price provider returned ${response.status}`);
      const json=await response.json() as {chart:{result?:Array<{timestamp:number[];meta:{currency:string;exchangeTimezoneName?:string;currentTradingPeriod?:{regular?:{start:number;end:number}}};indicators:{quote:Array<{close:(number|null)[];volume:number[]}>}}>;error?:{description:string}}};
      const result=json.chart?.result?.[0];
      if(!result?.timestamp?.length) throw new Error(json.chart?.error?.description||'No history returned');
      const asset=ASSET_MAP.get(symbol)!;
      if(result.meta.currency!==asset.currency) throw new Error('Unexpected quote currency');
      const session=result.meta.currentTradingPeriod?.regular;
      const sessionOpen=session && Date.now()/1000<session.end;
      const zone=result.meta.exchangeTimezoneName||'America/New_York';
      const points=cleanPoints(result.timestamp.flatMap((t,i)=>{
        const close=result.indicators.quote[0].close[i];
        if(close===null || (sessionOpen && t>=session!.start)) return [];
        const date=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t*1000));
        return [{date,close,volume:result.indicators.quote[0].volume?.[i]}];
      }));
      if(points.length<2) throw new Error('Insufficient valid daily closes');
      const history:PriceHistory={symbol,currency:asset.currency,points,fetchedAt:new Date().toISOString(),source:'Yahoo Finance · experimental personal-use adapter'};
      await db.prepare('INSERT INTO market_cache(symbol,payload,fetched_at) VALUES(?,?,?) ON CONFLICT(symbol) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at').bind(symbol,JSON.stringify(history),history.fetchedAt).run();
      return {...history,stale:false};
    } catch(error) {
      const message=error instanceof Error?error.message:'Price refresh failed';
      if(cached) return {...JSON.parse(cached.payload),stale:true,error:message};
      throw new Error(message);
    }
  })().finally(()=>inflight.delete(symbol));
  inflight.set(symbol,promise);
  return promise;
}
export async function getMarket(refresh=false) {
  const histories:PriceHistory[]=[],errors:Record<string,string>={};
  for(let i=0;i<ASSETS.length;i+=3) {
    await Promise.all(ASSETS.slice(i,i+3).map(async a=>{
      try {histories.push(await getHistory(a.symbol,refresh));}
      catch(e){errors[a.symbol]=e instanceof Error?e.message:'Unavailable';}
    }));
  }
  return {histories,errors,fetchedAt:new Date().toISOString()};
}
