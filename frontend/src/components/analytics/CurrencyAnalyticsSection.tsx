import { analysisCopy } from '../../content/analytics.ts';
import { useRef, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Coins } from 'lucide-react';

import { Badge } from '../ui/badge';
import { FormattedAmount } from '../ui/FormattedAmount';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import type { CurrencyOverviewDetail, CurrencySummary } from '../../services/analytics';
import { formatCurrencyLabel } from '../../utils/currency';
import { formatCurrency, formatPercent } from '../../utils/format';

import { CurrencyBreakdownView, CurrencyExposureView } from '../charts/ChartViews';

type CurrencyAnalyticsSectionProps = {
  currencySummaries: CurrencySummary[];
  selectedSummary?: CurrencySummary;
  selectedDetail?: CurrencyOverviewDetail;
  currencyOverviewError: unknown;
  currencyOverviewIsError: boolean;
  currencyOverviewIsLoading: boolean;
  baseCurrency: string;
};

export function CurrencyAnalyticsSection({
  currencySummaries,
  selectedSummary,
  selectedDetail,
  currencyOverviewError,
  currencyOverviewIsError,
  currencyOverviewIsLoading,
  baseCurrency,
}: CurrencyAnalyticsSectionProps) {
  if (currencyOverviewIsError) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-8">
            <ErrorState text={analysisCopy.currencyFailure(formatError(currencyOverviewError))} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (currencyOverviewIsLoading) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">{analysisCopy.loadingCurrencySummary}</CardContent>
        </Card>
      </div>
    );
  }

  if (currencySummaries.length === 0 || !selectedSummary || !selectedDetail) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-8">
            <EmptyState icon={<Coins className="h-5 w-5 text-primary" />} text={analysisCopy.noCurrencyData} />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title={analysisCopy.asset}
          value={formatCurrency(selectedSummary.total_asset, selectedSummary.currency)}
          delta={analysisCopy.assetsInCurrency}
          color="bg-primary"
        />
        <MetricCard
          title={analysisCopy.debt}
          value={formatCurrency(selectedSummary.total_liability, selectedSummary.currency)}
          delta={analysisCopy.debtsInCurrency}
          color="bg-negative"
        />
        <MetricCard
          title={analysisCopy.net}
          value={formatCurrency(selectedSummary.net_asset, selectedSummary.currency)}
          delta={analysisCopy.currencyNet}
          color="bg-positive"
        />
        <MetricCard
          title={analysisCopy.itemCount}
          value={String(selectedSummary.asset_count + selectedSummary.liability_count)}
          delta={analysisCopy.itemCounts(selectedSummary.asset_count, selectedSummary.liability_count)}
        />
      </div>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{analysisCopy.compareCurrency}</CardTitle>
          <CardDescription>{analysisCopy.currencyComparisonPrefix}{baseCurrency}{analysisCopy.currencyComparisonSuffix}</CardDescription>
          <p className="text-xs text-muted-foreground">{analysisCopy.fxChartHint}</p>
        </CardHeader>
        <CardContent>
          <CurrencyExposureView data={currencySummaries} baseCurrency={baseCurrency} />
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">{formatCurrencyLabel(selectedSummary.currency)}{analysisCopy.compositionAsset}</CardTitle>
            <CardDescription>{analysisCopy.assetCompositionHint}</CardDescription>
          </CardHeader>
          <CardContent>
            <CurrencyBreakdownView
                currency={selectedSummary.currency}
                items={selectedDetail.asset_breakdown}
                title={analysisCopy.compositionAsset} emptyText={analysisCopy.noAsset}
              />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">{formatCurrencyLabel(selectedSummary.currency)}{analysisCopy.compositionDebt}</CardTitle>
            <CardDescription>{analysisCopy.debtCompositionHint}</CardDescription>
          </CardHeader>
          <CardContent>
            <CurrencyBreakdownView
                currency={selectedSummary.currency}
                items={selectedDetail.liability_breakdown}
                title={analysisCopy.compositionDebt} emptyText={analysisCopy.noDebt}
              />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{formatCurrencyLabel(selectedSummary.currency)}{analysisCopy.detailTable}</CardTitle>
          <CardDescription>{analysisCopy.detailHint}</CardDescription>
        </CardHeader>
        <CardContent>
          <CurrencyDetailTable items={selectedDetail.items} />
        </CardContent>
      </Card>
    </div>
  );
}

