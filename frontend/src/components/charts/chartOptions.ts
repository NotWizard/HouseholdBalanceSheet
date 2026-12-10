import { analysisCopy } from '../../content/analytics.ts';
import type {
  CorrelationData,
  CurrencyBreakdownItem,
  CurrencySummary,
  SankeyData,
  VolatilityItem,
} from '../../services/analytics';
import { escapeHtml } from '../../utils/escapeHtml';
import { formatCurrency, formatPercent } from '../../utils/format';
import { ASSET_COLORS, FINANCIAL_COLORS, LIABILITY_COLORS } from '../../lib/financialColors';
import {
  CORRELATION_HEATMAP_Y_AXIS_LABEL,
  CURRENCY_BREAKDOWN_LABEL,
  CURRENCY_BREAKDOWN_LABEL_LAYOUT,
  CURRENCY_BREAKDOWN_LABEL_LINE,
  CURRENCY_EXPOSURE_CHART_GRID,
  SANKEY_SERIES_FRAME,
  TREND_CHART_GRID,
  VOLATILITY_CHART_GRID,
} from './chartOptionLayout';

type TrendChartArgs = {
  dates: string[];
  totalAsset: number[];
  totalLiability: number[];
  netAsset: number[];
};

type SankeyNode = SankeyData['nodes'][number];

type LabelParams = {
  name?: string;
  data?: { id?: string };
};

type TooltipParams = {
  dataType?: 'node' | 'edge';
  name?: string;
  value?: number;
  data?: { id?: string; source?: string; target?: string; value?: number };
};

const MISSING_CORRELATION = 2;
const chartInk = 'hsl(var(--foreground))';
const chartMuted = 'hsl(var(--muted-foreground))';
const splitGrid = { lineStyle: { color: 'hsl(var(--chart-grid))', type: 'dashed' } };

function gradient(color: string, top: number, bottom: number) {
  const alpha = (amount: number) => color.replace(/\)$/, ` / ${amount})`);
  return { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
    colorStops: [{ offset: 0, color: alpha(top) }, { offset: 1, color: alpha(bottom) }] };
}

// Sankey label formatter 提到模块顶层，避免每个节点都创建一个新闭包 formatter
// （节点数百时这是 N 个 captured-this 函数 + 持有 node 引用，妨碍 GC）。
// 节点 map 时预计算 __label / __displayName 字符串，formatter 只从 params.data 读字段。
type SankeyLabelParamsWithCache = LabelParams & {
  data?: LabelParams['data'] & { __label?: string; __displayName?: string };
};
const sankeyLabelFormatter = (params: SankeyLabelParamsWithCache) =>
  params.data?.__label ?? '';
const sankeyEmphasisLabelFormatter = (params: SankeyLabelParamsWithCache) =>
  params.data?.__displayName ?? '';

function formatAxisValue(value: number): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) {
    return '0';
  }

  const abs = Math.abs(numeric);
  if (abs >= 100000000) {
    return analysisCopy.hundredMillion((numeric / 100000000).toFixed(abs >= 1000000000 ? 0 : 1));
  }
  if (abs >= 10000) {
    return analysisCopy.tenThousand((numeric / 10000).toFixed(abs >= 100000 ? 0 : 1));
  }

  return numeric.toLocaleString('zh-CN', { maximumFractionDigits: 0 });
}

function getNodeStage(node: SankeyNode): string {
  if (node.node_type === 'member') return 'member';
  if (node.node_type === 'category') return `${node.holding_type}:category`;
  if (node.node_type === 'holding') return `${node.holding_type}:holding`;
  return 'other';
}

function getNodeColor(node: SankeyNode): string {
  if (node.node_type === 'member') return 'hsl(var(--chart-neutral))';
  if (node.holding_type === 'liability') {
    return node.node_type === 'category' ? FINANCIAL_COLORS.liability : LIABILITY_COLORS[3];
  }
  return node.node_type === 'category' ? FINANCIAL_COLORS.asset : ASSET_COLORS[3];
}

