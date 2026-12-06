import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quote} from '../web/navigation-fees/model.mjs';
const rates = JSON.parse(readFileSync(new URL('../web/navigation-fees/rates.json', import.meta.url)));
test('Appendix C round trips sum individually rounded components', () => {
  assert.deepEqual(rates.routes.map(r => quote(rates,r,r.weight,'both').total),[243362,121378,165620,285662,44670]);
});
test('international return drops only the Canadian terminal charge', () => {
  const r = rates.routes[1];
  assert.equal(quote(rates,r,75.5,'out').total,116632);
  assert.equal(quote(rates,r,75.5,'back').total,4746);
  assert.equal(quote(rates,r,100,'back').total,5462);
  for (const invalid of [NaN,7.5,70.04]) assert.throws(() => quote(rates,r,invalid,'both'));
});
