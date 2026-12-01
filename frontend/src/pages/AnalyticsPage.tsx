import { analysisCopy } from '../content/analytics.ts';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useShallow } from 'zustand/react/shallow';

import { AnalyticsDateRangePicker } from '../components/analytics/AnalyticsDateRangePicker';
import {
  isAnalyticsDateRangeReady,
  resolveAnalyticsDateRange,
  resolveNextSelectedCurrency,
  shouldLoadSettingsForView,
} from '../components/analytics/analyticsPageState';
import { CurrencyAnalyticsSection } from '../components/analytics/CurrencyAnalyticsSection';
import { CashflowAnalyticsSection } from '../components/analytics/CashflowAnalyticsSection';
import { OverviewAnalyticsSection } from '../components/analytics/OverviewAnalyticsSection';
import { RiskAnalyticsSection } from '../components/analytics/RiskAnalyticsSection';
import { Button, buttonVariants } from '../components/ui/button';
import { PageHeader } from '../components/layout/PageHeader';
import { Select } from '../components/ui/select';
import { queryKeys } from '../services/holdingRelatedQueries';
import {
  fetchAnalyticsDateBounds,
  fetchCorrelation,
  fetchCurrencyOverview,
  fetchRebalance,
  fetchSankey,
  fetchTrend,
  fetchVolatility,
} from '../services/analytics';
import { civilDay } from '../services/chartData';
import { fetchSettings } from '../services/settings';
import { formatCurrencyLabel } from '../utils/currency';
import { formatError } from '../utils/formatError';
import { type AnalyticsView, useUIStore } from '../store/uiStore';

const VIEW_OPTIONS: Array<{ value: AnalyticsView; label: string }> = [
  { value: 'overview', label: analysisCopy.overview },
  { value: 'risk', label: analysisCopy.risk },
  { value: 'currency', label: analysisCopy.currency },
  { value: 'cashflow', label: analysisCopy.cashflow },
];

