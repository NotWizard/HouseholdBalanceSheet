import { Suspense, lazy, useRef, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Coins } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Skeleton } from '../ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import type { CurrencyOverviewDetail, CurrencySummary } from '../../services/analytics';
import { formatCurrencyLabel } from '../../utils/currency';
import { formatCurrency, formatPercent } from '../../utils/format';
import { FINANCIAL_COLORS } from '../../lib/financialColors';

const CurrencyExposureChart = lazy(() =>
  import('../charts/CurrencyExposureChart').then((module) => ({ default: module.CurrencyExposureChart }))
);
const CurrencyBreakdownChart = lazy(() =>
  import('../charts/CurrencyBreakdownChart').then((module) => ({ default: module.CurrencyBreakdownChart }))
);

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
            <ErrorState text={`币种汇总加载失败：${formatError(currencyOverviewError)}`} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (currencyOverviewIsLoading) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">正在加载币种汇总...</CardContent>
        </Card>
      </div>
    );
  }

  if (currencySummaries.length === 0 || !selectedSummary || !selectedDetail) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-8">
            <EmptyState icon={<Coins className="h-5 w-5 text-primary" />} text="暂无币种汇总数据，录入资产负债后即可查看。" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="总资产"
          value={formatCurrency(selectedSummary.total_asset, selectedSummary.currency)}
          delta="选中币种资产总额"
          color={FINANCIAL_COLORS.asset}
        />
        <MetricCard
          title="总负债"
          value={formatCurrency(selectedSummary.total_liability, selectedSummary.currency)}
          delta="选中币种负债总额"
          color={FINANCIAL_COLORS.liability}
        />
        <MetricCard
          title="净资产"
          value={formatCurrency(selectedSummary.net_asset, selectedSummary.currency)}
          delta="资产减去负债后的净敞口"
          color={FINANCIAL_COLORS.netAsset}
        />
        <MetricCard
          title="条目数"
          value={String(selectedSummary.asset_count + selectedSummary.liability_count)}
          delta={`资产 ${selectedSummary.asset_count} / 负债 ${selectedSummary.liability_count}`}
        />
      </div>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">各币种资产负债对比</CardTitle>
          <CardDescription>为便于跨币种比较，这里统一按基准币 {baseCurrency} 折算展示。</CardDescription>
          <p className="text-xs text-muted-foreground">柱顶显示折算金额，悬停查看完整数值；窄屏可左右滑动。</p>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-[360px] w-full" />}>
            <CurrencyExposureChart data={currencySummaries} baseCurrency={baseCurrency} />
          </Suspense>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">{formatCurrencyLabel(selectedSummary.currency)}资产构成</CardTitle>
            <CardDescription>查看该币种下每项资产占总资产的比例。</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-[360px] w-full" />}>
              <CurrencyBreakdownChart
                currency={selectedSummary.currency}
                items={selectedDetail.asset_breakdown}
                emptyText="当前币种下暂无资产"
              />
            </Suspense>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">{formatCurrencyLabel(selectedSummary.currency)}负债构成</CardTitle>
            <CardDescription>查看该币种下每项负债占总负债的比例。</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-[360px] w-full" />}>
              <CurrencyBreakdownChart
                currency={selectedSummary.currency}
                items={selectedDetail.liability_breakdown}
                emptyText="当前币种下暂无负债"
              />
            </Suspense>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{formatCurrencyLabel(selectedSummary.currency)}明细表</CardTitle>
          <CardDescription>查看该币种下各项资产与负债的分类路径、金额和占比。</CardDescription>
        </CardHeader>
        <CardContent>
          <CurrencyDetailTable items={selectedDetail.items} currency={selectedSummary.currency} />
        </CardContent>
      </Card>
    </div>
  );
}

// 单币种 items 上百条时 >50 走 react-virtual；<=50 直接 map。行高估为 48px，overscan 8。
function CurrencyDetailTable({
  items,
  currency,
}: {
  items: CurrencyOverviewDetail['items'];
  currency: string;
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
            <TableHead>名称</TableHead>
            <TableHead>类型</TableHead>
            <TableHead>三级分类路径</TableHead>
            <TableHead className="text-right">原币金额</TableHead>
            <TableHead className="text-right">占比</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={`${item.type}-${item.id}`}>
              <TableCell className="max-w-64 break-words font-medium">{item.name}</TableCell>
              <TableCell>
                <Badge variant={item.type === 'asset' ? 'success' : 'danger'}>
                  {item.type === 'asset' ? '资产' : '负债'}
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
            <TableHead>名称</TableHead>
            <TableHead>类型</TableHead>
            <TableHead>三级分类路径</TableHead>
            <TableHead className="text-right">原币金额</TableHead>
            <TableHead className="text-right">占比</TableHead>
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
                    {item.type === 'asset' ? '资产' : '负债'}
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
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold" style={{ color }}>{value}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          <span style={{ color }}>{delta}</span>
        </p>
      </CardContent>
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
  return <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-6 text-center text-sm text-rose-700">{text}</div>;
}

function formatError(error: unknown) {
  return error instanceof Error ? error.message : '请求失败';
}

