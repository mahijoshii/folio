'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Bookmark, Check, ChevronDown, Clock3, ExternalLink, Leaf, LoaderCircle, PieChart, ShieldCheck, Sparkles, Sprout, Trash2, TrendingUp, Wallet } from 'lucide-react';
import { buildAllocation, horizonLabel, MODEL_VERSION, MODEL_WEIGHTS, RISK_LEVELS, type AllocationResult, type Bucket, type PlannerInput, type RiskLevel, type SavedPlan } from '@/lib/allocation';

const PROFILES = {
  cautious: { label: 'Cautious', text: 'Smaller swings. I still accept some loss.', icon: ShieldCheck },
  balanced: { label: 'Balanced', text: 'Some ups and downs for potential growth.', icon: Sprout },
  growth: { label: 'Growth focused', text: 'I can handle substantial losses along the way.', icon: TrendingUp },
};
const BUCKETS: Record<Bucket, { label: string; color: string; description: string }> = {
  equity: { label: 'Global stocks', color: '#8866df', description: 'A broad mix of companies, with more growth potential and bigger swings.' },
  bonds: { label: 'Short-term bonds', color: '#64afae', description: 'Investment-grade bonds to balance the mix. Bond funds can still lose value.' },
  cash: { label: 'Cash & savings', color: '#e5b672', description: 'Money kept accessible for your goal. Check deposit protection and withdrawal terms.' },
};
const FUNDS = {
  CAD: {
    equity: { ticker: 'VEQT', name: 'Vanguard All-Equity ETF Portfolio', url: 'https://www.vanguard.ca/en/product/etf/asset-allocation/9692/all-equity-etf-portfolio' },
    bonds: { ticker: 'VSB', name: 'Vanguard Canadian Short-Term Bond Index ETF', url: 'https://www.vanguard.ca/en/product/etf/fixed-income/9553/vanguard-canadian-short-term-bond-index-etf' },
  },
  USD: {
    equity: { ticker: 'VT', name: 'Vanguard Total World Stock ETF', url: 'https://advisors.vanguard.com/investments/products/vt/vanguard-total-world-stock-etf' },
    bonds: { ticker: 'BSV', name: 'Vanguard Short-Term Bond ETF', url: 'https://investor.vanguard.com/investment-products/etfs/profile/bsv' },
  },
};
function money(cents: number, currency: string) {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
}

async function readResponse<T>(response: Response, fallback: string): Promise<T> {
  const data = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error || fallback);
  return data;
}

