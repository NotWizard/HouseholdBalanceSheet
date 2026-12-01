import assert from 'node:assert/strict';
import {test} from 'node:test';
import {batchSummary, commitReceipt, importBatch} from '../src/services/importContract.ts';
import {cashflowItem, holdingRecord} from '../src/services/ledgerContract.ts';

const summary = {id:'A',domain:'assets',source:'csv',status:'previewed',revision:2,filename:'A.csv',result:null,error:null,created_at:'2026-11-29',updated_at:'2026-11-29'};
const after = {name:'基金',member_id:2,type:'asset',category_l3_id:3,currency:'USD',amount_original:'12.40'};
const row = {index:0,name:'基金',action:'insert',before:null,after,evidence:{},candidates:[],error:null};
const batch = {...summary,records:[{}],preview:{rows:[row],base_currency:'CNY',as_of:'2026-11-29'}};
test('batch summaries cannot masquerade as editable batches; choices require correct identity, revision, amount and index', () => {
  assert.equal(batchSummary(summary).id,'A');
  assert.throws(() => importBatch(summary));
  assert.throws(() => importBatch(batch,'B'));
  assert.equal(importBatch(batch,'A').preview?.rows[0].action,'insert');
  const committed = {...batch,status:'committed',preview:{...batch.preview,rows:[{...row,entity_id:128}]}};
  assert.equal(importBatch(committed).preview?.rows[0].entity_id,128);
  assert.throws(() => importBatch({...committed,status:'previewed'}));
  for(const invalid of [{...row,index:1},{...row,after:null},{...row,after:{...after,amount_original:'NaN'}},
    {...row,after:{...after,member_id:null}}, {...row,action:'new-action'}, {...row,action:'update',entity_id:null}]) {
    assert.throws(() => importBatch({...batch,preview:{...batch.preview,rows:[invalid]}}));
  }
  assert.throws(() => commitReceipt({batch_id:'B',inserted:1,updated:0,skipped:0},'A'));
  assert.throws(() => commitReceipt({batch_id:'A',inserted:'1',updated:0,skipped:0},'A'));
});
test('invalid holdings and cash-flow records never enter an edit form', () => {
  const cashflow = {id:1,member_id:1,category_id:2,direction:'income',name:'工资',currency:'USDT',amount_original:'3200',
    frequency_unit:'month',interval:1,effective_from:null,effective_to:null,one_off_date:null,status:'active',note:'',source:'manual',updated_at:'2026-11-29'};
  assert.deepEqual(cashflowItem(cashflow),cashflow);
  assert.throws(() => cashflowItem({...cashflow, frequency_unit:'someday'}));
  assert.throws(() => cashflowItem({...cashflow, amount_original:'not a number'}));
  assert.throws(() => holdingRecord({...cashflow,type:'asset',amount_original:NaN}));
});
