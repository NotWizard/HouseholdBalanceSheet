import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cashflowFlow} from '../src/components/cashflow/cashflowChartOptions.ts';
import type {CashflowAnalytics} from '../src/services/cashflows.ts';

test('flow conserves estimated totals, explains deficit and retains aggregated sources',()=>{
  const data={income:'1400',expense:'2000',items:Array.from({length:14},(_,id)=>({id,direction:'income',name:`收入${id}`,member_name:'测试',normalized_amount:'100'})),breakdown:[{direction:'expense',name:'预算',amount:'2000'}]} as unknown as CashflowAnalytics;
  const flow=cashflowFlow(data);
  assert.equal(flow.links.filter(row=>row.target==='pool').reduce((total,row)=>total+row.value,0),2000);
  assert.equal(flow.links.filter(row=>row.source==='pool').reduce((total,row)=>total+row.value,0),2000);
  assert.equal(flow.nodes.find(node=>node.name==='pool')?.value,2000);
  assert.equal(flow.links.find(link=>link.source==='income:other')?.value,200);
  assert.equal(flow.links.find(link=>link.source==='deficit')?.value,600);
  assert.ok(flow.height>340);
});
