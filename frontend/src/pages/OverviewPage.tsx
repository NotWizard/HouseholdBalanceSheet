import { analysisCopy } from '../content/analytics.ts';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Info, Wallet, Waves } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '../components/ui/badge';
import { buttonVariants } from '../components/ui/button';
import { Card, CardActionLink, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { BalanceRatioBar } from '../components/ui/BalanceRatioBar';
import { FormattedAmount } from '../components/ui/FormattedAmount';
import { PrismVaultCanvas } from '../components/ui/PrismVaultCanvas';
import { SavingsGauge } from '../components/ui/SavingsGauge';
import { PageHeader } from '../components/layout/PageHeader';
import { cn } from '../lib/cn';
import { memberColor } from '../lib/memberColors';
import { queryKeys } from '../services/holdingRelatedQueries';
import { fetchRebalance, fetchTrend } from '../services/analytics';
import { fetchHoldings } from '../services/holdings';
import { fetchMembers } from '../services/members';
import { fetchSettings } from '../services/settings';
import { fetchCashflowAnalytics } from '../services/cashflows';
import { formatCurrency, formatPercent } from '../utils/format';

import { TrendView } from '../components/charts/ChartViews';

function calcChangePct(current: number, previous: number | null): number | null {
  if (previous == null || previous === 0) {
    return null;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

function formatDelta(value: number | null): string {
  if (value == null || !Number.isFinite(value)) {
    return '—';
  }
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(2)}%`;
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError && /fetch/i.test(error.message)) return true;
  if (error instanceof Error && /network|ECONNREFUSED|Failed to fetch/i.test(error.message)) return true;
  return false;
}

function friendlyError(error: unknown): string {
  if (isNetworkError(error)) return analysisCopy.connecting;
  if (error instanceof Error) return error.message;
  return analysisCopy.requestFailed;
}

const OVERVIEW_QUERY_OPTIONS = { retry: 3, retryDelay: 1000 } as const;

export function OverviewPage() {
  const trendQuery = useQuery({ queryKey: queryKeys.trend.scope('overview'), queryFn: () => fetchTrend(90), ...OVERVIEW_QUERY_OPTIONS });
  const holdingsQuery = useQuery({
    queryKey: queryKeys.holdings.all(),
    queryFn: fetchHoldings,
    staleTime: 60_000,
    ...OVERVIEW_QUERY_OPTIONS,
  });
  const rebalanceQuery = useQuery({ queryKey: queryKeys.rebalance.scope('overview'), queryFn: () => fetchRebalance(), ...OVERVIEW_QUERY_OPTIONS });
  const settingsQuery = useQuery({ queryKey: queryKeys.settings.all(), queryFn: fetchSettings, ...OVERVIEW_QUERY_OPTIONS });
  const cashflowQuery = useQuery({
    queryKey: ['cashflow', 'overview'],
    queryFn: () => fetchCashflowAnalytics([], 'month'),
    ...OVERVIEW_QUERY_OPTIONS,
  });
  const cashflow = cashflowQuery.data;
  const cashflowCaption = cashflowQuery.isError
    ? cashflow ? analysisCopy.staleEstimate : analysisCopy.failedEstimate
    : analysisCopy.monthlyEstimate;
  const baseCurrency = settingsQuery.data?.base_currency ?? 'CNY';

  const queries = [trendQuery, holdingsQuery, settingsQuery, rebalanceQuery];
  const anyLoading = queries.some((q) => q.isLoading);
  const anySuccess = queries.some((q) => q.isSuccess);
  const allNetworkError = queries.every((q) => q.isError && isNetworkError(q.error));
  const anyRealError = queries.some((q) => q.isError && !isNetworkError(q.error));
  const anyCachedError = queries.some((q) => q.isError && q.data !== undefined);

  const trendUnavailable = trendQuery.isError && !trendQuery.data;
  const holdingsUnavailable = holdingsQuery.isError && !holdingsQuery.data;
  const settingsUnavailable = settingsQuery.isError && !settingsQuery.data;
  const rebalanceUnavailable = rebalanceQuery.isError && !rebalanceQuery.data;
  const summaryUnavailable = trendUnavailable || settingsUnavailable;
  const baseCurrencyBadge = settingsQuery.data?.base_currency ?? '--';
  const fxProviderBadge = settingsQuery.data?.fx_provider ?? '--';

  const latest = useMemo(() => {
    if (!trendQuery.data || trendQuery.data.net_asset.length === 0) {
      return {
        totalAsset: 0,
        totalLiability: 0,
        netAsset: 0,
        totalAssetDelta: null,
        totalLiabilityDelta: null,
        netAssetDelta: null,
      };
    }
    const index = trendQuery.data.net_asset.length - 1;
    const prevIndex = index > 0 ? index - 1 : null;
    const totalAsset = trendQuery.data.total_asset[index];
    const totalLiability = trendQuery.data.total_liability[index];
    const netAsset = trendQuery.data.net_asset[index];

    return {
      totalAsset,
      totalLiability,
      netAsset,
      totalAssetDelta: calcChangePct(
        totalAsset,
        prevIndex == null ? null : trendQuery.data.total_asset[prevIndex]
      ),
      totalLiabilityDelta: calcChangePct(
        totalLiability,
        prevIndex == null ? null : trendQuery.data.total_liability[prevIndex]
      ),
      netAssetDelta: calcChangePct(
        netAsset,
        prevIndex == null ? null : trendQuery.data.net_asset[prevIndex]
      ),
    };
  }, [trendQuery.data]);

  const { data: members } = useQuery({
    queryKey: queryKeys.members.all(),
    queryFn: fetchMembers,
    staleTime: 5 * 60_000,
  });
  const membersById = new Map(members?.map(member => [member.id, member.name]));
  const { topAssets, holdingsTotal } = useMemo(() => {
    const assets = (holdingsQuery.data ?? []).filter(row => row.type === 'asset');
    return {
      holdingsTotal: assets.reduce((total, row) => total + row.amount_base, 0),
      topAssets: assets.sort((a, b) => b.amount_base - a.amount_base).slice(0, 5),
    };
  }, [holdingsQuery.data]);

  const summaryLoading = trendQuery.isLoading || settingsQuery.isLoading;
  const balanceTotal = Math.max(0, latest.totalAsset) + Math.max(0, latest.totalLiability);
  const assetRatio = balanceTotal > 0 ? Math.max(0, latest.totalAsset) / balanceTotal : .5;
  const leverage = latest.totalAsset > 0 ? formatPercent(latest.totalLiability / latest.totalAsset * 100, 1) : '—';
  const cashflowMoney = (amount: string | undefined) => cashflow && amount != null
    ? formatCurrency(Number(amount), cashflow.base_currency)
    : '—';

  return (
    <div className="space-y-5">
      <PageHeader
        title={analysisCopy.overviewPage}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="subtle"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-primary" />{analysisCopy.base} <span className="font-mono text-foreground">{baseCurrencyBadge}</span></Badge>
            <Badge variant="subtle">{analysisCopy.fxSource} <span className="font-mono text-foreground">{fxProviderBadge.toUpperCase()}</span></Badge>
          </div>
        }
      />

      {allNetworkError && !anyLoading ? (
        <Card className="border-warning/30 bg-warning-tint/50">
          <CardContent className="flex items-start gap-2 p-4 text-sm text-warning">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{analysisCopy.connectionRecovery}</p>
          </CardContent>
        </Card>
      ) : anyRealError && !anySuccess ? (
        <Card className="border-negative/30 bg-negative-tint/50">
          <CardContent className="flex items-start gap-2 p-4 text-sm text-negative">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="font-medium">{analysisCopy.partialFailure}</p>
          </CardContent>
        </Card>
      ) : anyCachedError ? (
        <Card className="border-warning/30 bg-warning-tint/50">
          <CardContent className="flex items-start gap-2 p-4 text-sm text-warning">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{analysisCopy.cachedFailure}</p>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="relative isolate xl:col-span-8">
          <PrismVaultCanvas assetRatio={assetRatio} />
          <div className="relative flex h-full flex-col px-4 py-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                  <Wallet size={17} strokeWidth={1.85} aria-hidden="true" />
                </span>
                <CardTitle>{analysisCopy.householdNet}</CardTitle>
              </div>
              <CardActionLink to="/analytics?view=overview" label={analysisCopy.goAnalytics} />
            </div>
            {summaryUnavailable && !anyLoading ? (
              <p className="ledger-well mt-4 p-4 text-sm text-muted-foreground">{analysisCopy.noSummary}</p>
            ) : summaryLoading ? (
              <div aria-hidden="true" className="mt-5 space-y-5">
                <Skeleton className="h-12 w-56" /><Skeleton className="h-2.5 w-full" /><Skeleton className="h-20 w-full" />
              </div>
            ) : (
              <>
                <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-2">
                  <FormattedAmount value={formatCurrency(latest.netAsset, baseCurrency)} className="text-[2.5rem] font-bold leading-[1.03] tracking-[-0.035em] sm:text-[3.125rem]" />
                  <Delta value={latest.netAssetDelta} />
                </div>
                <div className="mt-5 rounded-xl bg-card/80 p-3 ring-1 ring-border/70">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className="font-semibold">{analysisCopy.grossMix}</span>
                    <span className="flex flex-wrap items-baseline gap-x-1 text-muted-foreground">
                      {analysisCopy.leverage}（{analysisCopy.leverageBasis}）
                      <span className="font-mono font-medium text-foreground">{leverage}</span>
                    </span>
                  </div>
                  <BalanceRatioBar segments={[
                    { label: analysisCopy.asset, value: latest.totalAsset, color: 'bg-primary' },
                    { label: analysisCopy.debt, value: latest.totalLiability, color: 'bg-negative' },
                  ]} />
                </div>
                <div className="mt-auto grid grid-cols-2 gap-2.5 pt-4 sm:grid-cols-3">
                  <SummaryWell label={analysisCopy.asset} value={formatCurrency(latest.totalAsset, baseCurrency)} delta={latest.totalAssetDelta} />
                  <SummaryWell label={analysisCopy.debt} value={formatCurrency(latest.totalLiability, baseCurrency)} delta={latest.totalLiabilityDelta} liability />
                  <SummaryWell label={analysisCopy.rebalancePool}
                    value={rebalanceQuery.data ? formatCurrency(rebalanceQuery.data.participating_amount, baseCurrency) : '—'}
                    loading={rebalanceQuery.isPending} className="col-span-2 sm:col-span-1" />
                </div>
              </>
            )}
          </div>
        </Card>

        <Card className="flex h-full flex-col p-4 sm:p-6 xl:col-span-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-positive-tint text-positive">
                <Waves size={17} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <CardTitle>{analysisCopy.cashflowPulse}</CardTitle>
            </div>
            <CardActionLink to="/cashflow" label={analysisCopy.goCashflow} />
          </div>
          {cashflowQuery.isPending ? <Skeleton className="my-5 h-36 w-full" /> : (
            <div className="grid flex-1 content-center gap-4 py-4 text-center">
              <SavingsGauge rate={cashflow?.surplus_rate} label={analysisCopy.savingsRate} />
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">{analysisCopy.monthlySurplus}</p>
                <FormattedAmount value={cashflowMoney(cashflow?.balance)} className={cn(
                  'text-[1.7rem] leading-tight tracking-tight',
                  cashflow && (Number(cashflow.balance) < 0 ? 'text-negative' : 'text-positive')
                )} />
                {cashflowQuery.isError && <p className="text-xs text-warning">{cashflowCaption}</p>}
              </div>
            </div>
          )}
          <div className="mt-auto grid grid-cols-2 gap-2.5">
            <SummaryWell label={analysisCopy.monthlyIncome} value={cashflowMoney(cashflow?.income)} loading={cashflowQuery.isPending} />
            <SummaryWell label={analysisCopy.monthlyExpense} value={cashflowMoney(cashflow?.expense)} loading={cashflowQuery.isPending} />
          </div>
          {cashflow?.unconverted.length ? (
            <p className="mt-3 text-xs text-warning">{cashflow.unconverted.length}{analysisCopy.missingRatesSummary}</p>
          ) : null}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="ledger-overview-trend xl:col-span-7">
          <CardHeader className="gap-3 pb-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <CardTitle>{analysisCopy.trend90Days}</CardTitle>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {trendQuery.data?.net_asset.some((value) => value < 0) ? analysisCopy.noStack : analysisCopy.stack}
                </p>
              </div>
              <CardActionLink to="/analytics?view=overview" label={analysisCopy.goAnalytics} />
            </div>
            {trendQuery.data?.dates.length ? (
              <div className="flex flex-wrap gap-1.5">
                <TrendTag label={analysisCopy.asset} value={formatCurrency(latest.totalAsset, baseCurrency)} color="bg-primary" />
                <TrendTag label={analysisCopy.net} value={formatCurrency(latest.netAsset, baseCurrency)} color="bg-positive" />
                <TrendTag label={analysisCopy.debt} value={formatCurrency(latest.totalLiability, baseCurrency)} color="bg-negative" />
              </div>
            ) : null}
          </CardHeader>
          <CardContent>
            {trendQuery.isError && !isNetworkError(trendQuery.error) ? (
              <div className="rounded-xl border border-negative/30 bg-negative-tint/70 p-4 text-sm text-negative">
                <p className="font-medium">{analysisCopy.trendError}</p>
                <p className="mt-1 text-xs text-negative">{friendlyError(trendQuery.error)}</p>
              </div>
            ) : null}
            {trendUnavailable ? null : trendQuery.data ? (
              trendQuery.data.dates.length > 0 ? <TrendView data={trendQuery.data} unit={settingsQuery.data?.base_currency ?? analysisCopy.base} /> : <p className="ledger-well mt-3 p-4 text-sm text-muted-foreground">{analysisCopy.noTrend}</p>
            ) : (
              <Skeleton className="h-[17rem] w-full" />
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle>{analysisCopy.highestAssets}</CardTitle>
                <p className="text-xs leading-relaxed text-muted-foreground">{analysisCopy.holdingShare}</p>
              </div>
              <CardActionLink to="/entry" label={analysisCopy.goHoldings} />
            </div>
          </CardHeader>
          <CardContent>
            {holdingsQuery.isError && !isNetworkError(holdingsQuery.error) ? (
              <div className="mb-3 rounded-xl border border-negative/30 bg-negative-tint/70 p-4 text-sm text-negative">
                <p className="font-medium">{analysisCopy.holdingsError}</p>
                <p className="mt-1 text-xs text-negative">{friendlyError(holdingsQuery.error)}</p>
              </div>
            ) : null}
            {holdingsUnavailable || holdingsQuery.isPending ? (
              <p className="ledger-well mt-3 p-4 text-sm text-muted-foreground">
                {holdingsQuery.isPending ? analysisCopy.holdingsLoading : analysisCopy.readFailed}
              </p>
            ) : topAssets.length ? (
              <ol className="divide-y divide-border/70">
                {topAssets.map((item, index) => {
                  const share = holdingsTotal > 0 ? item.amount_base / holdingsTotal * 100 : 0;
                  return <li key={item.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 py-2.5">
                    <span aria-hidden="true" className="pt-0.5 font-mono text-xs font-semibold text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <p className="text-sm font-semibold">{item.name}</p>
                        <FormattedAmount value={formatCurrency(item.amount_base, baseCurrency)} className="ml-auto text-sm" />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <Badge variant="subtle" className="px-1.5 py-0 font-mono text-[10px]">{item.currency}</Badge>
                        <span className="flex items-center gap-1.5"><span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', memberColor(item.member_id).dot)} />
                          {membersById.get(item.member_id) ?? analysisCopy.memberNumber(item.member_id)}
                        </span>
                        <span className="ml-auto font-mono tabular-nums">{formatPercent(share, 1)}</span>
                      </div>
                      <div aria-hidden="true" className="bg-hatch-subtle h-1.5 overflow-hidden rounded-full bg-surface-strong">
                        <div className="h-full rounded-full bg-primary/80" style={{ width: Math.min(100, Math.max(0, share)) + '%' }} />
                      </div>
                    </div>
                  </li>;
                })}
              </ol>
            ) : <p className="ledger-well mt-3 p-4 text-sm text-muted-foreground">{analysisCopy.noData}</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{analysisCopy.rebalanceWarning}</CardTitle>
            <CardActionLink to="/entry" label={analysisCopy.navigateEntry} />
          </div>
          {rebalanceQuery.data ? (
            <p className="text-xs text-muted-foreground">{analysisCopy.participating}{formatCurrency(rebalanceQuery.data.participating_amount, baseCurrency)}
              {' · '}{analysisCopy.excluded}{rebalanceQuery.data.excluded_count}{analysisCopy.itemUnit}{formatCurrency(rebalanceQuery.data.excluded_amount, baseCurrency)}
            </p>
          ) : null}
        </CardHeader>
        <CardContent>
          {rebalanceQuery.isError && !isNetworkError(rebalanceQuery.error) ? (
            <div className="rounded-lg border border-negative/30 bg-negative-tint/70 p-4 text-sm text-negative">
              <p className="font-medium">{analysisCopy.rebalanceError}</p>
              <p className="mt-1 text-xs text-negative">{friendlyError(rebalanceQuery.error)}</p>
            </div>
          ) : null}
          {rebalanceUnavailable ? null : rebalanceQuery.isPending ? <Skeleton className="h-24 w-full" /> : !rebalanceQuery.data?.valid ? (
            <div className="rounded-xl border border-warning/30 bg-warning-tint/70 p-4 text-sm text-warning">
              <p className="font-medium">
                {rebalanceQuery.data?.reason === 'invalid_target_total'
                  ? analysisCopy.targetMismatch
                  : rebalanceQuery.data?.reason === 'zero_participating_amount'
                    ? analysisCopy.zeroPool
                    : analysisCopy.noParticipating}
              </p>
              {rebalanceQuery.data?.reason === 'invalid_target_total' ? (
                <div className="mt-1 space-y-1 text-xs text-warning">
                  {rebalanceQuery.data.allocations.filter((allocation) => !allocation.valid).map((allocation) => (
                    <p key={allocation.member_id ?? 'family'}>
                      {allocation.member_name}{analysisCopy.targetTotal}{formatPercent(allocation.target_ratio_total)}，
                      {allocation.target_ratio_gap > 0 ? analysisCopy.shortBy : analysisCopy.overBy} {formatPercent(Math.abs(allocation.target_ratio_gap))}。
                    </p>
                  ))}
                  <p>{analysisCopy.adjustTargets}</p>
                </div>
              ) : (
                <p className="mt-1 text-xs text-warning">{analysisCopy.setTargets}</p>
              )}
              <Link className={buttonVariants({ size: 'sm', variant: 'outline', className: 'mt-3' })} to="/entry">
                {analysisCopy.navigateEntry}
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rebalanceQuery.data.items.map((item) => (
                <div
                  key={item.id}
                  className="ledger-well group min-w-0 rounded-xl p-4"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words text-sm font-semibold">{item.name}</p>
                    <Badge dot variant={item.status === '超配' ? 'danger' : 'success'}>
                      {item.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.adjustment_amount >= 0 ? analysisCopy.buyAdvice : analysisCopy.sellAdvice}
                  </p>
                  <p className={cn(
                    'mt-1 break-words text-xl font-semibold tabular-nums lg:text-2xl 2xl:text-3xl',
                    item.adjustment_amount >= 0 ? 'text-positive' : 'text-negative'
                  )}>
                    <FormattedAmount value={formatCurrency(Math.abs(item.adjustment_amount), baseCurrency)} />
                  </p>
                  <div className="mt-3 space-y-2">
                    <AllocationTrack label={analysisCopy.current} ratio={item.current_ratio} />
                    <AllocationTrack label={analysisCopy.allocationTarget} ratio={item.target_ratio} target />
                    <p className="text-xs text-muted-foreground">{analysisCopy.deviation}{formatPercent(item.deviation)}</p>
                  </div>
                  <div className="mt-3 grid gap-2 min-[440px]:grid-cols-2">
                    <SummaryWell label={analysisCopy.currentAmount} value={formatCurrency(item.current_amount, baseCurrency)} className="bg-card" />
                    <SummaryWell label={analysisCopy.targetAmount} value={formatCurrency(item.target_amount, baseCurrency)} className="bg-card" />
                  </div>
                </div>
              ))}
              {rebalanceQuery.data.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">{analysisCopy.noDeviation}</p>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Delta({ value, liability = false, concise = false }: { value: number | null; liability?: boolean; concise?: boolean }) {
  if (value == null || !Number.isFinite(value)) return null;
  const Icon = value < 0 ? ArrowDownRight : ArrowUpRight;
  const variant = value === 0 ? 'subtle' : (liability ? value < 0 : value > 0) ? 'success' : 'danger';
  return <Badge variant={variant} className={cn('font-mono tabular-nums', concise && 'px-1.5 py-0 text-[10px]')}>
    {value !== 0 && <Icon aria-hidden="true" size={12} />}
    {formatDelta(value)}
    <span className={concise ? 'sr-only' : 'font-sans font-medium'}>{analysisCopy.previous}</span>
  </Badge>;
}

function SummaryWell({ label, value, delta, liability, loading, className }: {
  label: string; value: string; delta?: number | null; liability?: boolean; loading?: boolean; className?: string;
}) {
  return <div className={cn('ledger-well space-y-1.5 px-3 py-2.5', className)}>
    <p className="text-xs leading-relaxed text-muted-foreground">{label}</p>
    {loading ? <Skeleton className="h-5 w-24" /> : <FormattedAmount value={value} className="block text-base leading-tight tracking-tight" />}
    {delta != null && <Delta value={delta} liability={liability} concise />}
  </div>;
}

function TrendTag({ label, value, color }: { label: string; value: string; color: string }) {
  return <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg border border-border/65 bg-surface-subtle px-2 py-1 text-xs text-muted-foreground">
    <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', color)} />
    {label}<FormattedAmount value={value} className="text-foreground" />
  </span>;
}

function AllocationTrack({ label, ratio, target }: { label: string; ratio: number; target?: boolean }) {
  return <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(3.75rem,auto)] items-center gap-2 text-xs text-muted-foreground">
    <span>{label}</span>
    <div aria-hidden="true" className="bg-hatch-subtle h-1.5 overflow-hidden rounded-full bg-surface-strong">
      <div className={cn('h-full rounded-full', target ? 'bg-hatch-subtle bg-primary/20' : 'bg-primary')}
        style={{ width: Math.min(100, Math.max(0, ratio)) + '%' }} />
    </div>
    <span className="text-right font-mono tabular-nums">{formatPercent(ratio, 1)}</span>
  </div>;
}
