import { analysisCopy } from '../../content/analytics.ts';
import { SankeyChart } from 'echarts/charts';
import { TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import type { cashflowFlow } from '../cashflow/cashflowChartOptions';
import { formatCurrency } from '../../utils/format';
import { ECharts } from './ECharts';

use([SankeyChart, TooltipComponent]);

export function CashflowSankey({ flow, currency }: { flow: ReturnType<typeof cashflowFlow>; currency: string }) {
  return <div className="overflow-x-auto"><div className="min-w-[680px]">
    <ECharts
      style={{ height: flow.height }}
      option={{
        tooltip: {
          renderMode: 'richText',
          formatter: (params: {
            data?: { labelText?: string };
            value?: number;
          }) =>
            `${params.data?.labelText ?? analysisCopy.flowEstimate}\n${formatCurrency(Number(params.value ?? 0), currency)}`,
        },
        series: [
          {
            type: 'sankey',
            draggable: false,
            left: 190,
            right: 140,
            top: 30,
            bottom: 40,
            data: flow.nodes,
            links: flow.links,
            nodeWidth: 14,
            nodeGap: 18,
            layoutIterations: 32,
            emphasis: { focus: 'adjacency' },
            lineStyle: { color: 'source', opacity: 0.3 },
            label: {
              color: 'hsl(var(--foreground))',
              fontSize: 12,
              width: 175,
              overflow: 'truncate',
            },
          },
        ],
      }}
    />
  </div></div>;
}