function getNodeBorderColor(node: SankeyNode): string {
  if (node.node_type === 'member') return 'hsl(var(--border))';
  if (node.holding_type === 'liability') {
    return LIABILITY_COLORS[1];
  }
  return ASSET_COLORS[1];
}

function getLabelPosition(node: SankeyNode): 'left' | 'right' | 'inside' {
  if (node.node_type === 'member') return 'inside';
  if (node.holding_type === 'liability') return 'left';
  return 'right';
}

function getLabelAlign(node: SankeyNode): 'left' | 'right' | 'center' {
  if (node.node_type === 'member') return 'center';
  if (node.holding_type === 'liability') return 'right';
  return 'left';
}

function looksLikeInternalKey(node: SankeyNode, value: string): boolean {
  if (/^(member|asset|liability):/i.test(value)) {
    return true;
  }

  if (node.node_type === 'member') {
    return /^Member\s+\d+$/i.test(value);
  }

  return /^(Asset|Liability)\s+(tail|item|l\d)\b/i.test(value);
}

function getDisplayName(node?: SankeyNode): string {
  if (!node) {
    return analysisCopy.unnamed;
  }

  const rawName = String(node.name ?? '').trim();
  if (rawName && !looksLikeInternalKey(node, rawName)) {
    return rawName;
  }

  if (node.node_type === 'member') {
    const memberName = String(node.member_name ?? '').trim();
    if (memberName) {
      return memberName;
    }
    return node.member_id ? analysisCopy.memberNumber(node.member_id) : analysisCopy.unnamedMember;
  }

  const parts = String(node.category_path ?? '').split(' / ').filter(Boolean);
  const categoryName = parts.length > 0 ? parts[parts.length - 1]?.trim() : '';
  return categoryName || rawName || analysisCopy.unnamed;
}

function pickVisibleHoldingIds(nodes: SankeyNode[]): Set<string> {
  const visibleIds = new Set<string>();

  (['asset', 'liability'] as const).forEach((holdingType) => {
    const items = nodes
      .filter((node) => node.node_type === 'holding' && node.holding_type === holdingType)
      .sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));

    const total = items.reduce((sum, node) => sum + (node.amount ?? 0), 0);

    items.forEach((node, index) => {
      const share = total > 0 ? (node.amount ?? 0) / total : 0;
      if (index < 6 || share >= 0.12) {
        visibleIds.add(node.id);
      }
    });
  });

  return visibleIds;
}

function formatSankeyValue(value: unknown): string {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '0';
}

function formatSankeyPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return '0%';
  }
  const digits = value >= 10 ? 0 : 1;
  return `${value.toFixed(digits)}%`;
}

function getDefaultLabel(node: SankeyNode): string {
  const name = getDisplayName(node);
  if (node.node_type === 'category' && (node.share_pct ?? 0) >= 20) {
    return `${name}\n${formatSankeyPercent(node.share_pct)}`;
  }
  return name;
}

function getSankeyLayout(nodes: SankeyNode[]) {
  const stageCounts = new Map<string, number>();

  nodes.forEach((node) => {
    const stage = getNodeStage(node);
    stageCounts.set(stage, (stageCounts.get(stage) ?? 0) + 1);
  });

  const maxStageNodes = Math.max(0, ...Array.from(stageCounts.values()));

  return {
    chartHeight: Math.min(460, Math.max(400, 180 + maxStageNodes * 16)),
    nodeGap: maxStageNodes >= 24 ? 4 : maxStageNodes >= 16 ? 6 : 10,
    nodeWidth: maxStageNodes >= 24 ? 10 : maxStageNodes >= 16 ? 12 : 14,
  };
}

export function getSankeyChartHeight(data: SankeyData): number {
  return getSankeyLayout(data.nodes).chartHeight;
}

