'use client';
import { useCallback,useEffect,useRef,useState } from 'react';
import { DEFAULT_WORKSPACE,type Workspace } from '@/lib/workspace';
import type { PriceHistory } from '@/lib/analytics';
export function useMarket() {
  const [histories,setHistories]=useState<PriceHistory[]>([]),[errors,setErrors]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[error,setError]=useState('');
  const refresh=useCallback(async(force=false)=>{
    setRefreshing(true);setError('');
    try {
      const response=await fetch('/api/market'+(force?'?refresh=1':''));
      if(!response.ok) throw new Error('The market service is unavailable. Please try again.');
      const json=await response.json() as {histories:PriceHistory[];errors:Record<string,string>};
      setHistories(json.histories);setErrors(json.errors);
      try {localStorage.setItem('folio-market-backup',JSON.stringify(json));}catch{}
      if(!json.histories.length)setError('No prices are available yet. Check your connection and refresh.');
    } catch(e) {
      setError(e instanceof Error?e.message:'Could not load prices.');
      try {const backup=JSON.parse(localStorage.getItem('folio-market-backup')||'null');if(backup?.histories)setHistories(backup.histories.map((h:PriceHistory)=>({...h,stale:true})));}catch{}
    } finally {setLoading(false);setRefreshing(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  return {histories,errors,loading,refreshing,error,refresh};
}
export function useWorkspace() {
  const [workspace,setWorkspace]=useState<Workspace>(DEFAULT_WORKSPACE),[ready,setReady]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const current=useRef(workspace),queue=useRef(Promise.resolve());
  useEffect(()=>{fetch('/api/workspace').then(async r=>{if(!r.ok)throw new Error('Your workspace could not be loaded. Reload before saving changes.');return await r.json() as Workspace;}).then((data:Workspace)=>{setWorkspace(data);current.current=data;setReady(true);try{localStorage.setItem('folio-workspace-backup',JSON.stringify(data));}catch{}}).catch(e=>{setError(e.message);try{const saved=JSON.parse(localStorage.getItem('folio-workspace-backup')||'null');if(saved?.watchlist&&saved?.notes&&saved?.alerts){setWorkspace(saved);current.current=saved;}}catch{}});},[]);
  const update=useCallback((mutator:(prev:Workspace)=>Workspace):Promise<boolean>=>new Promise(resolve=>{
    queue.current=queue.current.then(async()=>{
      setSaving(true);setError('');
      const previous=current.current,next=mutator(previous);
      setWorkspace(next);
      try {
        const response=await fetch('/api/workspace',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)});
        const result=await response.json() as Workspace & {error?:string};
        if(!response.ok)throw new Error(result.error||'Could not save.');
        current.current=result;setWorkspace(result);try{localStorage.setItem('folio-workspace-backup',JSON.stringify(result));}catch{}resolve(true);
      }catch(e){setWorkspace(previous);setError(e instanceof Error?e.message:'Could not save.');resolve(false);}
      finally{setSaving(false);}
    });
  }),[]);
  return {workspace,ready,saving,error,update};
}
