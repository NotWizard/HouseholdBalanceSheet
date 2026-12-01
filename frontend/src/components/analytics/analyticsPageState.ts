import type {
  AnalyticsDateBounds,
  AnalyticsDateRange,
  CurrencySummary,
} from '../../services/analytics';

type AnalyticsViewLike = 'overview' | 'risk' | 'currency' | 'cashflow';

export function resolveAnalyticsDateRange(options: {
  storedRange: AnalyticsDateRange;
  initialized: boolean;
  bounds?: AnalyticsDateBounds;
}): AnalyticsDateRange {
  const { storedRange, initialized, bounds } = options;
  if (!bounds) {
    return storedRange;
  }
  const fullRange = { startDate: bounds.start_date, endDate: bounds.end_date };
  if (
    !initialized || !storedRange.startDate || !storedRange.endDate ||
    storedRange.startDate > storedRange.endDate ||
    storedRange.endDate < bounds.start_date || storedRange.startDate > bounds.end_date
  ) return fullRange;
  return {
    startDate: storedRange.startDate < bounds.start_date ? bounds.start_date : storedRange.startDate,
    endDate: storedRange.endDate > bounds.end_date ? bounds.end_date : storedRange.endDate,
  };
}

export function isAnalyticsDateRangeReady(
  range: AnalyticsDateRange
): boolean {
  return Boolean(range.startDate && range.endDate);
}

export function shouldLoadSettingsForView(view: AnalyticsViewLike): boolean {
  return view !== 'cashflow';
}

export function resolveNextSelectedCurrency(options: {
  analyticsView: AnalyticsViewLike;
  currencySummaries: CurrencySummary[];
  selectedCurrency: string;
}): string {
  const { analyticsView, currencySummaries, selectedCurrency } = options;
  if (analyticsView !== 'currency') {
    return selectedCurrency;
  }
  if (currencySummaries.length === 0) {
    return '';
  }
  if (
    selectedCurrency &&
    currencySummaries.some((item) => item.currency === selectedCurrency)
  ) {
    return selectedCurrency;
  }

  return currencySummaries[0].currency;
}