export function buildTrendChartOption({
  dates,
  totalAsset,
  totalLiability,
  netAsset,
}: TrendChartArgs) {
  const stacked = dates.length > 0 && netAsset.every(value => value >= 0);
  return {
    tooltip: {
      trigger: 'axis', order: 'seriesDesc',
      axisPointer: { type: 'line', lineStyle: { color: 'hsl(var(--primary) / .56)', type: 'dashed' } },
    },
    legend: {
      data: [analysisCopy.asset, analysisCopy.debt, analysisCopy.net],
      icon: 'roundRect', itemWidth: 14, itemHeight: 4, itemGap: 16,
      selectedMode: !stacked,
      top: 6,
      textStyle: { color: chartMuted },
    },
    grid: TREND_CHART_GRID,
    xAxis: {
      type: 'category',
      data: dates,
      boundaryGap: false,
      axisLine: { lineStyle: { color: 'hsl(var(--chart-grid))' } },
      axisTick: { show: false },
      axisLabel: { color: chartMuted, hideOverlap: true, margin: 12 },
    },
    yAxis: {
      type: 'value',
      splitLine: splitGrid,
      axisLabel: {
        color: chartMuted,
        formatter: (value: number) => formatAxisValue(value),
        margin: 12,
      },
    },
    series: [
      ...([
        { name: analysisCopy.net, data: netAsset, color: FINANCIAL_COLORS.netAsset, z: 3, area: .20 },
        { name: analysisCopy.debt, data: totalLiability, color: FINANCIAL_COLORS.liability, z: 2, area: .16 },
        { name: analysisCopy.asset, data: totalAsset, color: FINANCIAL_COLORS.asset, z: 4, area: 0 },
      ] as const).map(series => ({
        name: series.name, data: series.data, type: 'line', z: series.z,
        smooth: .32, smoothMonotone: 'x', symbol: 'circle', symbolSize: 7, showSymbol: dates.length === 1,
        stack: stacked && series.area ? 'balance-sheet' : undefined,
        itemStyle: { color: series.color, borderColor: 'hsl(var(--card))', borderWidth: 1.5 },
        lineStyle: { color: series.color, width: series.name === analysisCopy.debt ? stacked ? 0 : 1.8 : 2.5, type: series.name === analysisCopy.debt ? 'dashed' : 'solid' },
        areaStyle: stacked && series.area ? { color: gradient(series.color, series.area, .025), opacity: 1 } : undefined,
        emphasis: { itemStyle: { shadowColor: series.color, shadowBlur: 8 } },
      })),
      // When the balance composition is stacked, retain an exact debt baseline.
      ...(stacked && dates.length > 1 ? [{
        type: 'line', data: totalLiability, z: 3, smooth: .32, smoothMonotone: 'x',
        symbol: 'none', silent: true, tooltip: { show: false, trigger: 'none' },
        lineStyle: { color: FINANCIAL_COLORS.liability, width: 1.5, type: 'dashed' },
      }] : []),
    ],
  };
}

export {
  buildVolatilityValues,
  formatVolatilityTooltip,
} from './volatilityValues';
import {
  buildVolatilityValues,
  formatVolatilityTooltip,
} from './volatilityValues';

