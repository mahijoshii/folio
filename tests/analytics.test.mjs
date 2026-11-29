import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateMetrics,cleanPoints,compareSeries,isTriggered,windowPoints} from '../lib/analytics.ts';
const history=(points,symbol='TEST')=>({symbol,currency:'USD',points,fetchedAt:'2026-11-28T12:00:00Z',source:'fixture'});
test('invalid closes are excluded; dates sort and duplicates resolve deterministically',()=>{
  assert.deepEqual(cleanPoints([{date:'2026-03-02',close:4},{date:'2026-03-01',close:NaN},{date:'2026-02-28',close:-2},{date:'bad',close:5},{date:'2026-03-02',close:6},{date:'2026-02-27',close:3}]),[{date:'2026-02-27',close:3},{date:'2026-03-02',close:6}]);
});
test('range position uses the selected historical range, not absolute share price',()=>{
  const m=calculateMetrics(history([{date:'2026-01-01',close:100},{date:'2026-04-01',close:200},{date:'2026-11-27',close:120}]),1);
  assert.equal(m.position,20);assert.equal(m.band,'low');assert.equal(m.fromHigh,-40);assert.ok(Math.abs(m.dayPercent+40)<1e-10);
});
test('flat series is unavailable rather than a false opportunity',()=>{
  const m=calculateMetrics(history([{date:'2026-01-01',close:10},{date:'2026-11-27',close:10}]),1);
  assert.equal(m.position,null);assert.equal(m.band,'unavailable');assert.equal(m.fromHigh,0);
});
test('calendar windows anchor to the latest close, not a fixed count or browser today',()=>{
  const points=[{date:'2024-11-26',close:1},{date:'2025-11-26',close:2},{date:'2025-11-27',close:3},{date:'2026-11-27',close:4}];
  assert.deepEqual(windowPoints(points,1).map(p=>p.close),[3,4]);
});
test('comparison normalizes both assets from shared dates despite different trading calendars',()=>{
  const a=history([{date:'2026-01-01',close:100},{date:'2026-01-02',close:120},{date:'2026-01-05',close:180}],'A');
  const b=history([{date:'2026-01-02',close:40},{date:'2026-01-03',close:20},{date:'2026-01-05',close:60}],'B');
  const series=compareSeries([a,b],1);
  assert.deepEqual(series,[{date:'2026-01-02',A:0,B:0},{date:'2026-01-05',A:50,B:50}]);
});
test('missing history produces no metric; sparse history does not manufacture an average',()=>{
  assert.equal(calculateMetrics(undefined,1),null);
  const m=calculateMetrics(history([{date:'2026-01-01',close:10},{date:'2026-11-27',close:20}]),1);
  assert.equal(m.average200,null);assert.equal(m.band,'high');
});
test('alert boundaries include equality',()=>{
  assert.equal(isTriggered(100,'below',100),true);assert.equal(isTriggered(100,'above',100),true);
  assert.equal(isTriggered(101,'below',100),false);assert.equal(isTriggered(99,'above',100),false);
});
