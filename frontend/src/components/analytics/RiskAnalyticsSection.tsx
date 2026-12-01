import { analysisCopy } from '../../content/analytics.ts';
import { type ReactNode } from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Skeleton } from '../ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import type { CorrelationData, RebalanceData, VolatilityItem } from '../../services/analytics';
import { formatCurrency, formatPercent } from '../../utils/format';

import { RiskVolatilityView, RiskMatrixView } from '../charts/ChartViews';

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
          <CardTitle className="text-sm">{analysisCopy.riskVolatility}</CardTitle>
          <CardDescription>{analysisCopy.riskDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          {volatilityIsError ? (
            <ErrorState text={analysisCopy.volatilityFailure(formatError(volatilityError))} />
          ) : volatilityIsLoading ? (
            <div role="status" aria-label={analysisCopy.loadingVolatility}><Skeleton className="h-[320px] w-full" /></div>
          ) : (volatilityData ?? []).length > 0 ? (
            <RiskVolatilityView data={volatilityData!} />
          ) : (
            <EmptyState icon={<AlertTriangle className="h-5 w-5 text-warning" />} text={analysisCopy.noVolatility} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{analysisCopy.correlation}</CardTitle>
          <CardDescription>{analysisCopy.matrixDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          {correlationIsError ? (
            <ErrorState text={analysisCopy.matrixFailure(formatError(correlationError))} />
          ) : correlationIsLoading ? (
            <div role="status" aria-label={analysisCopy.loadingMatrix}><Skeleton className="mx-auto h-[420px] w-full max-w-[580px]" /></div>
          ) : (correlationData?.assets.length ?? 0) < 2 ? (
            <EmptyState icon={<AlertTriangle className="h-5 w-5 text-warning" />} text={analysisCopy.noMatrix} />
          ) : (
            <RiskMatrixView data={correlationData!} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{analysisCopy.rebalanceTitle}</CardTitle>
          {rebalanceData && <CardDescription>{analysisCopy.participating}{formatCurrency(rebalanceData?.participating_amount ?? 0, baseCurrency)}
            {' · '}{analysisCopy.excluded}{rebalanceData?.excluded_count ?? 0}{analysisCopy.itemUnit}{formatCurrency(rebalanceData?.excluded_amount ?? 0, baseCurrency)}
          </CardDescription>}
        </CardHeader>
        <CardContent>
          {rebalanceIsError ? (
            <ErrorState text={analysisCopy.allocationFailure(formatError(rebalanceError))} />
          ) : rebalanceIsLoading ? (
            <div role="status" aria-label={analysisCopy.loadingAllocations}><Skeleton className="h-32 w-full" /></div>
          ) : !rebalanceData?.valid ? (
            <div className="rounded-lg border border-warning/30 bg-warning-tint/70 p-6 text-sm text-warning">
              <p className="font-medium">
                {rebalanceData?.reason === 'invalid_target_total'
                  ? analysisCopy.targetMismatch
                  : rebalanceData?.reason === 'zero_participating_amount'
                    ? analysisCopy.zeroPool
                    : analysisCopy.noParticipating}
              </p>
              {rebalanceData?.reason === 'invalid_target_total' ? (
                <div className="mt-2 space-y-1 text-xs text-warning">
                  {rebalanceData.allocations.filter((allocation) => !allocation.valid).map((allocation) => (
                    <p key={allocation.member_id ?? 'family'}>
                      {allocation.member_name}{analysisCopy.targetTotal}{formatPercent(allocation.target_ratio_total)}，
                      {allocation.target_ratio_gap > 0 ? analysisCopy.shortBy : analysisCopy.overBy} {formatPercent(Math.abs(allocation.target_ratio_gap))}。
                    </p>
                  ))}
                  <p>{analysisCopy.fixTargets}</p>
                </div>
              ) : null}
            </div>
          ) : rebalanceData.items.length === 0 ? (
            <EmptyState icon={<Sparkles className="h-5 w-5 text-primary" />} text={analysisCopy.inRange} />
          ) : (
            <Table className="min-w-[960px] [&_td:not(:first-child)]:whitespace-nowrap">
              <TableHeader>
                <TableRow>
                  <TableHead>{analysisCopy.assetType}</TableHead>
                  <TableHead>{analysisCopy.member}</TableHead>
                  <TableHead>{analysisCopy.advice}</TableHead>
                  <TableHead>{analysisCopy.currentAmount}</TableHead>
                  <TableHead>{analysisCopy.targetAmount}</TableHead>
                  <TableHead>{analysisCopy.currentShare}</TableHead>
                  <TableHead>{analysisCopy.targetShare}</TableHead>
                  <TableHead>{analysisCopy.deviation}</TableHead>
                  <TableHead>{analysisCopy.status}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rebalanceData.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-64 break-words font-medium">{row.name}</TableCell>
                    <TableCell>{row.member_name}</TableCell>
                    <TableCell className={row.adjustment_amount >= 0 ? 'text-positive' : 'text-negative'}>
                      {row.adjustment_amount >= 0 ? analysisCopy.buy : analysisCopy.sell}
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
  return <div className="rounded-lg border border-negative/30 bg-negative-tint/70 p-6 text-center text-sm text-negative">{text}</div>;
}

function formatError(error: unknown) {
  return error instanceof Error ? error.message : analysisCopy.requestFailed;
}