export function buildVolatilityChartOption(data: VolatilityItem[]) {
  const labels = data.map((item) => item.asset);
  const values = buildVolatilityValues(data);
  // Horizontal rows leave long holding names readable without rotating them.

  return {
    tooltip: {
      trigger: 'axis',
      confine: true,
      extraCssText: 'max-width:min(240px, calc(100vw - 96px));white-space:normal;overflow-wrap:anywhere;',
      formatter: (
        params: Array<{ axisValueLabel?: string; name?: string; value: number | null }>
      ) => {
        const head = params[0];
        if (!head) {
          return '';
        }
        // label 是资产名（用户输入），tooltip renderMode 为 html，必须转义
        const label = escapeHtml(head.axisValueLabel ?? head.name ?? '');
        return formatVolatilityTooltip(label, head.value);
      },
    },
    grid: VOLATILITY_CHART_GRID,
    xAxis: { type: 'value', axisLabel: { formatter: '{value}%', color: chartMuted },
      splitLine: splitGrid },
    yAxis: { type: 'category', inverse: true, data: labels,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { interval: 0, width: 96, overflow: 'truncate', color: 'hsl(var(--foreground))' } },
    series: [
      {
        type: 'bar',
        data: values, barMaxWidth: 14,
        label: { show: true, position: 'right', color: 'hsl(var(--foreground))', formatter: '{c}%' },
        itemStyle: {
          color: gradient(FINANCIAL_COLORS.asset, .88, .65),
          borderRadius: [0, 6, 6, 0],
        },
      },
    ],
  };
}

export function buildCorrelationHeatmapOption(data: CorrelationData) {
  const matrixData: Array<[number, number, number]> = [];

  data.matrix.forEach((row, rowIndex) => {
    row.forEach((value, colIndex) => {
      matrixData.push([colIndex, rowIndex, value ?? MISSING_CORRELATION]);
    });
  });

  const count = data.assets.length;
  // 资产数量较多时缩字号、加大旋转角度，并隐藏单元格内的数值标签——避免拥挤；
  // tooltip 仍保留精确数值，光标悬停可见。
  const axisFontSize = count >= 18 ? 9 : count >= 12 ? 10 : 11;
  const xRotate = count >= 18 ? 50 : count >= 12 ? 36 : 24;
  const showCellLabel = count <= 12;

  return {
    tooltip: {
      confine: true,
      extraCssText: 'max-width:min(240px, calc(100vw - 96px));white-space:normal;overflow-wrap:anywhere;',
      formatter: (params: { data: [number, number, number] }) => {
        const [x, y, v] = params.data;
        // 资产名是用户输入，tooltip renderMode 为 html，必须转义
        const yName = escapeHtml(data.assets[y]);
        const xName = escapeHtml(data.assets[x]);
        if (v === MISSING_CORRELATION) {
          return `${yName} vs ${xName}<br/>${analysisCopy.noSample}`;
        }
        return `${yName} vs ${xName}<br/>${v.toFixed(4)}`;
      },
    },
    grid: {
      left: 88,
      right: 16,
      top: 8,
      bottom: 92,
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: data.assets,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: chartMuted,
        interval: 0,
        rotate: xRotate,
        width: 104,
        overflow: 'truncate',
        hideOverlap: true,
        lineHeight: 13,
        fontSize: axisFontSize,
      },
    },
    yAxis: {
      type: 'category',
      data: data.assets,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { ...CORRELATION_HEATMAP_Y_AXIS_LABEL, fontSize: axisFontSize },
    },
    visualMap: {
      min: -1,
      max: 1,
      calculable: false,
      textStyle: { color: 'hsl(var(--foreground))' },
      orient: 'horizontal',
      left: 'center',
      bottom: 12,
      inRange: {
        color: ['hsl(var(--heatmap-inverse))', 'hsl(var(--heatmap-neutral))', 'hsl(var(--heatmap-aligned))'],
      },
      outOfRange: {
        color: ['hsl(var(--surface-strong))'],
      },
    },
    series: [
      {
        type: 'heatmap',
        data: matrixData,
        itemStyle: { borderRadius: 6, borderWidth: 2, borderColor: 'hsl(var(--card))' },
        label: {
          show: showCellLabel, color: chartInk,
          fontSize: 10,
          formatter: (params: { value: [number, number, number] }) =>
            params.value[2] === MISSING_CORRELATION ? 'N/A' : params.value[2].toFixed(2),
        },
      },
    ],
  };
}

