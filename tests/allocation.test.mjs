import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAllocation, validatePlannerInput } from '../lib/allocation.ts';

const base = { amount: 1000, currency: 'CAD', risk: 'balanced', years: 10, essentialsCovered: true, protectPrincipal: false };
const weights = input => buildAllocation({ ...base, ...input }).allocations.map(a => a.percent);

test('the full profile/timeline matrix is a nonnegative allocation that preserves every cent', () => {
  for (const risk of ['cautious', 'balanced', 'growth']) {
    for (let years = 0; years <= 30; years++) {
      for (const amount of [0.01, 0.02, 0.07, 1.99, 1000.01, 9999999.99, 10000000]) {
        const plan = buildAllocation({ ...base, risk, years, amount });
        assert.equal(plan.allocations.reduce((sum, a) => sum + a.percent, 0), 100);
        assert.equal(plan.allocations.reduce((sum, a) => sum + a.cents, 0), Math.round(amount * 100));
        assert.ok(plan.allocations.every(a => Number.isInteger(a.cents) && a.cents >= 0 && a.percent >= 0));
      }
    }
  }
});

test('a goal with no loss tolerance overrides even a long, high-risk preference', () => {
  assert.deepEqual(weights({ risk: 'growth', years: 30, protectPrincipal: true }), [0, 0, 100]);
  assert.match(buildAllocation({ ...base, protectPrincipal: true }).reasons.join(' '), /both lose value/);
});

test('money needed soon and missing emergency/debt preparation stay in reserve', () => {
  for (const years of [0, 1, 2]) assert.deepEqual(weights({ years, risk: 'growth' }), [0, 0, 100]);
  const plan = buildAllocation({ ...base, essentialsCovered: false });
  assert.equal(plan.status, 'reserve');
  assert.deepEqual(plan.allocations.map(a => a.percent), [0, 0, 100]);
  assert.match(plan.reasons.join(' '), /high-interest debt/);
});

test('horizon caps change at the intended boundaries, without a risk preference bypass', () => {
  assert.deepEqual(weights({ risk: 'growth', years: 3 }), [30, 40, 30]);
  assert.deepEqual(weights({ risk: 'growth', years: 4 }), [30, 40, 30]);
  assert.deepEqual(weights({ risk: 'growth', years: 5 }), [60, 30, 10]);
  assert.deepEqual(weights({ risk: 'growth', years: 9 }), [60, 30, 10]);
  assert.deepEqual(weights({ risk: 'growth', years: 10 }), [80, 15, 5]);
  assert.deepEqual(weights({ risk: 'cautious', years: 30 }), [20, 50, 30]);
});

test('the illustrative stress loss uses actual allocated dollars and never projects a gain', () => {
  const plan = buildAllocation(base);
  assert.equal(plan.stressLossCents, 27500); // $600 * 40% + $350 * 10%.
  assert.equal(plan.totalCents - plan.stressLossCents, 72500);
  assert.equal(buildAllocation({ ...base, years: 1 }).stressLossCents, 0);
});

test('the chosen currency is a denomination, not an invented exchange rate', () => {
  assert.deepEqual(buildAllocation(base), buildAllocation({ ...base, currency: 'USD' }));
});

test('invalid or incomplete inputs are rejected instead of silently becoming an allocation', () => {
  for (const amount of [NaN, Infinity, -1, 0, 0.001, 12.345, 10000000.01, '1000', null]) {
    assert.throws(() => buildAllocation({ ...base, amount }));
  }
  for (const change of [{ currency: 'EUR' }, { risk: 'safe' }, { years: -1 }, { years: 31 }, { years: 3.5 }, { years: NaN }, { protectPrincipal: 'false' }, { essentialsCovered: undefined }]) {
    assert.throws(() => buildAllocation({ ...base, ...change }));
  }
  for (const value of [null, [], {}, 'plan']) assert.throws(() => validatePlannerInput(value));
  assert.equal(validatePlannerInput({ ...base, amount: 0.29 }).amount, 0.29);
});
