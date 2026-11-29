/** Transparent educational model. These weights are Folio assumptions, not forecasts. */
export const MODEL_VERSION = '1.0';
export const RISK_LEVELS = ['cautious', 'balanced', 'growth'] as const;
export type RiskLevel = typeof RISK_LEVELS[number];
export type PlannerInput = {
  amount: number;
  currency: 'CAD' | 'USD';
  risk: RiskLevel;
  years: number; // 0 means less than one year.
  essentialsCovered: boolean;
  protectPrincipal: boolean;
};
export type Bucket = 'equity' | 'bonds' | 'cash';
export type Allocation = { id: Bucket; percent: number; cents: number };
export type AllocationResult = {
  modelVersion: string;
  status: 'invest' | 'reserve';
  title: string;
  reasons: string[];
  allocations: Allocation[];
  totalCents: number;
  stressLossCents: number;
};
export type SavedPlan = {
  id: string;
  name: string;
  input: PlannerInput;
  result: AllocationResult;
  createdAt: string;
};

// Each tuple is [global equities, short-term investment-grade bonds, cash].
export const MODEL_WEIGHTS: Record<'short' | 'medium' | 'long', Record<RiskLevel, readonly [number, number, number]>> = {
  short: { cautious: [20, 40, 40], balanced: [30, 40, 30], growth: [30, 40, 30] },
  medium: { cautious: [20, 50, 30], balanced: [50, 40, 10], growth: [60, 30, 10] },
  long: { cautious: [20, 50, 30], balanced: [60, 35, 5], growth: [80, 15, 5] },
};

export function validatePlannerInput(value: unknown): PlannerInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Enter your plan details.');
  const v = value as Record<string, unknown>;
  if (typeof v.amount !== 'number' || !Number.isFinite(v.amount) || v.amount < 0.01 || v.amount > 10_000_000 || Math.abs(v.amount * 100 - Math.round(v.amount * 100)) > 0.000001) {
    throw new Error('Enter an amount from 0.01 to 10,000,000, with at most two decimal places.');
  }
  if (v.currency !== 'CAD' && v.currency !== 'USD') throw new Error('Choose CAD or USD.');
  if (!RISK_LEVELS.includes(v.risk as RiskLevel)) throw new Error('Choose your comfort with risk.');
  if (typeof v.years !== 'number' || !Number.isInteger(v.years) || v.years < 0 || v.years > 30) throw new Error('Choose a timeline from under one year to 30 years.');
  if (typeof v.essentialsCovered !== 'boolean' || typeof v.protectPrincipal !== 'boolean') throw new Error('Complete the two goal checks.');
  return { amount: v.amount, currency: v.currency, risk: v.risk as RiskLevel, years: v.years, essentialsCovered: v.essentialsCovered, protectPrincipal: v.protectPrincipal };
}

/** Largest remainders keep the displayed amounts equal to the budget, down to the cent. */
function splitCents(total: number, weights: readonly [number, number, number]): Allocation[] {
  const ids: Bucket[] = ['equity', 'bonds', 'cash'];
  const rows = weights.map((percent, i) => ({ id: ids[i], percent, cents: Math.floor(total * percent / 100) }));
  let remainder = total - rows.reduce((sum, row) => sum + row.cents, 0);
  const order = weights.map((percent, i) => ({ i, remainder: total * percent % 100 })).sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  for (const { i } of order) if (remainder-- > 0) rows[i].cents++;
  return rows;
}

export function buildAllocation(raw: unknown): AllocationResult {
  const input = validatePlannerInput(raw);
  const totalCents = Math.round(input.amount * 100);
  const reasons: string[] = [];
  let weights: readonly [number, number, number];
  let status: AllocationResult['status'] = 'invest';
  let title = 'A starting mix for your goal';
  if (!input.essentialsCovered || input.protectPrincipal || input.years < 3) {
    weights = [0, 0, 100];
    status = 'reserve';
    title = !input.essentialsCovered ? 'Give your essentials a head start' : 'Keep this goal within reach';
    if (!input.essentialsCovered) reasons.push('Keep this amount available while you build an emergency cushion and review high-interest debt. This model does not split those priorities for you.');
    if (input.protectPrincipal) reasons.push('You need to protect the amount you put in. Stocks and bond funds can both lose value, so neither is included.');
    if (input.years < 3) reasons.push('You plan to use the money in less than three years. This model keeps near-term goals out of stock and bond funds.');
    reasons.push('Research eligible insured savings or term deposits, checking coverage limits, withdrawal rules and a maturity date that fits your goal. Cash can lose purchasing power to inflation.');
  } else {
    const period = input.years < 5 ? 'short' : input.years < 10 ? 'medium' : 'long';
    weights = MODEL_WEIGHTS[period][input.risk];
    reasons.push(`${input.years} years gives this goal ${period === 'long' ? 'a longer' : 'a limited'} runway. ${period === 'long' ? 'The model allows more stock exposure, but time does not guarantee a recovery.' : 'The model limits stock exposure because you have less time to recover from a drop.'}`);
    reasons.push(input.risk === 'cautious' ? 'Your cautious preference puts more of the mix in bonds and cash. The invested portion can still lose value.' : input.risk === 'balanced' ? 'Your balanced preference combines global stocks with bonds and cash to moderate swings.' : 'Your growth preference allows larger swings. The time limit still caps how much goes into stocks.');
    reasons.push('Global stock funds spread exposure across many companies. Bond funds diversify the mix, but can fall too. Review fees, tax, account eligibility and your existing holdings before choosing products.');
  }
  const allocations = splitCents(totalCents, weights);
  // Deliberately a scenario, not a probability, forecast, historical backtest or worst case.
  const stressLossCents = Math.round(allocations[0].cents * 0.4 + allocations[1].cents * 0.1);
  return { modelVersion: MODEL_VERSION, status, title, reasons, allocations, totalCents, stressLossCents };
}

export function horizonLabel(years: number) {
  return years === 0 ? 'Under 1 year' : `${years} year${years === 1 ? '' : 's'}`;
}