export function getCorrelationHeatmapHeight(assetCount: number): number {
  // 单元格至少 22px，再加上 X 轴旋转标签所需的底部空间和上下间距。
  // 资产数较多时高度自适应增长，避免单元格被压成一条线、Y 轴标签互相遮挡。
  const cellSize = assetCount >= 18 ? 22 : assetCount >= 12 ? 26 : 32;
  const reserved = 200; // 顶部 + 底部 axis label + visualMap
  return Math.min(820, Math.max(420, assetCount * cellSize + reserved));
}

export function getVolatilityChartHeight(itemCount: number): number {
  return Math.max(220, itemCount * 32 + 48);
}

export function buildCurrencyExposureChartOption(data: CurrencySummary[], baseCurrency = 'CNY') {
  const labels = data.map((item) => item.currency);
  const compactAmount = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 2 });
  const valueLabel = {
    show: true,
    position: 'top',
    distance: 6,
    color: 'hsl(var(--foreground))',
    fontSize: 11,
    formatter: (params: { value: number }) => compactAmount.format(params.value),
  };

  return {
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'shadow' },
      formatter: (params: Array<{ seriesName: string; value: number; axisValue: string }>) => {
        if (!params.length) {
          return '';
        }
        // axisValue 是用户录入的币种代码，需转义；seriesName 为固定中文文案
        const lines = [escapeHtml(`${params[0].axisValue}`)];
        for (const item of params) {
          const color = item.seriesName === analysisCopy.assetType ? FINANCIAL_COLORS.asset
            : item.seriesName === analysisCopy.debtType ? FINANCIAL_COLORS.liability : FINANCIAL_COLORS.netAsset;
          lines.push(`<span style="display:inline-block;width:7px;height:7px;margin-right:6px;border-radius:50%;background:${color}"></span>${item.seriesName}：${formatCurrency(item.value, baseCurrency)}`);
        }
        return lines.join('<br/>');
      },
    },
    legend: { data: [analysisCopy.assetType, analysisCopy.debtType, analysisCopy.net], itemWidth: 12, itemHeight: 7, itemGap: 16, top: 6, left: 8, textStyle: { color: chartMuted } },
    grid: CURRENCY_EXPOSURE_CHART_GRID,
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { color: chartMuted, margin: 12 },
      axisLine: { lineStyle: { color: 'hsl(var(--chart-grid))' } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: chartMuted,
        formatter: (value: number) => formatAxisValue(value),
        margin: 12,
      },
      splitLine: splitGrid,
    },
    graphic: data.length
      ? undefined
      : {
          type: 'text',
          left: 'center',
          top: 'middle',
          style: { text: analysisCopy.emptyCurrencies, fill: 'hsl(var(--muted-foreground))', fontSize: 14 },
        },
    series: [
      {
        name: analysisCopy.assetType,
        type: 'bar', barMaxWidth: 28,
        label: valueLabel,
        data: data.map((item) => item.total_asset_base),
        itemStyle: { color: FINANCIAL_COLORS.asset, borderRadius: [6, 6, 0, 0] },
      },
      {
        name: analysisCopy.debtType,
        type: 'bar', barMaxWidth: 28,
        label: valueLabel,
        data: data.map((item) => item.total_liability_base),
        itemStyle: { color: FINANCIAL_COLORS.liability, borderRadius: [6, 6, 0, 0] },
      },
      {
        name: analysisCopy.net,
        type: 'bar', barMaxWidth: 28,
        label: valueLabel,
        data: data.map((item) => ({
          value: item.net_asset_base,
          label: { position: item.net_asset_base < 0 ? 'bottom' : 'top' },
          ...(item.net_asset_base < 0 ? { itemStyle: { borderRadius: [0, 0, 6, 6] } } : {}),
        })),
        itemStyle: { color: FINANCIAL_COLORS.netAsset, borderRadius: [6, 6, 0, 0] },
      },
    ],
  };
}