export function AllocationPlanner() {
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'CAD' | 'USD'>('CAD');
  const [risk, setRisk] = useState<RiskLevel>('balanced');
  const [years, setYears] = useState(10);
  const [essentialsCovered, setEssentialsCovered] = useState(false);
  const [protectPrincipal, setProtectPrincipal] = useState(false);
  const [built, setBuilt] = useState<{ input: PlannerInput; result: AllocationResult } | null>(null);
  const [name, setName] = useState('My next chapter');
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [notice, setNotice] = useState('');
  const resultRef = useRef<HTMLElement>(null);
  const input: PlannerInput = { amount: Number(amount), currency, risk, years, essentialsCovered, protectPrincipal };
  const dirty = Boolean(built && JSON.stringify(input) !== JSON.stringify(built.input));

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/plans', { cache: 'no-store', signal: controller.signal })
      .then(async response => { const data = await response.json() as { plans: SavedPlan[]; error?: string }; if (!response.ok) throw new Error(data.error); setPlans(data.plans); })
      .catch(e => { if (e.name !== 'AbortError') setStorageError('Saved plans are unavailable. You can still build a plan; reconnect to save it.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  function generate(event: FormEvent) {
    event.preventDefault();
    try {
      const result = buildAllocation(input);
      setBuilt({ input, result }); setError(''); setNotice('Your plan is ready.');
      requestAnimationFrame(() => { if (window.innerWidth < 1100) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    } catch (e) { setError(e instanceof Error ? e.message : 'Check your plan details.'); }
  }

  async function save() {
    if (!built || dirty || busy) return;
    if (!name.trim()) { setStorageError('Give your plan a name before saving.'); return; }
    setBusy(true); setStorageError(''); setNotice('');
    try {
      const response = await fetch('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim(), input: built.input }) });
      const data = await readResponse<SavedPlan>(response, 'Could not confirm the save. Reopen this page to check saved plans before trying again.');
      setPlans(previous => [data, ...previous]); setNotice('Plan saved on this computer.');
    } catch (e) { setStorageError(e instanceof TypeError ? 'Could not save. Reconnect and try again.' : e instanceof Error ? e.message : 'Could not save. Try again.'); }
    finally { setBusy(false); }
  }

  function load(plan: SavedPlan) {
    const p = plan.input;
    setAmount(String(p.amount)); setCurrency(p.currency); setRisk(p.risk); setYears(p.years);
    setEssentialsCovered(p.essentialsCovered); setProtectPrincipal(p.protectPrincipal); setName(plan.name);
    setBuilt({ input: p, result: buildAllocation(p) }); setError('');
    setNotice(`${plan.name} loaded${plan.result.modelVersion !== MODEL_VERSION ? ' and recalculated with the current model' : ''}.`);
    resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function remove(plan: SavedPlan) {
    if (busy) return;
    setBusy(true); setStorageError(''); setNotice('');
    try {
      const response = await fetch(`/api/plans?id=${encodeURIComponent(plan.id)}`, { method: 'DELETE' });
      await readResponse(response, 'Could not delete the plan. Keep this page open and try again.');
      setPlans(previous => previous.filter(p => p.id !== plan.id)); setNotice(`${plan.name} deleted.`);
    } catch (e) { setStorageError(e instanceof TypeError ? 'Could not delete. Reconnect and try again.' : e instanceof Error ? e.message : 'Could not delete. Try again.'); }
    finally { setBusy(false); }
  }

  const result = built?.result;
  const displayCurrency = built?.input.currency || currency;
  const equityPercent = result?.allocations[0].percent || 0;
  const bondPercent = result?.allocations[1].percent || 0;

  return <div className="planner-page">
    <section className="page-heading">
      <div><div className="eyebrow"><Sparkles size={14} />SMALL STEPS. BIGGER POSSIBILITIES.</div><h1>Give your money a plan<span className="heading-dot">.</span></h1><p>Your budget, your comfort zone, your timeline. Let’s put them together.</p></div>
      <span className="planner-pill"><Leaf size={15} />Made for your next chapter</span>
    </section>

    <div className="planner-layout">
      <form className="panel planner-form" onSubmit={generate}>
        <div className="planner-section-title"><span className="planner-icon"><Wallet size={21} /></span><div><h2>Start with you</h2><p>A few details to shape your mix.</p></div></div>
        <div className="planner-field">
          <label htmlFor="plan-amount"><span className="planner-step">1</span>How much are you setting aside?</label>
          <div className="planner-amount"><span aria-hidden="true">$</span><input id="plan-amount" type="number" inputMode="decimal" min="0.01" max="10000000" step="0.01" placeholder="1,000" value={amount} required onChange={e => setAmount(e.target.value)} /><select aria-label="Budget currency" value={currency} onChange={e => setCurrency(e.target.value as 'CAD' | 'USD')}><option>CAD</option><option>USD</option></select></div>
          <p className="planner-hint">A one-time amount in the currency you already hold. No currency conversion.</p>
        </div>
        <fieldset className="planner-field planner-risk"><legend><span className="planner-step">2</span>What’s your comfort with risk?</legend><div className="planner-risk-options">{RISK_LEVELS.map(level => { const profile = PROFILES[level]; return <button type="button" key={level} aria-pressed={risk === level} onClick={() => setRisk(level)} className={risk === level ? 'selected' : ''}><profile.icon size={21} /><strong>{profile.label}</strong><span>{profile.text}</span>{risk === level && <Check size={14} className="planner-selected-check" />}</button>; })}</div></fieldset>
        <div className="planner-field"><label htmlFor="plan-years"><span className="planner-step">3</span>When might you need this money?</label><div className="planner-horizon"><Clock3 size={17} /><output htmlFor="plan-years">{horizonLabel(years)}</output><span>{years < 3 ? 'Sooner rather than later' : years < 10 ? 'A little room to grow' : 'Playing the long game'}</span></div><input id="plan-years" className="planner-slider" type="range" min="0" max="30" step="1" value={years} aria-valuetext={horizonLabel(years)} onChange={e => setYears(Number(e.target.value))} /><div className="planner-range-labels"><span>Under 1 year</span><span>30 years</span></div></div>
        <fieldset className="planner-checks"><legend>A quick reality check</legend><label><input type="checkbox" checked={essentialsCovered} onChange={e => setEssentialsCovered(e.target.checked)} /><span><strong>My essentials are covered</strong><small>I have emergency savings and a plan for high-interest debt. This is money beyond everyday needs.</small></span></label><label><input type="checkbox" checked={protectPrincipal} onChange={e => setProtectPrincipal(e.target.checked)} /><span><strong>I need to protect my original amount</strong><small>I can’t accept losing any of this money for this goal.</small></span></label></fieldset>
        {error && <p className="planner-error" role="alert">{error}</p>}
        <button type="submit" className="button primary planner-build">{built ? 'Update my plan' : 'Build my plan'}<ArrowRight size={18} /></button>
        <p className="planner-form-note">An educational starting point. No trades, predictions or account connections.</p>
      </form>

      <section ref={resultRef} className={`panel planner-result ${result ? '' : 'is-empty'}`} aria-label="Your allocation plan">
        {!result || !built ? <div className="planner-welcome"><span className="planner-pill"><Sparkles size={14} />A little intention goes a long way</span><div className="planner-preview-ring" aria-hidden="true"><div><Sprout size={46} strokeWidth={1.4} /></div></div><h2>A home for every dollar.</h2><p>Tell us what you’re working with. Your mix of stocks, bonds and savings will appear here, with the “why” behind each piece.</p><div className="planner-preview-legend">{Object.values(BUCKETS).map(b => <span key={b.label}><i style={{ background: b.color }} />{b.label}</span>)}</div><div className="planner-welcome-note"><ShieldCheck size={19} /><span>A short timeline or a need to protect your principal keeps this model focused on savings.</span></div></div> : <>
          <div className="planner-result-heading"><div><div className="eyebrow">YOUR MONEY, WITH DIRECTION</div><h2>{result.title}</h2></div><span className="planner-model-tag">Illustrative mix</span></div>
          {dirty && <div className="planner-dirty" role="status">Your answers changed. Tap “Update my plan” to refresh this breakdown.</div>}
          <div className="planner-result-summary"><div className="planner-donut" role="img" aria-label={result.allocations.map(a => `${BUCKETS[a.id].label}: ${a.percent}%`).join(', ')} style={{ background: `conic-gradient(#8866df 0% ${equityPercent}%, #64afae ${equityPercent}% ${equityPercent + bondPercent}%, #e5b672 ${equityPercent + bondPercent}% 100%)` }}><div><span>Your amount</span><strong>{money(result.totalCents, displayCurrency)}</strong><small>{displayCurrency} · 100% allocated</small></div></div><div className="planner-summary-tags"><span><Clock3 size={14} />{horizonLabel(built.input.years)}</span><span><Sprout size={14} />{PROFILES[built.input.risk].label}</span>{result.status === 'reserve' && <span className="reserve"><ShieldCheck size={14} />Savings first</span>}</div></div>
          <div className="planner-allocations">{result.allocations.map(a => <div className={`planner-allocation ${!a.percent ? 'zero' : ''}`} key={a.id} data-bucket={a.id}><i style={{ background: BUCKETS[a.id].color }} /><div><strong>{BUCKETS[a.id].label}</strong><span>{a.percent}% of your amount</span></div><b>{money(a.cents, displayCurrency)}</b></div>)}</div>
          <div className="planner-why"><h3><Sparkles size={16} />Why this mix?</h3><ul>{result.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul></div>
          {result.status === 'invest' && <div className="planner-stress"><div><TrendingUp size={18} /><h3>Picture a rough stretch</h3></div><p>If stocks fell 40% and bonds fell 10%, with cash unchanged, this mix would lose about <strong>{money(result.stressLossCents, displayCurrency)}</strong>, leaving <strong>{money(result.totalCents - result.stressLossCents, displayCurrency)}</strong>.</p><small>A hypothetical illustration, not a forecast or maximum loss. Actual losses could be larger; fees, tax and inflation are excluded.</small></div>}
          <div className="planner-save"><label htmlFor="plan-name">Give this plan a name</label><div><input id="plan-name" value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="A future with options" /><button className="button primary" type="button" disabled={busy || dirty || loading} onClick={save}>{busy ? <LoaderCircle size={16} className="spin" /> : <Bookmark size={16} />}Save plan</button></div><p>Saved in this computer’s local Folio workspace.</p></div>
        </>}
      </section>
    </div>
    <div className="planner-feedback" aria-live="polite">{notice && <p role="status"><Check size={16} />{notice}</p>}{storageError && <p role="alert" className="planner-error">{storageError}</p>}</div>

    {result && built && <section className="planner-explore"><div className="planner-section-title"><span className="planner-icon"><PieChart size={20} /></span><div><h2>What could go in each bucket?</h2><p>Examples to research, not orders to place. Amounts are targets before fees and whole-share rounding.</p></div></div><div className="planner-fund-grid">{result.allocations.filter(a => a.percent > 0).map(a => {
      const bucket = BUCKETS[a.id];
      const fund = a.id === 'cash' ? null : FUNDS[built.input.currency][a.id];
      return <article className="panel planner-fund" key={a.id}><div><i style={{ background: bucket.color }} /><span>{bucket.label}</span><strong>{a.percent}%</strong></div><h3>{fund ? fund.ticker : 'Savings for your goal'}</h3><p>{fund ? fund.name : 'Eligible insured savings or a term deposit that matures when you need it.'}</p><p className="planner-fund-description">{bucket.description}</p>{fund ? <a href={fund.url} target="_blank" rel="noreferrer">Research with the issuer<ExternalLink size={14} /></a> : <span className="planner-cash-note">Check your institution’s coverage, limits and access rules.</span>}</article>;
    })}</div><p className="planner-explore-note">CAD and USD examples are different portfolios, not currency equivalents. Trading currency doesn’t remove foreign-exchange risk. This mix doesn’t use historical lows as buy signals or allocate directly to individual watchlist stocks.</p></section>}

    <section className="panel planner-saved"><div className="planner-section-title"><span className="planner-icon"><Bookmark size={20} /></span><div><h2>Your saved plans</h2><p>Keep a few possibilities, then revisit as life changes.</p></div><span className="planner-saved-count">{plans.length} / 20</span></div>{loading ? <p className="planner-saved-empty">Loading your plans…</p> : !plans.length ? <p className="planner-saved-empty">Your next chapter starts above. Save a plan to find it here.</p> : <div className="planner-saved-list">{plans.map(plan => <article key={plan.id}><span className="planner-saved-icon"><Leaf size={20} /></span><div><h3>{plan.name}</h3><p>{money(plan.result.totalCents, plan.input.currency)} {plan.input.currency} · {horizonLabel(plan.input.years)} · {PROFILES[plan.input.risk].label}</p><small>Saved {new Date(plan.createdAt).toLocaleDateString('en-CA')} · Model {plan.result.modelVersion}</small></div><button className="button secondary" onClick={() => load(plan)} disabled={busy} aria-label={`Open ${plan.name}`}>Open<ArrowRight size={15} /></button><button className="icon-button" onClick={() => remove(plan)} disabled={busy} aria-label={`Delete ${plan.name}`}><Trash2 size={17} /></button></article>)}</div>}</section>

    <details className="panel planner-method"><summary><span><ShieldCheck size={17} />How Folio builds this plan</span><ChevronDown size={17} /></summary><div><p><strong>This is a rules-based educational model, not a complete suitability assessment.</strong> It considers only the answers above, not your full finances, taxes, debts or current investments. A qualified adviser can help assess your circumstances.</p><p>The percentages below are Folio’s design assumptions, not a regulator-endorsed formula or an optimized portfolio. Missing emergency/debt preparation, a need to protect principal, or a timeline below three years overrides every profile to 100% savings.</p><div className="planner-model-table-wrap"><table><caption>Model {MODEL_VERSION} · Global stocks / short-term bonds / cash</caption><thead><tr><th>Timeline</th>{RISK_LEVELS.map(level => <th key={level}>{PROFILES[level].label}</th>)}</tr></thead><tbody>{(['short', 'medium', 'long'] as const).map((period, i) => <tr key={period}><th>{['3–4 years', '5–9 years', '10–30 years'][i]}</th>{RISK_LEVELS.map(level => <td key={level}>{MODEL_WEIGHTS[period][level].map(n => n + '%').join(' / ')}</td>)}</tr>)}</tbody></table></div><p>Even a cautious mix can lose money. Savings also face inflation, access restrictions and protection limits. Revisit your plan when your timeline or circumstances change.</p><div className="planner-sources"><a href="https://www.sec.gov/about/reports-publications/investorpubsassetallocationhtm" target="_blank" rel="noreferrer">SEC: allocation & diversification<ExternalLink size={14} /></a><a href="https://www.getsmarteraboutmoney.ca/learning-path/making-a-plan/create-your-investment-plan/" target="_blank" rel="noreferrer">OSC: creating an investment plan<ExternalLink size={14} /></a></div></div></details>
  </div>;
}
