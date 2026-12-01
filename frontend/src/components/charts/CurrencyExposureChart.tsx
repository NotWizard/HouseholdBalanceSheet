import { useMemo } from 'react';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GraphicComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';

import { ECharts } from './ECharts';
import { buildCurrencyExposureChartOption } from './chartOptions';

import type { CurrencySummary } from '../../services/analytics';

echarts.use([BarChart, GraphicComponent, GridComponent, LegendComponent, TooltipComponent]);

type Props = {
  data: CurrencySummary[];
  baseCurrency?: string;
};

export function CurrencyExposureChart({ data, baseCurrency = 'CNY' }: Props) {
  const option = useMemo(
    () => buildCurrencyExposureChartOption(data, baseCurrency),
    [data, baseCurrency]
  );

  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: data.length > 1 ? data.length * 160 : undefined }}>
        <ECharts option={option} style={{ height: 360 }} />
      </div>
    </div>
  );
}
