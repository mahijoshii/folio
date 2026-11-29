import test from 'node:test';
import assert from 'node:assert/strict';
import { expandWorkspaceCatalog } from '../lib/workspace-catalog.ts';

const original = {
  name: 'My research', revision: 7, watchlist: ['TSLA', 'ATZ.TO'],
  notes: { TSLA: { text: 'Keep my research', updatedAt: '2026-11-28T12:00:00Z' } },
  alerts: [{ id: 'existing-alert', symbol: 'TSLA', target: 200, enabled: true }],
};

test('catalog expansion appends only new assets and preserves order, notes, alerts and name', () => {
  const expanded = expandWorkspaceCatalog(original, ['AMZN', 'VTI']);
  assert.deepEqual(expanded.watchlist, ['TSLA', 'ATZ.TO', 'AMZN', 'VTI']);
  assert.equal(expanded.name, original.name);
  assert.equal(expanded.notes, original.notes);
  assert.equal(expanded.alerts, original.alerts);
  assert.equal(expanded.revision, 7); // The API owns the atomic revision increment.
  assert.equal(expanded.catalogVersion, 2);
  assert.deepEqual(original.watchlist, ['TSLA', 'ATZ.TO']);
});

test('existing additions are not duplicated and previously hidden original assets stay hidden', () => {
  const expanded = expandWorkspaceCatalog({ ...original, watchlist: ['VTI'] }, ['AMZN', 'VTI']);
  assert.deepEqual(expanded.watchlist, ['VTI', 'AMZN']);
  assert.ok(!expanded.watchlist.includes('TSLA'));
});

test('removing a new asset after migration stays removed on subsequent loads', () => {
  const expanded = expandWorkspaceCatalog(original, ['AMZN', 'VTI']);
  const edited = { ...expanded, watchlist: expanded.watchlist.filter(s => s !== 'AMZN') };
  assert.equal(expandWorkspaceCatalog(edited, ['AMZN', 'VTI']), edited);
  assert.ok(!edited.watchlist.includes('AMZN'));
});
