import { analysisCopy } from '../../content/analytics.ts';
import { lazy } from 'react';
import type { CorrelationData, CurrencyBreakdownItem, CurrencySummary, SankeyData, TrendData, VolatilityItem } from '../../services/analytics';
import { formatNumber, formatPercent } from '../../utils/format';
import { ChartFrame } from './ChartFrame';

const TrendChart = lazy(() => import('./TrendChart').then(m => ({default: m.TrendChart})));
const SankeyChart = lazy(() => import('./SankeyChart').then(m => ({default: m.SankeyChart})));
const CorrelationHeatmap = lazy(() => import('./CorrelationHeatmap').then(m => ({default: m.CorrelationHeatmap})));
const VolatilityChart = lazy(() => import('./VolatilityChart').then(m => ({default: m.VolatilityChart})));
const CurrencyExposureChart = lazy(() => import('./CurrencyExposureChart').then(m => ({default: m.CurrencyExposureChart})));
const CurrencyBreakdownChart = lazy(() => import('./CurrencyBreakdownChart').then(m => ({default: m.CurrencyBreakdownChart})));

export function TrendView({ data, unit }: { data: TrendData; unit: string }) {
  return <div className="space-y-2">
    <p className="text-xs text-muted-foreground">{data.dates[0]}{analysisCopy.until}{data.dates[data.dates.length - 1]} · {unit}</p>
    <ChartFrame title={analysisCopy.assetTrend} columns={[analysisCopy.date, analysisCopy.amountColumn(analysisCopy.asset,unit), analysisCopy.amountColumn(analysisCopy.debt,unit), analysisCopy.amountColumn(analysisCopy.net,unit)]}
      rows={() => data.dates.map((d,i) => [d, formatNumber(data.total_asset[i]), formatNumber(data.total_liability[i]), formatNumber(data.net_asset[i])])}>
      <TrendChart dates={data.dates} totalAsset={data.total_asset} totalLiability={data.total_liability} netAsset={data.net_asset} />
    </ChartFrame>
  </div>;
}

export function BalanceFlowView({ data, unit }: { data: SankeyData; unit: string }) {
  return <ChartFrame title={analysisCopy.assetFlow} height={440} additionalData={
    <ul aria-label={analysisCopy.nodeDetails} className="mt-3 max-h-72 space-y-1 overflow-auto text-sm" tabIndex={0}>
      {data.nodes.map(node => <li key={node.id} className="rounded-lg px-3 py-2 even:bg-surface-subtle">
        {node.name} · {node.node_type === 'member' ? analysisCopy.member : node.holding_type === 'liability' ? analysisCopy.debtType : analysisCopy.assetType}
        {node.member_name && node.node_type !== 'member' ? ' · ' + node.member_name : ''}
        {node.category_path ? ' · ' + node.category_path : ''} · {node.amount == null ? '—' : formatNumber(node.amount)} {unit}
        {node.share_pct != null ? ` · ${analysisCopy.share} ` + formatPercent(node.share_pct) : ''}
      </li>)}
    </ul>
  } columns={[analysisCopy.source,analysisCopy.target,analysisCopy.amountColumn(analysisCopy.amount,unit)]} rows={() => {
    const names = new Map(data.nodes.map(node => [node.id, node.node_type === 'category' ? node.category_path || node.name : node.name]));
    return data.links.map(link => [names.get(link.source) ?? link.source, names.get(link.target) ?? link.target, formatNumber(link.value)]);
  }}><SankeyChart data={data} /></ChartFrame>;
}

export function RiskVolatilityView({ data }: { data: VolatilityItem[] }) {
  return <ChartFrame title={analysisCopy.riskVolatility} height={320} columns={[analysisCopy.assetType,analysisCopy.riskValue,analysisCopy.sampleCount]} rows={() => data.map(item => [
    item.asset, item.volatility == null ? analysisCopy.noSample : formatPercent(item.volatility * 100), item.sample_size,
  ])}><VolatilityChart data={data} /></ChartFrame>;
}

export function RiskMatrixView({ data }: { data: CorrelationData }) {
  return <ChartFrame title={analysisCopy.correlation} height={420} columns={[analysisCopy.assetType, ...data.assets]} rows={() =>
    data.matrix.map((row, i) => [data.assets[i], ...row.map(v => v == null ? analysisCopy.noSample : v.toFixed(4))])}>
    <CorrelationHeatmap data={data} />
  </ChartFrame>;
}

export function CurrencyExposureView({ data, baseCurrency }: { data: CurrencySummary[]; baseCurrency: string }) {
  return <ChartFrame title={analysisCopy.currencyExposure} columns={[analysisCopy.unit,analysisCopy.amountColumn(analysisCopy.asset,baseCurrency),analysisCopy.amountColumn(analysisCopy.debt,baseCurrency),analysisCopy.amountColumn(analysisCopy.net,baseCurrency)]}
    rows={() => data.map(c => [c.currency, formatNumber(c.total_asset_base), formatNumber(c.total_liability_base), formatNumber(c.net_asset_base)])}>
    <CurrencyExposureChart data={data} baseCurrency={baseCurrency} />
  </ChartFrame>;
}

export function CurrencyBreakdownView({ items, currency, title, emptyText }: { items: CurrencyBreakdownItem[]; currency: string; title: string; emptyText: string }) {
  return items.length ? <ChartFrame title={title} columns={[analysisCopy.name,analysisCopy.amountColumn(analysisCopy.rawAmount,currency),analysisCopy.share]}
    rows={() => items.map(item => [item.name, formatNumber(item.amount_original), formatPercent(item.share_pct)])}>
    <CurrencyBreakdownChart currency={currency} items={items} emptyText={emptyText} />
  </ChartFrame> : <p className="py-10 text-center text-sm text-muted-foreground">{emptyText}</p>;
}
