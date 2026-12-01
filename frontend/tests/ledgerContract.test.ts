import assert from 'node:assert/strict';
import {test} from 'node:test';
import {categoryTree, ledgerSettings, memberList} from '../src/services/ledgerContract.ts';

test('invalid data cannot become member or category choices', () => {
  const member = {id:1, family_id:1, name:'甲', created_at:'2026-11-29', updated_at:'2026-11-29'};
  assert.deepEqual(memberList([member]), [member]);
  assert.throws(() => memberList(null));
  assert.throws(() => memberList([{...member, id:'1'}]));
  const parent = {id:4, type:'asset', level:1, parent_id:null, name:'存款', children:[]};
  assert.deepEqual(categoryTree([parent], 'asset'), [parent]);
  assert.throws(() => categoryTree([parent], 'liability'));
  assert.throws(() => categoryTree([{...parent, children:[{...parent,id:5,level:2,parent_id:9}]}], 'asset'));
});
test('invalid timezone and currency fail at the ledger boundary, not when formatting a screen', () => {
  const valid = {base_currency:'CNY', timezone:'Asia/Shanghai', fx_provider:'frankfurter', rebalance_threshold_pct:5};
  assert.deepEqual(ledgerSettings(valid), valid);
  assert.throws(() => ledgerSettings({...valid, timezone:'Moon/Sea'}));
  assert.throws(() => ledgerSettings({...valid, base_currency:'人民币'}));
  assert.throws(() => ledgerSettings({...valid, rebalance_threshold_pct:NaN}));
});