export function buildCurrencyBreakdownChartOption(
  currency: string,
  items: CurrencyBreakdownItem[],
  emptyText: string
) {
  return {
    media: [{
      query: { maxWidth: 420 },
      option: {
        series: [{
          radius: ['50%', '71%'],
          label: { width: 60, alignTo: 'edge', edgeDistance: 4 },
          labelLine: { length: 10, length2: 6 },
        }],
      },
    }],
    tooltip: {
      trigger: 'item',
      confine: true,
      extraCssText: 'max-width:min(240px, calc(100vw - 96px));white-space:normal;overflow-wrap:anywhere;',
      formatter: (params: { name: string; value: number; data: CurrencyBreakdownItem }) => {
        return [
          escapeHtml(params.name),
          `${analysisCopy.amount}：${formatCurrency(params.value, currency)}`,
          `${analysisCopy.share}：${formatPercent(params.data.share_pct)}`,
        ].join('<br/>');
      },
    },
    legend: {
      show: items.length > 1,
      pageTextStyle: { color: 'hsl(var(--foreground))' },
      bottom: 0,
      type: 'scroll',
      tooltip: {
        show: true,
        confine: true,
        extraCssText: 'max-width:min(240px, calc(100vw - 96px));white-space:normal;overflow-wrap:anywhere;',
        formatter: ({ name }: { name: string }) => escapeHtml(name),
      },
      textStyle: { color: chartMuted, width: 160, overflow: 'truncate' },
    },
    graphic: items.length
      ? { type: 'text', left: 'center', top: '37%', silent: true,
          style: { text: new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 }).format(items.reduce((sum, item) => sum + item.amount_original, 0)) + '\n' + currency, lineHeight: 16, textAlign: 'center', fill: 'hsl(var(--muted-foreground))', font: '600 13px system-ui' } }
      : {
          type: 'text',
          left: 'center',
          top: 'middle',
          style: { text: emptyText, fill: 'hsl(var(--muted-foreground))', fontSize: 14 },
        },
    series: [
      {
        type: 'pie',
        radius: ['58%', '78%'],
        padAngle: 2,
        center: ['50%', '40%'],
        itemStyle: { borderWidth: 2, borderColor: 'hsl(var(--card))', borderRadius: 6 },
        startAngle: items.length === 1 ? 180 : 90,
        avoidLabelOverlap: true,
        minShowLabelAngle: 2,
        label: {
          ...CURRENCY_BREAKDOWN_LABEL,
          formatter: ({ name, percent }: { name: string; percent: number }) => `${name}\n${percent.toFixed(1)}%`,
        },
        labelLayout: CURRENCY_BREAKDOWN_LABEL_LAYOUT,
        labelLine: CURRENCY_BREAKDOWN_LABEL_LINE,
        data: items.map((item, index) => {
          const palette = item.type === 'liability' ? LIABILITY_COLORS : ASSET_COLORS;
          return {
            ...item,
            value: item.amount_original,
            name: item.name,
            itemStyle: { color: palette[index % palette.length] },
          };
        }),
      },
    ],
  };
}

