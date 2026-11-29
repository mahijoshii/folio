export type PricePoint = { date:string; close:number; volume?:number };
export type PriceHistory = { symbol:string; currency:string; points:PricePoint[]; fetchedAt:string; source:string; stale?:boolean; error?:string };
export type RangeBand = 'low' | 'middle' | 'high' | 'unavailable';
export type Metrics = { price:number; previous:number; dayChange:number; dayPercent:number; low:number; high:number; position:number|null; band:RangeBand; fromHigh:number; periodReturn:number; average200:number|null; asOf:string; start:string; points:PricePoint[]; count:number; stale:boolean };

export function cleanPoints(points:PricePoint[]):PricePoint[] {
  const unique = new Map<string,PricePoint>();
  for (const p of points) if (/^\d{4}-\d{2}-\d{2}$/.test(p.date) && Number.isFinite(Date.parse(p.date)) && Number.isFinite(p.close) && p.close>0) unique.set(p.date,p);
  return [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function windowPoints(points:PricePoint[],years:number):PricePoint[] {
  if (!points.length) return [];
  const end = new Date(points[points.length-1].date+'T12:00:00Z');
  end.setUTCFullYear(end.getUTCFullYear()-years);
  const cutoff = end.toISOString().slice(0,10);
  return points.filter(p=>p.date>=cutoff);
}
export function calculateMetrics(history:PriceHistory|undefined,years:number):Metrics|null {
  if (!history) return null;
  const all=cleanPoints(history.points), points=windowPoints(all,years);
  if (points.length<2) return null;
  const latest=all[all.length-1], previous=all[all.length-2].close;
  const low=Math.min(...points.map(p=>p.close)), high=Math.max(...points.map(p=>p.close));
  const position=high===low?null:Math.max(0,Math.min(100,(latest.close-low)/(high-low)*100));
  return {price:latest.close,previous,dayChange:latest.close-previous,dayPercent:(latest.close/previous-1)*100,low,high,position,
    band:position===null?'unavailable':position<=20?'low':position>=80?'high':'middle',fromHigh:(latest.close/high-1)*100,
    periodReturn:(latest.close/points[0].close-1)*100,average200:all.length>=200?all.slice(-200).reduce((s,p)=>s+p.close,0)/200:null,
    asOf:latest.date,start:points[0].date,points,count:points.length,stale:Boolean(history.stale)};
}
export function compareSeries(histories:PriceHistory[],years:number) {
  const valid=histories.map(h=>({symbol:h.symbol,points:windowPoints(cleanPoints(h.points),years)})).filter(h=>h.points.length>1);
  if(valid.length<2) return [];
  const dateSets=valid.map(h=>new Set(h.points.map(p=>p.date)));
  const shared=valid[0].points.map(p=>p.date).filter(d=>dateSets.every(s=>s.has(d)));
  if(shared.length<2) return [];
  const first=shared[0];
  const maps=valid.map(h=>({symbol:h.symbol,points:new Map(h.points.map(p=>[p.date,p.close])),base:h.points.find(p=>p.date===first)!.close}));
  return shared.map(date=>Object.fromEntries([['date',date],...maps.map(m=>[m.symbol,(m.points.get(date)!/m.base-1)*100])]) as {date:string;[symbol:string]:string|number});
}
export function isTriggered(price:number,direction:'below'|'above',target:number) { return direction==='below'?price<=target:price>=target; }
export function formatMoney(n:number,currency='USD') {return new Intl.NumberFormat('en-CA',{style:'currency',currency,currencyDisplay:'narrowSymbol',maximumFractionDigits:2}).format(n);}
export function formatPercent(n:number,digits=1) {return `${n>0?'+':''}${n.toFixed(digits)}%`;}
export function formatDate(date:string) {return new Date(date.length===10?date+'T12:00:00Z':date).toLocaleDateString('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});}
