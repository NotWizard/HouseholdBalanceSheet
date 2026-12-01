import { analysisCopy } from '../content/analytics.ts';
import { type ReactNode, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Banknote, Globe, Info, Receipt, Scale, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '../components/ui/badge';
import { buttonVariants } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { PageHeader } from '../components/layout/PageHeader';
import { cn } from '../lib/cn';
import { queryKeys } from '../services/holdingRelatedQueries';
import { fetchRebalance, fetchTrend } from '../services/analytics';
import { fetchHoldings } from '../services/holdings';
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

  const topAssets = useMemo(() => {
    return (holdingsQuery.data ?? [])
      .filter((row) => row.type === 'asset')
      .sort((a, b) => b.amount_base - a.amount_base)
      .slice(0, 5);
  }, [holdingsQuery.data]);

  const summaryLoading = trendQuery.isLoading || settingsQuery.isLoading;

  return (
    <div className="space-y-6">
      <PageHeader
        title={analysisCopy.overviewPage}
        description={analysisCopy.overviewDescription}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{analysisCopy.base}{baseCurrencyBadge}</Badge>
            <Badge variant="outline">{analysisCopy.fxSource}{fxProviderBadge}</Badge>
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

      {summaryUnavailable && !anyLoading ? (
        <Card className="border-border bg-muted/30">
          <CardContent className="p-4 text-center text-sm text-muted-foreground">
            {analysisCopy.noSummary}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title={analysisCopy.net}
            color="hsl(var(--positive))"
            value={formatCurrency(latest.netAsset, baseCurrency)}
            delta={formatDelta(latest.netAssetDelta)}
            positive={(latest.netAssetDelta ?? 0) >= 0}
            icon={<Wallet className="h-4 w-4" />}
            loading={summaryLoading}
          />
          <MetricCard
            title={analysisCopy.asset}
            color="hsl(var(--primary))"
            value={formatCurrency(latest.totalAsset, baseCurrency)}
            delta={formatDelta(latest.totalAssetDelta)}
            positive={(latest.totalAssetDelta ?? 0) >= 0}
            icon={<ArrowUpRight className="h-4 w-4" />}
            loading={summaryLoading}
          />
          <MetricCard
            title={analysisCopy.debt}
            color="hsl(var(--negative))"
            value={formatCurrency(latest.totalLiability, baseCurrency)}
            delta={formatDelta(latest.totalLiabilityDelta)}
            positive={(latest.totalLiabilityDelta ?? 0) <= 0}
            icon={<ArrowDownRight className="h-4 w-4" />}
            loading={summaryLoading}
          />
          <MetricCard
            title={analysisCopy.base}
            value={settingsQuery.data?.base_currency ?? '--'}
            caption={settingsQuery.data ? analysisCopy.provider(settingsQuery.data.fx_provider) : analysisCopy.settingLoading}
            icon={<Globe className="h-4 w-4" />}
            loading={settingsQuery.isLoading}
          />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <MetricCard
          title={analysisCopy.incomeEstimate}
          value={cashflow ? formatCurrency(Number(cashflow.income), cashflow.base_currency) : '—'}
          color="hsl(var(--primary))"
          caption={cashflowCaption}
          icon={<Banknote className="h-4 w-4" />}
          loading={cashflowQuery.isPending}
        />
        <MetricCard
          title={analysisCopy.expenseEstimate}
          value={cashflow ? formatCurrency(Number(cashflow.expense), cashflow.base_currency) : '—'}
          color="hsl(var(--negative))"
          caption={cashflowCaption}
          icon={<Receipt className="h-4 w-4" />}
          loading={cashflowQuery.isPending}
        />
        <MetricCard
          title={analysisCopy.surplusEstimate}
          value={cashflow ? formatCurrency(Number(cashflow.balance), cashflow.base_currency) : '—'}
          color={cashflow && Number(cashflow.balance) < 0 ? 'hsl(var(--negative))' : 'hsl(var(--positive))'}
          caption={cashflowCaption}
          icon={<Scale className="h-4 w-4" />}
          loading={cashflowQuery.isPending}
        />
      </div>
      {cashflow?.unconverted.length ? (
        <p className="text-sm text-warning">{cashflow.unconverted.length}{analysisCopy.missingRatesSummary}</p>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">{analysisCopy.totalTrend}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {trendQuery.data?.net_asset.some((value) => value < 0)
                ? analysisCopy.noStack
                : analysisCopy.stack}
            </p>
          </CardHeader>
          <CardContent>
            {trendQuery.isError && !isNetworkError(trendQuery.error) ? (
              <div className="rounded-lg border border-negative/30 bg-negative-tint/70 p-4 text-sm text-negative">
                <p className="font-medium">{analysisCopy.trendError}</p>
                <p className="mt-1 text-xs text-negative">{friendlyError(trendQuery.error)}</p>
              </div>
            ) : null}
            {trendUnavailable ? null : trendQuery.data ? (
              trendQuery.data.dates.length > 0 ? <TrendView data={trendQuery.data} unit={settingsQuery.data?.base_currency ?? analysisCopy.base} /> : <p className="text-sm text-muted-foreground">{analysisCopy.noTrend}</p>
            ) : (
              <Skeleton className="h-[360px] w-full" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">{analysisCopy.highestAssets}</CardTitle>
          </CardHeader>
          <CardContent>
            {holdingsQuery.isError && !isNetworkError(holdingsQuery.error) ? (
              <div className="mb-3 rounded-lg border border-negative/30 bg-negative-tint/70 p-4 text-sm text-negative">
                <p className="font-medium">{analysisCopy.holdingsError}</p>
                <p className="mt-1 text-xs text-negative">{friendlyError(holdingsQuery.error)}</p>
              </div>
            ) : null}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{analysisCopy.assetType}</TableHead>
                  <TableHead className="text-right">{analysisCopy.baseAmount}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {holdingsUnavailable || holdingsQuery.isPending ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-muted-foreground">
                      {holdingsQuery.isPending ? analysisCopy.holdingsLoading : analysisCopy.readFailed}
                    </TableCell>
                  </TableRow>
                ) : topAssets.length > 0 ? (
                  topAssets.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p className="font-medium">{item.name}</p>
                        <p className="text-xs text-muted-foreground">{item.currency}</p>
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(item.amount_base, baseCurrency)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-muted-foreground">{analysisCopy.noData}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{analysisCopy.rebalanceWarning}</CardTitle>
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
                  className="group min-w-0 rounded-2xl border border-border/60 bg-surface-subtle p-4 transition-all hover:bg-card hover:shadow-card"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words text-sm font-semibold">{item.name}</p>
                    <Badge variant={item.status === '超配' ? 'danger' : 'success'}>
                      {item.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.adjustment_amount >= 0 ? analysisCopy.buyAdvice : analysisCopy.sellAdvice}
                  </p>
                  <p className={cn(
                    'mt-1 text-xl font-semibold tabular-nums',
                    item.adjustment_amount >= 0 ? 'text-positive' : 'text-negative'
                  )}>
                    {formatCurrency(Math.abs(item.adjustment_amount), baseCurrency)}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 text-[12px] text-muted-foreground">
                    <span>{analysisCopy.current}{formatPercent(item.current_ratio)}</span>
                    <span>{analysisCopy.allocationTarget} {formatPercent(item.target_ratio)}</span>
                    <span>{analysisCopy.deviation}{formatPercent(item.deviation)}</span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-background/70 p-2">
                      <p className="text-muted-foreground">{analysisCopy.currentAmount}</p>
                      <p className="mt-1 font-medium tabular-nums">
                        {formatCurrency(item.current_amount, baseCurrency)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-background/70 p-2">
                      <p className="text-muted-foreground">{analysisCopy.targetAmount}</p>
                      <p className="mt-1 font-medium tabular-nums">
                        {formatCurrency(item.target_amount, baseCurrency)}
                      </p>
                    </div>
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

function MetricCard({
  title,
  value,
  delta,
  positive,
  icon,
  loading,
  color,
  caption,
}: {
  title: string;
  value: string;
  delta?: string;
  positive?: boolean;
  icon: ReactNode;
  loading: boolean;
  color?: string;
  caption?: string;
}) {
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {title}
          </CardTitle>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-foreground" style={color ? { color, backgroundColor: 'hsl(var(--secondary))' } : undefined}>
            {icon}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-9 w-32" />
        ) : (
          <p className="break-words text-xl font-semibold tracking-tight tabular-nums text-foreground lg:text-2xl 2xl:text-3xl" style={{ color }}>{value}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {caption ? <span className="text-muted-foreground">{caption}</span> : <>
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium',
              positive
                ? 'bg-positive-tint text-positive'
                : 'bg-negative-tint text-negative'
            )}
          >
            {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {delta}
          </span>
          <span className="text-muted-foreground">{analysisCopy.previous}</span>
          </>}
        </div>
      </CardContent>
    </Card>
  );
}
