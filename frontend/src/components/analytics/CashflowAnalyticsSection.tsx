import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import ReactECharts from 'echarts-for-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import { CashflowSummary } from '../cashflow/CashflowSummary';
import { cashflowFlow } from '../cashflow/cashflowChartOptions';
import {
  fetchCashflowAnalytics,
  frequencyLabel,
} from '../../services/cashflows';
import { fetchMembers } from '../../services/members';
import { postJSON } from '../../services/apiClient';
import { queryKeys } from '../../services/holdingRelatedQueries';
import { formatCurrency } from '../../utils/format';
import { formatError } from '../../utils/formatError';

export function CashflowAnalyticsSection() {
  const client = useQueryClient();
  const members = useQuery({
    queryKey: queryKeys.members.all(),
    queryFn: fetchMembers,
  });
  const [selected, setSelected] = useState<number[] | null>(null),
    [grain, setGrain] = useState('month'),
    [category, setCategory] = useState('');
  const ids = selected ?? members.data?.map((row) => row.id) ?? [];
  const query = useQuery({
    queryKey: ['cashflow', 'analytics', ids.join(','), grain],
    queryFn: () => fetchCashflowAnalytics(ids, grain),
  });
  const refresh = useMutation({
    mutationFn: () => postJSON('/fx/refresh', {}, { timeoutMs: 65_000 }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['cashflow'] }),
  });
  const data = query.data,
    flow = data ? cashflowFlow(data) : null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={selected === null ? 'default' : 'outline'}
          onClick={() => setSelected(null)}
        >
          全部成员
        </Button>
        {members.data?.map((member) => (
          <Button
            key={member.id}
            aria-pressed={ids.includes(member.id)}
            variant={ids.includes(member.id) ? 'default' : 'outline'}
            onClick={() => {
              if (ids.includes(member.id) && ids.length === 1) return;
              setSelected(
                ids.includes(member.id)
                  ? ids.filter((id) => id !== member.id)
                  : [...ids, member.id],
              );
            }}
          >
            {member.name}
          </Button>
        ))}
        <label className="flex items-center gap-2 text-sm">
          均摊维度
          <Select
            value={grain}
            onChange={(event) => setGrain(event.target.value)}
            options={[
              { value: 'month', label: '预计月均' },
              { value: 'week', label: '预计周均' },
            ]}
          />
        </label>
      </div>
      {query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {formatError(query.error)}
        </p>
      ) : null}
      {!data ? (
        <p className="text-sm text-muted-foreground">加载收支估算…</p>
      ) : (
        <>
          <CashflowSummary data={data} />
          <p className="text-xs text-muted-foreground">
            当前大项估算，不是已发生流水；不包含单次项目。估值日 {data.as_of}
            ，基准币 {data.base_currency}。
          </p>
          {data.unconverted.length ? (
            <div className="rounded-xl bg-secondary p-4 text-sm">
              {data.unconverted.length} 项缺少汇率，暂未计入汇总，不按零处理。
              <Button
                className="ml-3"
                variant="outline"
                disabled={refresh.isPending}
                onClick={() => refresh.mutate()}
              >
                刷新汇率
              </Button>
              {refresh.isError ? (
                <p role="alert">{formatError(refresh.error)}</p>
              ) : null}
              <p className="mt-2 text-xs">
                {data.unconverted
                  .map((row) => `${row.name} (${row.currency})`)
                  .join('、')}
              </p>
            </div>
          ) : null}
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>预计收支对比</CardTitle>
              </CardHeader>
              <CardContent>
                <ReactECharts
                  style={{ height: 270 }}
                  option={{
                    tooltip: { renderMode: 'richText' },
                    grid: { left: 55, right: 20, bottom: 35, top: 20 },
                    xAxis: { type: 'category', data: ['收入', '支出', '结余'] },
                    yAxis: { type: 'value' },
                    series: [
                      {
                        type: 'bar',
                        barMaxWidth: 54,
                        data: [
                          {
                            value: Number(data.income),
                            itemStyle: { color: '#3567ed' },
                          },
                          {
                            value: Number(data.expense),
                            itemStyle: { color: '#8293b4' },
                          },
                          {
                            value: Number(data.balance),
                            itemStyle: {
                              color:
                                Number(data.balance) < 0
                                  ? '#b52b49'
                                  : '#087a59',
                            },
                          },
                        ],
                      },
                    ],
                  }}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>支出分类贡献</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.breakdown
                  .filter((row) => row.direction === 'expense')
                  .map((row) => (
                    <button
                      key={row.name}
                      className="block w-full text-left"
                      onClick={() => setCategory(row.name)}
                    >
                      <div className="flex justify-between gap-3 text-sm">
                        <span>{row.name}</span>
                        <span className="tabular-nums">
                          {formatCurrency(
                            Number(row.amount),
                            data.base_currency,
                          )}
                        </span>
                      </div>
                      <div className="mt-2 h-2 rounded bg-secondary">
                        <div
                          className="h-2 rounded bg-primary"
                          style={{
                            width: `${(Number(row.amount) / Math.max(1, Number(data.expense))) * 100}%`,
                          }}
                        />
                      </div>
                    </button>
                  ))}
                {!data.breakdown.some((row) => row.direction === 'expense') ? (
                  <p className="text-sm text-muted-foreground">
                    暂无支出大项。
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>现金流结构</CardTitle>
              <p className="text-sm text-muted-foreground">
                收入来源 → 所选成员汇总 →
                支出与结余。仅展示估算结构，不推断实际转账。小屏可左右滑动查看完整流向。
              </p>
            </CardHeader>
            <CardContent>
              {flow?.links.length ? (
                <div className="overflow-x-auto">
                  <div className="min-w-[680px]">
                    <ReactECharts
                      style={{ height: flow.height }}
                      option={{
                        tooltip: {
                          renderMode: 'richText',
                          formatter: (params: {
                            data?: { labelText?: string };
                            value?: number;
                          }) =>
                            `${params.data?.labelText ?? '预计流量'}\n${formatCurrency(Number(params.value ?? 0), data.base_currency)}`,
                        },
                        series: [
                          {
                            type: 'sankey',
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
                              color: '#283249',
                              fontSize: 12,
                              width: 175,
                              overflow: 'truncate',
                            },
                          },
                        ],
                      }}
                    />
                  </div>
                </div>
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  暂无可均摊项目，请先在现金流页面添加大项。
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>成员对比</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-y">
                {data.members.map((row) => (
                  <div
                    key={row.member_id}
                    className="grid grid-cols-2 gap-3 py-3 text-sm md:grid-cols-4"
                  >
                    <strong>{row.name}</strong>
                    <span>
                      收入{' '}
                      {formatCurrency(Number(row.income), data.base_currency)}
                    </span>
                    <span>
                      支出{' '}
                      {formatCurrency(Number(row.expense), data.base_currency)}
                    </span>
                    <span>
                      结余{' '}
                      {formatCurrency(Number(row.balance), data.base_currency)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle>
                  项目贡献 {category ? `· ${category}` : ''}
                </CardTitle>
                {category ? (
                  <Button variant="ghost" onClick={() => setCategory('')}>
                    清除分类筛选
                  </Button>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="divide-y">
              {data.items
                .filter(
                  (row) =>
                    !category ||
                    (row.direction === 'expense' &&
                      row.category_name === category),
                )
                .map((row) => (
                  <div
                    key={row.id}
                    className="grid gap-2 py-3 text-sm sm:grid-cols-2 xl:grid-cols-4"
                  >
                    <span>
                      {row.name} · {row.member_name}
                    </span>
                    <span>
                      {row.category_name} /{' '}
                      {row.direction === 'income' ? '收入' : '支出'}
                    </span>
                    <span>
                      {row.currency}{' '}
                      {Number(row.amount_original).toLocaleString()} /{' '}
                      {frequencyLabel(row.frequency_unit, row.interval)}
                    </span>
                    <span className="tabular-nums">
                      折算后{' '}
                      {formatCurrency(
                        Number(row.normalized_amount),
                        data.base_currency,
                      )}{' '}
                      / {grain === 'month' ? '月' : '周'}
                    </span>
                  </div>
                ))}
            </CardContent>
          </Card>
          {data.one_off.length ? (
            <Card>
              <CardHeader>
                <CardTitle>单次大项（不纳入常态均摊）</CardTitle>
              </CardHeader>
              <CardContent>
                {data.one_off.map((row) => (
                  <p key={row.id} className="py-2 text-sm">
                    {row.name} · {row.one_off_date} · {row.currency}{' '}
                    {row.amount_original}
                  </p>
                ))}
              </CardContent>
            </Card>
          ) : null}
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">查看本次折算依据</summary>
            <div className="mt-3 space-y-2">
              {Object.entries(data.rates).map(([currency, rate]) => (
                <p key={currency}>
                  {currency}: {rate.rate}{' '}
                  {rate.estimated ? '（历史回退估算）' : '（可用汇率）'}
                  ；日期 {rate.date ?? data.as_of}，来源{' '}
                  {rate.provider ?? '未知'}；原币金额 ÷ 汇率 = 基准币金额。
                </p>
              ))}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
