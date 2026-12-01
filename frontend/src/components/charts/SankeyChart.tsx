import { useMemo } from 'react';
import * as echarts from 'echarts/core';
import { SankeyChart as EchartsSankeyChart } from 'echarts/charts';
import { TooltipComponent } from 'echarts/components';

import { ECharts } from './ECharts';
import { buildSankeyChartOption, getSankeyChartHeight } from './chartOptions';
import type { SankeyData } from '../../services/analytics';

echarts.use([EchartsSankeyChart, TooltipComponent]);

type Props = {
  data: SankeyData;
};

export function SankeyChart({ data }: Props) {
  const chartHeight = useMemo(() => getSankeyChartHeight(data), [data]);
  const option = useMemo(() => buildSankeyChartOption(data), [data]);

  return <div className="overflow-x-auto"><div className="min-w-[760px]"><ECharts option={option} style={{ height: chartHeight }} /></div></div>;
}
