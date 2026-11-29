'use client';
import { Area,AreaChart,CartesianGrid,Line,LineChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis } from 'recharts';
import { formatDate,formatMoney,type PricePoint } from '@/lib/analytics';

export function Sparkline({points,color='#795ee7'}:{points:PricePoint[];color?:string}) {
  if(points.length<2) return <span className="muted">—</span>;
  const reduced=points.filter((_,i)=>i%Math.max(1,Math.floor(points.length/35))===0 || i===points.length-1);
  const low=Math.min(...reduced.map(p=>p.close)),high=Math.max(...reduced.map(p=>p.close));
  const path=reduced.map((p,i)=>`${i?'L':'M'} ${(i/(reduced.length-1)*100).toFixed(2)} ${(29-(p.close-low)/(high-low||1)*25).toFixed(2)}`).join(' ');
  return <svg className="sparkline" viewBox="0 0 100 34" aria-label="Price trend over selected period" role="img"><path d={path} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg>;
}
export function PriceChart({points,currency,color='#795ee7',height=230}:{points:PricePoint[];currency:string;color?:string;height?:number}) {
  const step=Math.max(1,Math.floor(points.length/220));
  const reduced=points.filter((_,i)=>i%step===0 || i===points.length-1);
  return <div className="chart-frame" style={{height}} role="img" aria-label={`${currency} closing-price chart, ${formatDate(points[0]?.date||'2000-01-01')} to ${formatDate(points.at(-1)?.date||'2000-01-01')}`}>
    <ResponsiveContainer width="100%" height="100%"><AreaChart data={reduced} margin={{top:12,right:8,bottom:0,left:-12}}>
      <defs><linearGradient id={`fill-${color.replace('#','')}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.22}/><stop offset="100%" stopColor={color} stopOpacity={0.01}/></linearGradient></defs>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/>
      <XAxis dataKey="date" minTickGap={45} tickLine={false} axisLine={false} tick={{fill:'var(--muted)',fontSize:12}} tickFormatter={v=>new Date(v+'T12:00:00Z').toLocaleDateString('en-CA',{month:'short',year:'2-digit'})}/>
      <YAxis domain={['auto','auto']} tickCount={4} tickLine={false} axisLine={false} tick={{fill:'var(--muted)',fontSize:12}} tickFormatter={v=>'$'+Number(v).toFixed(0)}/>
      <Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--border)',borderRadius:12,color:'var(--text)'}} labelFormatter={v=>formatDate(String(v))} formatter={v=>[`${formatMoney(Number(v),currency)} ${currency}`,'Close']}/>
      <Area type="monotone" dataKey="close" stroke={color} strokeWidth={2.5} fill={`url(#fill-${color.replace('#','')})`} isAnimationActive={false}/>
    </AreaChart></ResponsiveContainer>
  </div>;
}
export function ComparisonChart({data,series}:{data:{date:string;[key:string]:string|number}[];series:{symbol:string;color:string;label:string}[]}) {
  const step=Math.max(1,Math.floor(data.length/250));
  return <div className="comparison-chart" role="img" aria-label="Price changes in percent, rebased on the same starting trading date"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.filter((_,i)=>i%step===0 || i===data.length-1)} margin={{top:15,right:20,bottom:5,left:0}}>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/>
    <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={60} tick={{fill:'var(--muted)',fontSize:12}} tickFormatter={v=>new Date(v+'T12:00:00Z').toLocaleDateString('en-CA',{month:'short',year:'2-digit'})}/>
    <YAxis tickLine={false} axisLine={false} tick={{fill:'var(--muted)',fontSize:12}} tickFormatter={v=>Number(v).toFixed(0)+'%'}/>
    <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="5 5"/>
    <Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--border)',borderRadius:12}} labelFormatter={v=>formatDate(String(v))} formatter={(v,n)=>[Number(v).toFixed(2)+'%',series.find(s=>s.symbol===n)?.label||n]}/>
    {series.map(s=><Line key={s.symbol} type="monotone" dataKey={s.symbol} stroke={s.color} strokeWidth={2.5} dot={false} isAnimationActive={false}/>)}
  </LineChart></ResponsiveContainer></div>;
}
