import { analysisCopy } from '../../content/analytics.ts';
import { type ReactNode } from 'react';
import { Coins } from 'lucide-react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Skeleton } from '../ui/skeleton';
import type { SankeyData, TrendData } from '../../services/analytics';

import { BalanceFlowView, TrendView } from '../charts/ChartViews';

type OverviewAnalyticsSectionProps = {
  baseCurrency: string;
  trendData?: TrendData;
  trendError: unknown;
  trendIsError: boolean;
  trendIsLoading: boolean;
  sankeyData?: SankeyData;
  sankeyError: unknown;
  sankeyIsError: boolean;
  sankeyIsLoading: boolean;
};

export function OverviewAnalyticsSection({
  baseCurrency,
  trendData,
  trendError,
  trendIsError,
  trendIsLoading,
  sankeyData,
  sankeyError,
  sankeyIsError,
  sankeyIsLoading,
}: OverviewAnalyticsSectionProps) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{analysisCopy.sumTrend}</CardTitle>
          <CardDescription>
            {trendData?.net_asset.some((value) => value < 0)
              ? analysisCopy.negativeTrend
              : analysisCopy.positiveTrend}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {trendIsError ? (
            <ErrorState text={analysisCopy.trendFailure(formatError(trendError))} />
          ) : trendIsLoading ? (
            <div role="status" aria-label={analysisCopy.loadingTrend}><Skeleton className="h-[360px] w-full" /></div>
          ) : (trendData?.dates.length ?? 0) > 0 ? (
            <TrendView data={trendData!} unit={baseCurrency} />
          ) : (
            <EmptyState icon={<Coins className="h-5 w-5 text-primary" />} text={analysisCopy.emptyTrend} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{analysisCopy.flowTitle}</CardTitle>
          <CardDescription>{analysisCopy.amountIn}{baseCurrency}{analysisCopy.flowIntro}</CardDescription>
        </CardHeader>
        <CardContent>
          {sankeyIsError ? (
            <ErrorState text={analysisCopy.flowFailure(formatError(sankeyError))} />
          ) : sankeyIsLoading ? (
            <div role="status" aria-label={analysisCopy.loadingFlow}><Skeleton className="h-[460px] w-full" /></div>
          ) : (sankeyData?.nodes.length ?? 0) > 0 ? (
            <BalanceFlowView data={sankeyData!} unit={baseCurrency} />
          ) : (
            <EmptyState icon={<Coins className="h-5 w-5 text-primary" />} text={analysisCopy.emptyAssetFlow} />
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
