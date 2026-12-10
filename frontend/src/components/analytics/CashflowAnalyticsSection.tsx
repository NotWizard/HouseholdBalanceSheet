import { UsersRound } from 'lucide-react';
import { analysisCopy } from '../../content/analytics.ts';
import { lazy, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChartFrame } from '../charts/ChartFrame';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import { CashflowSummary } from '../cashflow/CashflowSummary';
import { CashflowAllocation } from '../cashflow/CashflowAllocation';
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
import { memberColor } from '../../lib/memberColors';
import { FormattedAmount } from '../ui/FormattedAmount';
import { CASHFLOW_COLORS } from '../../lib/financialColors';

const CashflowSankey = lazy(() => import('../charts/CashflowSankey').then(m => ({ default: m.CashflowSankey })));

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
    queryFn: ({signal}) => fetchCashflowAnalytics(ids, grain, signal),
  });
  const refresh = useMutation({
    mutationFn: () => postJSON('/fx/refresh', {}, { timeoutMs: 65_000 }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['cashflow'] }),
  });
  const data = query.data,
    flow = data ? cashflowFlow(data) : null;
  return (
    <div className="min-w-0 space-y-5 break-words">
      <div className="ledger-well flex flex-wrap items-center justify-between gap-3 p-2.5">
        <div className="flex min-w-0 flex-wrap gap-1.5">
          <Button
            aria-pressed={selected === null}
            variant="ghost"
            className="ledger-member-chip rounded-full border border-border/70 bg-card"
            onClick={() => setSelected(null)}
          >
            <UsersRound aria-hidden="true" size={15} />{analysisCopy.allMembers}
          </Button>
          {members.data?.map((member) => (
            <Button
              key={member.id}
              className="ledger-member-chip h-auto min-h-10 max-w-full whitespace-normal text-left rounded-full border border-border/70 bg-card"
              aria-pressed={ids.includes(member.id)}
              variant="ghost"
              onClick={() => {
                if (ids.includes(member.id) && ids.length === 1) return;
                setSelected(
                  ids.includes(member.id)
                    ? ids.filter((id) => id !== member.id)
                    : [...ids, member.id],
                );
              }}
            >
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${memberColor(member.id).dot}`} />
              <span className="min-w-0 break-words">{member.name}</span>
            </Button>
          ))}
        </div>
        <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">{analysisCopy.grain}<Select
            value={grain}
            onChange={(event) => setGrain(event.target.value)}
            options={[
              { value: 'month', label: analysisCopy.monthly },
              { value: 'week', label: analysisCopy.weekly },
            ]}
          />
        </label>
      </div>
      {members.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">{analysisCopy.memberFailure}<Button variant="outline" size="sm" onClick={() => members.refetch()} disabled={members.isFetching}>{analysisCopy.settingsRetryMembers}</Button></div>}
      {query.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          {formatError(query.error)} <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => query.refetch()}>{analysisCopy.retryCashflow}</Button>
        </div>
      ) : null}
      {!data ? (
        query.isPending ? <p role="status" className="text-sm text-muted-foreground">{analysisCopy.pendingCashflow}</p> : null
      ) : (
        <>
          <CashflowSummary data={data} />
          <p className="text-xs text-muted-foreground">
            {analysisCopy.cashflowHint}{analysisCopy.valuationDay}{data.as_of}{analysisCopy.baseSuffix}{data.base_currency}。
          </p>
          {data.unconverted.length ? (
            <div className="rounded-xl bg-secondary p-4 text-sm">
              {data.unconverted.length}{analysisCopy.missingRates}<Button
                className="ml-3"
                variant="outline"
                disabled={refresh.isPending}
                onClick={() => refresh.mutate()}
              >{analysisCopy.refreshRates}</Button>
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
            <Card className="flex flex-col lg:col-span-2">
              <CardHeader>
                <CardTitle>{analysisCopy.cashflowAllocation}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-center">
                <CashflowAllocation data={data} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{analysisCopy.expenses}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.breakdown
                  .filter((row) => row.direction === 'expense')
                  .map((row) => (
                    <button
                      key={row.name}
                      className="block w-full rounded-md text-left"
                      onClick={() => setCategory(row.name)}
                    >
                      <div className="flex justify-between gap-3 text-sm">
                        <span>{row.name}</span>
                        <FormattedAmount value={formatCurrency(Number(row.amount), data.base_currency)} />
                      </div>
                      <div className="bg-hatch-subtle mt-2 h-2 rounded-full bg-surface-strong">
                        <div
                          className="h-2 rounded-full"
                          style={{
                            backgroundColor: CASHFLOW_COLORS.expense,
                            width: `${(Number(row.amount) / Math.max(1, Number(data.expense))) * 100}%`,
                          }}
                        />
                      </div>
                    </button>
                  ))}
                {!data.breakdown.some((row) => row.direction === 'expense') ? (
                  <p className="text-sm text-muted-foreground">
                    {analysisCopy.noExpenses}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{analysisCopy.cashflowFlow}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {analysisCopy.flowDescription}
              </p>
            </CardHeader>
            <CardContent>
              {flow?.links.length ? (
                <ChartFrame title={analysisCopy.cashflowFlow} height={flow.height} columns={[analysisCopy.source, analysisCopy.target, analysisCopy.amountColumn(analysisCopy.amount,data.base_currency)]} rows={() => {
                  const labels = new Map(flow.nodes.map(n => [n.name, n.labelText]));
                  return flow.links.map(link => [labels.get(link.source) ?? link.source, labels.get(link.target) ?? link.target, formatCurrency(link.value, data.base_currency)]);
                }}>
                  <CashflowSankey flow={flow} currency={data.base_currency} />
                </ChartFrame>
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  {analysisCopy.noFlow}
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{analysisCopy.members}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {data.members.map((row) => (
                  <div
                    key={row.member_id}
                    className="grid grid-cols-2 gap-3 rounded-lg px-3 py-3 text-sm even:bg-surface-subtle md:grid-cols-4"
                  >
                    <strong>{row.name}</strong>
                    <span>{analysisCopy.income}{' '}
                      {formatCurrency(Number(row.income), data.base_currency)}
                    </span>
                    <span>{analysisCopy.expense}{' '}
                      {formatCurrency(Number(row.expense), data.base_currency)}
                    </span>
                    <span>{analysisCopy.balance}{' '}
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
                <CardTitle>{analysisCopy.contribution}{category ? `· ${category}` : ''}
                </CardTitle>
                {category ? (
                  <Button variant="ghost" onClick={() => setCategory('')}>
                    {analysisCopy.clearCategory}
                  </Button>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-1">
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
                    className="grid grid-cols-1 gap-2 rounded-lg px-3 py-3 text-sm even:bg-surface-subtle sm:grid-cols-2 xl:grid-cols-4"
                  >
                    <span>
                      {row.name} · {row.member_name}
                    </span>
                    <span>
                      {row.category_name} /{' '}
                      {row.direction === 'income' ? analysisCopy.income : analysisCopy.expense}
                    </span>
                    <span>
                      {row.currency}{' '}
                      {Number(row.amount_original).toLocaleString()} /{' '}
                      {frequencyLabel(row.frequency_unit, row.interval)}
                    </span>
                    <span className="tabular-nums">{analysisCopy.converted}{' '}
                      {formatCurrency(
                        Number(row.normalized_amount),
                        data.base_currency,
                      )}{' '}
                      / {grain === 'month' ? analysisCopy.month : analysisCopy.week}
                    </span>
                  </div>
                ))}
            </CardContent>
          </Card>
          {data.one_off.length ? (
            <Card>
              <CardHeader>
                <CardTitle>{analysisCopy.singleItems}</CardTitle>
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
            <summary className="cursor-pointer">{analysisCopy.moreRates}</summary>
            <div className="mt-3 space-y-2">
              {Object.entries(data.rates).map(([currency, rate]) => (
                <p key={currency}>
                  {currency}: {rate.rate}{' '}
                  {rate.estimated ? analysisCopy.fallbackRate : analysisCopy.availableRate}{analysisCopy.rateDate}{rate.date ?? data.as_of}{analysisCopy.rateProvider}{' '}
                  {rate.provider ?? analysisCopy.unknown}{analysisCopy.conversionRule}</p>
              ))}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