// 单币种 items 上百条时 >50 走 react-virtual；<=50 直接 map。行高估为 48px，overscan 8。
function CurrencyDetailTable({
  items,
}: {
  items: CurrencyOverviewDetail['items'];
}) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const shouldVirtualize = items.length > 50;
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 48,
    overscan: 8,
  });

  if (!shouldVirtualize) {
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{analysisCopy.name}</TableHead>
            <TableHead>{analysisCopy.type}</TableHead>
            <TableHead>{analysisCopy.classificationPath}</TableHead>
            <TableHead className="text-right">{analysisCopy.rawAmount}</TableHead>
            <TableHead className="text-right">{analysisCopy.share}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={`${item.type}-${item.id}`}>
              <TableCell className="max-w-64 break-words font-medium">{item.name}</TableCell>
              <TableCell>
                <Badge variant={item.type === 'asset' ? 'success' : 'danger'}>
                  {item.type === 'asset' ? analysisCopy.assetType : analysisCopy.debtType}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">{item.category_path || '—'}</TableCell>
              <TableCell className="text-right">{formatCurrency(item.amount_original, item.currency)}</TableCell>
              <TableCell className="text-right">{formatPercent(item.share_pct)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  const virtualItems = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom = virtualItems.length > 0 ? totalSize - virtualItems[virtualItems.length - 1].end : 0;

  return (
    <div ref={parentRef} className="overflow-auto" style={{ maxHeight: 520 }}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{analysisCopy.name}</TableHead>
            <TableHead>{analysisCopy.type}</TableHead>
            <TableHead>{analysisCopy.classificationPath}</TableHead>
            <TableHead className="text-right">{analysisCopy.rawAmount}</TableHead>
            <TableHead className="text-right">{analysisCopy.share}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paddingTop > 0 ? (
            <tr aria-hidden>
              <td colSpan={5} style={{ height: paddingTop }} />
            </tr>
          ) : null}
          {virtualItems.map((vrow) => {
            const item = items[vrow.index];
            return (
              <TableRow key={`${item.type}-${item.id}`}>
                <TableCell className="max-w-64 break-words font-medium">{item.name}</TableCell>
                <TableCell>
                  <Badge variant={item.type === 'asset' ? 'success' : 'danger'}>
                    {item.type === 'asset' ? analysisCopy.assetType : analysisCopy.debtType}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">{item.category_path || '—'}</TableCell>
                <TableCell className="text-right">{formatCurrency(item.amount_original, item.currency)}</TableCell>
                <TableCell className="text-right">{formatPercent(item.share_pct)}</TableCell>
              </TableRow>
            );
          })}
          {paddingBottom > 0 ? (
            <tr aria-hidden>
              <td colSpan={5} style={{ height: paddingBottom }} />
            </tr>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}

function MetricCard({
  title,
  value,
  delta,
  color,
}: {
  title: string;
  value: string;
  delta: string;
  color?: string;
}) {
  return (
    <Card className="space-y-3 p-4">
      <CardTitle className="flex items-center gap-2 text-sm">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${color ?? 'bg-muted-foreground'}`} />{title}
      </CardTitle>
      <div className="ledger-well space-y-1.5 px-3 py-3">
        <FormattedAmount value={value} className="block text-xl tracking-tight md:text-2xl" />
        <p className="text-xs text-muted-foreground">{delta}</p>
      </div>
    </Card>
  );
}

function EmptyState({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
      <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-secondary/60">{icon}</div>
      {text}
    </div>
  );
}

function ErrorState({ text }: { text: string }) {
  return <div className="rounded-lg border border-negative/30 bg-negative-tint/70 p-6 text-center text-sm text-negative">{text}</div>;
}

function formatError(error: unknown) {
  return error instanceof Error ? error.message : analysisCopy.requestFailed;
}

