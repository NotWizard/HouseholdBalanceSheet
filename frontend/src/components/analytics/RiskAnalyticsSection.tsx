import { Suspense, lazy, type ReactNode } from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Skeleton } from '../ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import type { CorrelationData, RebalanceData, VolatilityItem } from '../../services/analytics';
import { formatCurrency, formatPercent } from '../../utils/format';

const VolatilityChart = lazy(() => import('../charts/VolatilityChart').then((module) => ({ default: module.VolatilityChart })));
const CorrelationHeatmap = lazy(() =>
  import('../charts/CorrelationHeatmap').then((module) => ({ default: module.CorrelationHeatmap }))
);

type RiskAnalyticsSectionProps = {
  volatilityData?: VolatilityItem[];
  volatilityError: unknown;
  volatilityIsError: boolean;
  volatilityIsLoading: boolean;
  correlationData?: CorrelationData;
  correlationError: unknown;
  correlationIsError: boolean;
  correlationIsLoading: boolean;
  rebalanceData?: RebalanceData;
  rebalanceError: unknown;
  rebalanceIsError: boolean;
  rebalanceIsLoading: boolean;
  baseCurrency: string;
};

export function RiskAnalyticsSection({
  volatilityData,
  volatilityError,
  volatilityIsError,
  volatilityIsLoading,
  correlationData,
  correlationError,
  correlationIsError,
  correlationIsLoading,
  rebalanceData,
  rebalanceError,
  rebalanceIsError,
  rebalanceIsLoading,
  baseCurrency,
}: RiskAnalyticsSectionProps) {
  return (
    <div className="space-y-4">
      {/* 三张卡片各自独占一行，避免任何一张卡片的高度被相邻卡片牵着走：
          - 资产波动率柱图：高度 ~320-420 px（按数据条目数自适应），独占行后宽度更大、长资产名标签更不挤；
          - 相关性矩阵：高度按 N×N 资产数自适应（420-820 px），独占行后图表内部 max-width 居中以保持
            单元格接近正方形，不会被卡片宽度拉成横向长方形；
          - 再平衡提醒：表格行数随资产规模线性增长（无上限），独占行后纵向延伸不会牵动其他卡片。 */}
      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">资产波动率</CardTitle>
          <CardDescription>帮助识别当前组合中波动更高的资产项。</CardDescription>
        </CardHeader>
        <CardContent>
          {volatilityIsError ? (
            <ErrorState text={`波动率数据加载失败：${formatError(volatilityError)}`} />
          ) : volatilityIsLoading ? (
            <div role="status" aria-label="正在加载波动率数据"><Skeleton className="h-[320px] w-full" /></div>
          ) : (volatilityData ?? []).length > 0 ? (
            <Suspense fallback={<Skeleton className="h-[320px] w-full" />}>
              <VolatilityChart data={volatilityData ?? []} />
            </Suspense>
          ) : (
            <EmptyState icon={<AlertTriangle className="h-5 w-5 text-amber-500" />} text="数据样本不足，暂时无法计算波动率。" />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">相关性矩阵</CardTitle>
          <CardDescription>观察资产之间的联动程度，辅助分散配置决策。</CardDescription>
        </CardHeader>
        <CardContent>
          {correlationIsError ? (
            <ErrorState text={`相关性矩阵加载失败：${formatError(correlationError)}`} />
          ) : correlationIsLoading ? (
            <div role="status" aria-label="正在加载相关性数据"><Skeleton className="mx-auto h-[420px] w-full max-w-[580px]" /></div>
          ) : (correlationData?.assets.length ?? 0) < 2 ? (
            <EmptyState icon={<AlertTriangle className="h-5 w-5 text-amber-500" />} text="数据样本不足，无法计算相关性矩阵。" />
          ) : (
            <Suspense fallback={<Skeleton className="mx-auto h-[420px] w-full max-w-[580px]" />}>
              <CorrelationHeatmap data={correlationData!} />
            </Suspense>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">再平衡提醒</CardTitle>
          <CardDescription>
            参与再平衡资产 {formatCurrency(rebalanceData?.participating_amount ?? 0, baseCurrency)}
            {' · '}
            已排除 {rebalanceData?.excluded_count ?? 0} 项 {formatCurrency(rebalanceData?.excluded_amount ?? 0, baseCurrency)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rebalanceIsError ? (
            <ErrorState text={`再平衡提醒加载失败：${formatError(rebalanceError)}`} />
          ) : rebalanceIsLoading ? (
            <div role="status" aria-label="正在加载再平衡提醒"><Skeleton className="h-32 w-full" /></div>
          ) : !rebalanceData?.valid ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-6 text-sm text-amber-900">
              <p className="font-medium">
                {rebalanceData?.reason === 'invalid_target_total'
                  ? '目标占比尚未配平'
                  : rebalanceData?.reason === 'zero_participating_amount'
                    ? '参与再平衡的资产金额为零'
                    : '尚未配置参与再平衡的资产'}
              </p>
              {rebalanceData?.reason === 'invalid_target_total' ? (
                <div className="mt-2 space-y-1 text-xs text-amber-800">
                  {rebalanceData.allocations.filter((allocation) => !allocation.valid).map((allocation) => (
                    <p key={allocation.member_id ?? 'family'}>
                      {allocation.member_name}：目标占比合计 {formatPercent(allocation.target_ratio_total)}，
                      {allocation.target_ratio_gap > 0 ? '尚缺' : '超出'} {formatPercent(Math.abs(allocation.target_ratio_gap))}。
                    </p>
                  ))}
                  <p>请前往资产负债录入页修正为 100% 后查看调仓建议。</p>
                </div>
              ) : null}
            </div>
          ) : rebalanceData.items.length === 0 ? (
            <EmptyState icon={<Sparkles className="h-5 w-5 text-primary" />} text="当前配置在阈值范围内。" />
          ) : (
            <Table className="min-w-[960px] [&_td:not(:first-child)]:whitespace-nowrap">
              <TableHeader>
                <TableRow>
                  <TableHead>资产</TableHead>
                  <TableHead>成员</TableHead>
                  <TableHead>调整建议</TableHead>
                  <TableHead>当前金额</TableHead>
                  <TableHead>目标金额</TableHead>
                  <TableHead>当前占比</TableHead>
                  <TableHead>目标占比</TableHead>
                  <TableHead>偏离</TableHead>
                  <TableHead>状态</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rebalanceData.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-64 break-words font-medium">{row.name}</TableCell>
                    <TableCell>{row.member_name}</TableCell>
                    <TableCell className={row.adjustment_amount >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                      {row.adjustment_amount >= 0 ? '增持 ' : '减持 '}
                      {formatCurrency(Math.abs(row.adjustment_amount), baseCurrency)}
                    </TableCell>
                    <TableCell>{formatCurrency(row.current_amount, baseCurrency)}</TableCell>
                    <TableCell>{formatCurrency(row.target_amount, baseCurrency)}</TableCell>
                    <TableCell>{formatPercent(row.current_ratio)}</TableCell>
                    <TableCell>{formatPercent(row.target_ratio)}</TableCell>
                    <TableCell>{formatPercent(row.deviation)}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === '超配' ? 'danger' : 'success'}>{row.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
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