export function buildSankeyChartOption(data: SankeyData) {
  const layout = getSankeyLayout(data.nodes);
  const firstDepth = data.nodes.length ? Math.min(...data.nodes.map((node) => node.depth)) : 0;
  const nodeMap = new Map(data.nodes.map((node) => [node.id, node]));
  const memberNodeIds = new Set(data.nodes.filter((node) => node.node_type === 'member').map((node) => node.id));
  const visibleHoldingIds = pickVisibleHoldingIds(data.nodes);

  const getNodeByParams = (params: LabelParams | TooltipParams) => {
    const nodeId = params.data?.id ?? params.name ?? '';
    return nodeMap.get(nodeId);
  };

  const echartsNodes = data.nodes.map((node) => {
    const isMember = node.node_type === 'member';
    const isCategory = node.node_type === 'category';
    const isHolding = node.node_type === 'holding';
    const showLabel = isMember || isCategory || visibleHoldingIds.has(node.id);

    return {
      ...node,
      depth: node.depth - firstDepth,
      name: node.id,
      value: node.amount ?? 0,
      draggable: false,
      __label: getDefaultLabel(node),
      __displayName: getDisplayName(node),
      itemStyle: {
        color: getNodeColor(node),
        borderColor: getNodeBorderColor(node),
        borderWidth: isMember ? 1.2 : 1,
      },
      label: {
        show: showLabel,
        position: getLabelPosition(node),
        align: getLabelAlign(node),
        color: chartInk,
        backgroundColor: isMember ? 'hsl(var(--popover))' : 'transparent',
        borderColor: isMember ? 'hsl(var(--border))' : 'transparent',
        borderWidth: isMember ? 1 : 0,
        borderRadius: isMember ? 999 : 0,
        padding: isMember ? [4, 8] : 0,
        fontWeight: isMember ? 700 : isCategory ? 600 : 500,
        fontSize: isMember ? 12 : 10,
        lineHeight: isMember ? 16 : 14,
        distance: isMember ? 0 : 10,
        width: isMember ? 112 : isCategory ? 156 : 148,
        overflow: 'truncate',
        formatter: sankeyLabelFormatter,
      },
      emphasis: {
        label: {
          show: isHolding || isCategory || isMember,
          width: 168,
          overflow: 'truncate',
          formatter: sankeyEmphasisLabelFormatter,
        },
      },
    };
  });

  return {
    tooltip: {
      trigger: 'item',
      confine: true,
      extraCssText: 'max-width:min(240px, calc(100vw - 96px));white-space:normal;overflow-wrap:anywhere;',
      formatter: (params: TooltipParams) => {
        if (params.dataType === 'edge') {
          const sourceNode = nodeMap.get(params.data?.source ?? '');
          const targetNode = nodeMap.get(params.data?.target ?? '');
          const lines = [
            `${escapeHtml(getDisplayName(sourceNode))} → ${escapeHtml(getDisplayName(targetNode))}`,
            `${analysisCopy.amount}：${formatSankeyValue(params.data?.value)}`,
          ];
          if (targetNode?.holding_type && targetNode.share_pct != null) {
            lines.push(`${analysisCopy.share}：${formatSankeyPercent(targetNode.share_pct)}`);
          }
          return lines.join('<br/>');
        }

        const node = getNodeByParams(params);
        if (!node) {
          return `${escapeHtml(params.name ?? analysisCopy.unnamedNode)}<br/>${analysisCopy.amount}：${formatSankeyValue(params.value)}`;
        }

        const lines = [
          escapeHtml(getDisplayName(node)),
          `${analysisCopy.amount}：${formatSankeyValue(node.amount)}`,
        ];
        if (node.member_name && !memberNodeIds.has(node.id)) {
          lines.push(`${analysisCopy.member}：${escapeHtml(node.member_name)}`);
        }
        if (node.holding_type) {
          lines.push(`${analysisCopy.type}：${node.holding_type === 'asset' ? analysisCopy.assetType : analysisCopy.debtType}`);
        }
        if (node.category_path) {
          lines.push(`${analysisCopy.category}：${escapeHtml(node.category_path)}`);
        }
        if (node.holding_type && node.share_pct != null) {
          lines.push(`${analysisCopy.share}：${formatSankeyPercent(node.share_pct)}`);
        }
        return lines.join('<br/>');
      },
    },
    series: [
      {
        type: 'sankey',
        ...SANKEY_SERIES_FRAME,
        nodeAlign: 'justify',
        layoutIterations: 0,
        draggable: false,
        data: echartsNodes,
        links: data.links,
        emphasis: { focus: 'adjacency' },
        nodeGap: layout.nodeGap,
        nodeWidth: layout.nodeWidth,
        label: { show: false },
      },
    ],
  };
}