export function AnalyticsPage() {
  const {
    analyticsDateRange: storedAnalyticsDateRange,
    analyticsDateRangeInitialized,
    analyticsView: savedView,
    selectedAnalyticsCurrency: savedCurrency,
    setAnalyticsDateRange,
    setAnalyticsView,
    setSelectedAnalyticsCurrency,
  } = useUIStore(
    useShallow((state) => ({
      analyticsDateRange: state.analyticsDateRange,
      analyticsDateRangeInitialized: state.analyticsDateRangeInitialized,
      analyticsView: state.analyticsView,
      selectedAnalyticsCurrency: state.selectedAnalyticsCurrency,
      setAnalyticsDateRange: state.setAnalyticsDateRange,
      setAnalyticsView: state.setAnalyticsView,
      setSelectedAnalyticsCurrency: state.setSelectedAnalyticsCurrency,
    }))
  );

  const [params, setParams] = useSearchParams();
  const requestedView = params.get('view');
  const analyticsView = VIEW_OPTIONS.find(item => item.value === requestedView)?.value
    ?? VIEW_OPTIONS.find(item => item.value === savedView)?.value ?? 'overview';
  const requestedStart = params.get('start') ?? '';
  const requestedEnd = params.get('end') ?? '';
  const explicitRange = civilDay(requestedStart) && civilDay(requestedEnd) && requestedStart <= requestedEnd;
  const requestedCurrency = params.get('currency') ?? savedCurrency;

  const analyticsDateBoundsQuery = useQuery({
    queryKey: queryKeys.analyticsDateBounds.all(),
    queryFn: fetchAnalyticsDateBounds,
    enabled: analyticsView !== 'currency' && analyticsView !== 'cashflow',
  });

  const analyticsDateRange =
    resolveAnalyticsDateRange({
      storedRange: explicitRange ? { startDate: requestedStart, endDate: requestedEnd } : storedAnalyticsDateRange,
      initialized: explicitRange || analyticsDateRangeInitialized,
      bounds: analyticsDateBoundsQuery.data,
    });
  const analyticsDateRangeReady = isAnalyticsDateRangeReady(analyticsDateRange);
  const dateBoundsFailed = analyticsDateBoundsQuery.isError && !analyticsDateBoundsQuery.data;

  useEffect(() => {
    if (!analyticsDateBoundsQuery.data) {
      return;
    }
    if (!analyticsDateRangeInitialized ||
        analyticsDateRange.startDate !== storedAnalyticsDateRange.startDate ||
        analyticsDateRange.endDate !== storedAnalyticsDateRange.endDate) {
      setAnalyticsDateRange(analyticsDateRange);
    }
  }, [analyticsDateBoundsQuery.data, analyticsDateRangeInitialized, analyticsDateRange.startDate,
    analyticsDateRange.endDate, storedAnalyticsDateRange.startDate, storedAnalyticsDateRange.endDate, setAnalyticsDateRange]);

  const handleRangeChange = (nextRange: { startDate: string; endDate: string }) => {
    const next = new URLSearchParams(params);
    next.set('start', nextRange.startDate);
    next.set('end', nextRange.endDate);
    setParams(next);
  };

  // 分析端点 staleTime 30s：编辑 holdings 后不立即触发分析端点 refetch（雪崩），
  // 让用户切回分析页 ≥30s 后自然 stale 重 fetch；30s 内连续切来切去命中缓存。
  const ANALYTICS_STALE_MS = 30_000;
  const trendQuery = useQuery({
    queryKey: queryKeys.trend.range(analyticsDateRange),
    queryFn: ({ signal }) => fetchTrend(analyticsDateRange, signal),
    enabled: analyticsView === 'overview' && analyticsDateRangeReady,
    staleTime: ANALYTICS_STALE_MS,
  });
  const volatilityQuery = useQuery({
    queryKey: queryKeys.volatility.range(analyticsDateRange),
    queryFn: ({ signal }) => fetchVolatility(analyticsDateRange, signal),
    enabled: analyticsView === 'risk' && analyticsDateRangeReady,
    staleTime: ANALYTICS_STALE_MS,
  });
  const correlationQuery = useQuery({
    queryKey: queryKeys.correlation.range(analyticsDateRange),
    queryFn: ({ signal }) => fetchCorrelation(analyticsDateRange, signal),
    enabled: analyticsView === 'risk' && analyticsDateRangeReady,
    staleTime: ANALYTICS_STALE_MS,
  });
  const sankeyQuery = useQuery({
    queryKey: queryKeys.sankey.range(analyticsDateRange),
    queryFn: ({ signal }) => fetchSankey(analyticsDateRange, signal),
    enabled: analyticsView === 'overview' && analyticsDateRangeReady,
    staleTime: ANALYTICS_STALE_MS,
  });
  const rebalanceQuery = useQuery({
    queryKey: queryKeys.rebalance.range(analyticsDateRange),
    queryFn: ({ signal }) => fetchRebalance(analyticsDateRange, signal),
    enabled: analyticsView === 'risk' && analyticsDateRangeReady,
    staleTime: ANALYTICS_STALE_MS,
  });
  const currencyOverviewQuery = useQuery({
    queryKey: queryKeys.currencyOverview.all(),
    queryFn: fetchCurrencyOverview,
    enabled: analyticsView === 'currency',
    staleTime: ANALYTICS_STALE_MS,
  });
  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.all(),
    queryFn: fetchSettings,
    enabled: shouldLoadSettingsForView(analyticsView),
  });

  const failedQueries = (analyticsView === 'risk' ? [volatilityQuery,correlationQuery,rebalanceQuery] :
    analyticsView === 'overview' ? [trendQuery,sankeyQuery] : analyticsView === 'currency' ? [currencyOverviewQuery] : [])
    .filter(q => q.isError);
  const currencyReady = Boolean(settingsQuery.data);
  const currencySummaries = currencyOverviewQuery.data?.currencies ?? [];
  const selectedCurrency = resolveNextSelectedCurrency({ analyticsView, currencySummaries, selectedCurrency: requestedCurrency });
  const selectedSummary = currencyOverviewQuery.data?.details[selectedCurrency]?.summary;
  const selectedDetail = currencyOverviewQuery.data?.details[selectedCurrency];

  useEffect(() => {
    if (analyticsView !== savedView) setAnalyticsView(analyticsView);
    if (selectedCurrency && selectedCurrency !== savedCurrency) setSelectedAnalyticsCurrency(selectedCurrency);
    // Canonicalize the first visit as well: Back restores the URL's filters even
    // after the persisted default has changed on a subsequent page.
    const next = new URLSearchParams(params);
    next.set('view', analyticsView);
    if (analyticsView === 'currency' && selectedCurrency) next.set('currency', selectedCurrency);
    if ((analyticsView === 'overview' || analyticsView === 'risk') && analyticsDateBoundsQuery.data) {
      next.set('start', analyticsDateRange.startDate);
      next.set('end', analyticsDateRange.endDate);
    }
    if (String(next) !== String(params)) setParams(next, { replace: true });
  }, [analyticsView, savedView, selectedCurrency, savedCurrency, setAnalyticsView, setSelectedAnalyticsCurrency,
    params, setParams, analyticsDateBoundsQuery.data, analyticsDateRange.startDate, analyticsDateRange.endDate]);

  return (
    <div className="space-y-6">
      <PageHeader title={analysisCopy.page} description={analysisCopy.description} actions={
        <div className="min-w-0 max-w-full">
          {analyticsView === 'currency' ? (
            currencySummaries.length > 0 ? (
              <div className="flex flex-col gap-3 rounded-xl bg-secondary p-2.5 sm:flex-row sm:items-center">
                <div className="min-w-0 px-2 py-1">
                  <label htmlFor="analytics-currency" className="text-xs font-medium text-muted-foreground">{analysisCopy.currencyFilter}</label>
                  <p className="mt-1 text-xs text-muted-foreground">{analysisCopy.currencyHint}</p>
                </div>
                <Select
                  id="analytics-currency"
                  wrapperClassName="sm:ml-auto sm:w-[220px]"
                  className="font-medium"
                  value={selectedCurrency}
                  onChange={(event) => {
                    const next = new URLSearchParams(params);
                    next.set('currency', event.target.value);
                    setParams(next);
                  }}
                  options={currencySummaries.map((item) => ({
                    value: item.currency,
                    label: formatCurrencyLabel(item.currency),
                  }))}
                />
              </div>
            ) : (
              <div className="inline-flex h-11 w-full items-center rounded-2xl bg-secondary px-4 text-sm text-muted-foreground">
                {currencyOverviewQuery.isPending ? analysisCopy.loadingCurrency : currencyOverviewQuery.isError ? analysisCopy.currencyUnavailable : analysisCopy.noCurrency}
              </div>
            )
          ) : analyticsView === 'cashflow' ? null : (
            <AnalyticsDateRangePicker
              startDate={analyticsDateRange.startDate}
              endDate={analyticsDateRange.endDate}
              minDate={analyticsDateBoundsQuery.data?.start_date ?? analyticsDateRange.startDate}
              maxDate={analyticsDateBoundsQuery.data?.end_date ?? analyticsDateRange.endDate}
              onRangeChange={handleRangeChange}
            />
          )}
        </div>
      } />

      <nav aria-label={analysisCopy.viewNav} className="grid w-fit max-w-full grid-cols-2 gap-1 rounded-xl bg-muted p-1 min-[440px]:flex min-[440px]:flex-wrap">
        {VIEW_OPTIONS.map((item) => (
          <Link
            key={item.value}
            to={{ search: new URLSearchParams({ ...Object.fromEntries(params), view: item.value }).toString() }}
            aria-current={analyticsView === item.value ? 'page' : undefined}
            className={buttonVariants({variant: analyticsView === item.value ? 'default' : 'ghost', size: 'sm'})}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {failedQueries.length > 0 && <Button variant="outline" size="sm" disabled={failedQueries.some(q => q.isFetching)} onClick={() => failedQueries.forEach(q => void q.refetch())}>{analysisCopy.retryCharts}</Button>}
      {(analyticsView === 'risk' || analyticsView === 'currency') && !currencyReady && (
        settingsQuery.isError ? <div role="alert">{analysisCopy.baseFailed}<Button size="sm" variant="outline" onClick={() => settingsQuery.refetch()}>{analysisCopy.retrySettings}</Button></div>
          : <p role="status">{analysisCopy.basePending}</p>
      )}
      {dateBoundsFailed && (analyticsView === 'overview' || analyticsView === 'risk') ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">{analysisCopy.dateError}{formatError(analyticsDateBoundsQuery.error)}
          <Button variant="outline" onClick={() => analyticsDateBoundsQuery.refetch()} disabled={analyticsDateBoundsQuery.isFetching}>{analysisCopy.retry}</Button>
        </div>
      ) : null}
      {analyticsView === 'cashflow' ? <CashflowAnalyticsSection /> : null}
      {analyticsView === 'overview' && !dateBoundsFailed ? (
        <OverviewAnalyticsSection
          baseCurrency={settingsQuery.data?.base_currency ?? analysisCopy.base}
          trendData={trendQuery.data}
          trendError={trendQuery.error}
          trendIsError={trendQuery.isError}
          trendIsLoading={trendQuery.isPending}
          sankeyData={sankeyQuery.data}
          sankeyError={sankeyQuery.error}
          sankeyIsError={sankeyQuery.isError}
          sankeyIsLoading={sankeyQuery.isPending}
        />
      ) : null}

      {analyticsView === 'risk' && currencyReady && !dateBoundsFailed ? (
        <RiskAnalyticsSection
          volatilityData={volatilityQuery.data}
          volatilityError={volatilityQuery.error}
          volatilityIsError={volatilityQuery.isError}
          volatilityIsLoading={volatilityQuery.isPending}
          correlationData={correlationQuery.data}
          correlationError={correlationQuery.error}
          correlationIsError={correlationQuery.isError}
          correlationIsLoading={correlationQuery.isPending}
          rebalanceData={rebalanceQuery.data}
          rebalanceError={rebalanceQuery.error}
          rebalanceIsError={rebalanceQuery.isError}
          rebalanceIsLoading={rebalanceQuery.isPending}
          baseCurrency={settingsQuery.data?.base_currency ?? 'CNY'}
        />
      ) : null}

      {analyticsView === 'currency' && currencyReady ? (
        <CurrencyAnalyticsSection
          currencySummaries={currencySummaries}
          selectedSummary={selectedSummary}
          selectedDetail={selectedDetail}
          currencyOverviewError={currencyOverviewQuery.error}
          currencyOverviewIsError={currencyOverviewQuery.isError}
          currencyOverviewIsLoading={currencyOverviewQuery.isLoading}
          baseCurrency={settingsQuery.data?.base_currency ?? 'CNY'}
        />
      ) : null}
    </div>
  );
}
