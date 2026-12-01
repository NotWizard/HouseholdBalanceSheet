import test from 'node:test';
import assert from 'node:assert/strict';
import { cashflowAnalyticsData, civilDay, correlationData, currencyOverviewData, rebalanceData, sankeyData, trendData, volatilityData } from '../src/services/chartData.ts';

test('日期、财务序列的长度与有限值在绘图前校验', () => {
  assert.ok(civilDay('2024-02-29')); assert.ok(!civilDay('2025-02-29'));
  const valid = { dates:['2024-02-29'], total_asset:[10], total_liability:[20], net_asset:[-10] };
  assert.deepEqual(trendData(valid),valid);
  for (const bad of [null, {...valid, total_asset:[]}, {...valid, net_asset:[null]}, {...valid, dates:['<b>']}])
    assert.throws(() => trendData(bad));
});

test('流向拒绝悬空/逆向边，金额不接受空值，币种与明细必须对应', () => {
  const node = {id:'a',name:'资产',node_type:'holding',depth:1,amount:5};
  assert.deepEqual(sankeyData({nodes:[node],links:[]}).nodes,[node]);
  const leftward = {nodes:[{...node,id:'m',depth:2,node_type:'member'},{...node,id:'l',depth:1,node_type:'category',holding_type:'liability'}],
    links:[{source:'m',target:'l',value:5}]};
  assert.deepEqual(sankeyData(leftward),leftward);
  for (const target of ['missing','a']) assert.throws(() => sankeyData({nodes:[node],links:[{source:'a',target,value:5}]}));
  const empty = {valid:false,reason:'no_participating_assets',excluded_count:0,excluded_amount:0,participating_amount:0,items:[],allocations:[]};
  assert.deepEqual(rebalanceData(empty),empty);
  assert.throws(() => rebalanceData({...empty,excluded_amount:null}));
  assert.deepEqual(currencyOverviewData({currencies:[],details:{}}),{currencies:[],details:{}});
  const usd={currency:'USD',asset_count:0,liability_count:0,total_asset:0,total_liability:0,net_asset:0,total_asset_base:0,total_liability_base:0,net_asset_base:0};
  assert.throws(() => currencyOverviewData({currencies:[usd],details:{USD:{summary:{...usd,currency:'JPY'},asset_breakdown:[],liability_breakdown:[],items:[]}}}));
});

test('拒绝错维度、伪造系数和非数字波动，保留真正的零和样本不足', () => {
  const matrix = { assets:['A','B'], matrix:[[1,null],[0,1]] };
  assert.deepEqual(correlationData(matrix),matrix);
  for (const data of [{...matrix, matrix:[[0]]},{...matrix,matrix:[[2,1],[1,1]]}]) assert.throws(() => correlationData(data));
  const vol = {asset:'A', volatility:0, sample_size:4, insufficient_data:false};
  assert.deepEqual(volatilityData([vol]),[vol]);
  assert.throws(() => volatilityData([{...vol,volatility:'0'}]));
});

test('现金流十进制字符串边界保留精度文本，拒绝空串和布尔金额', () => {
  const empty = {base_currency:'USDT',as_of:'2026-11-29',grain:'month',income:'125.00',expense:'0',balance:'125.00',surplus_rate:'100',rates:{},items:[],one_off:[],unconverted:[],breakdown:[],members:[]};
  assert.deepEqual(cashflowAnalyticsData(empty), empty);
  for (const value of ['', '   ', 'Infinity', null, true, 0]) assert.throws(() => cashflowAnalyticsData({...empty,income:value}));
});
