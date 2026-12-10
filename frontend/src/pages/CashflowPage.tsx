import { cashflowCopy } from '../content/cashflowCopy';
import { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, UsersRound } from 'lucide-react';
import { Button, buttonVariants } from '../components/ui/button';
import { formCopy } from '../content/forms';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { PageHeader } from '../components/layout/PageHeader';
import { CashflowSummary } from '../components/cashflow/CashflowSummary';
import { fetchMembers } from '../services/members';
import {
  cashflowPayload,
  endCashflow,
  fetchCashflowAnalytics,
  fetchCashflowCategories,
  fetchCashflows,
  frequencyLabel,
  saveCashflow,
  saveCashflowCategory,
  type CashflowCategory,
  type CashflowItem,
  type CashflowPayload,
} from '../services/cashflows';
import { formatCurrency } from '../utils/format';
import { formatError } from '../utils/formatError';
import { memberColor } from '../lib/memberColors';
import { queryKeys } from '../services/holdingRelatedQueries';

const blank: CashflowPayload = {
  member_id: 0,
  category_id: 0,
  direction: 'income',
  name: '',
  amount_original: '',
  currency: 'CNY',
  frequency_unit: 'month',
  interval: 1,
  effective_from: null,
  effective_to: null,
  one_off_date: null,
  status: 'active',
  note: '',
};
export function CashflowPage() {
  const client = useQueryClient();
  const pendingForm = useRef(false);
  const members = useQuery({
    queryKey: queryKeys.members.all(),
    queryFn: fetchMembers,
  });
  const categories = useQuery({
    queryKey: ['cashflow', 'categories'],
    queryFn: fetchCashflowCategories,
  });
  const items = useQuery({
    queryKey: ['cashflow', 'items'],
    queryFn: fetchCashflows,
  });
  const [selected, setSelected] = useState<number[] | null>(null),
    [grain, setGrain] = useState('month');
  const selectedIds = selected ?? (members.data ?? []).map((row) => row.id);
  const analytics = useQuery({
    queryKey: ['cashflow', 'analytics', selectedIds.join(','), grain],
    queryFn: ({signal}) => fetchCashflowAnalytics(selectedIds, grain, signal),
    enabled: !!members.data,
  });
  const [editing, setEditing] = useState<number | null | false>(false),
    [form, setForm] = useState<CashflowPayload>(blank);
  const [error, setError] = useState(''),
    [keyword, setKeyword] = useState(''),
    [direction, setDirection] = useState('all'),
    [page, setPage] = useState(0);
  const [categoryOpen, setCategoryOpen] = useState(false),
    [categoryEdit, setCategoryEdit] = useState<number | undefined>();
  const [categoryForm, setCategoryForm] = useState<
    Omit<CashflowCategory, 'id'>
  >({ name: '', direction: 'income', active: true });
  const close = useCallback(() => { if (!pendingForm.current) setEditing(false); }, []),
    closeCategory = useCallback(() => { if (!pendingForm.current) setCategoryOpen(false); }, []);
  const refresh = () => client.invalidateQueries({ queryKey: ['cashflow'] });
  const save = useMutation({
    mutationFn: () =>
      saveCashflow(
        {
          ...form,
          effective_from: form.effective_from || null,
          effective_to: form.effective_to || null,
          one_off_date:
            form.frequency_unit === 'once' ? form.one_off_date : null,
        },
        typeof editing === 'number' ? editing : undefined,
      ),
    onSuccess: async () => {
      setEditing(false);
      setError('');
      await refresh();
    },
    onError: (e) => setError(formatError(e)),
    onSettled: () => { pendingForm.current = false; },
  });
  const end = useMutation({
    mutationFn: endCashflow,
    onSuccess: refresh,
    onError: (e) => setError(formatError(e)),
  });
  const categorySave = useMutation({
    mutationFn: () => saveCashflowCategory(categoryForm, categoryEdit),
    onSuccess: async () => {
      setCategoryOpen(false);
      await refresh();
    },
    onError: (e) => setError(formatError(e)),
    onSettled: () => { pendingForm.current = false; },
  });
  const categoryToggle = useMutation({
    mutationFn: (row: CashflowCategory) =>
      saveCashflowCategory({ ...row, active: !row.active }, row.id),
    onSuccess: refresh,
    onError: (e) => setError(formatError(e)),
  });
  const change = <K extends keyof CashflowPayload>(
    key: K,
    value: CashflowPayload[K],
  ) => setForm((current) => ({ ...current, [key]: value }));
  const open = (item?: CashflowItem) => {
    setError('');
    setForm(
      item
        ? cashflowPayload(item)
        : {
            ...blank,
            member_id: members.data?.[0]?.id ?? 0,
            category_id:
              categories.data?.find(
                (row) => row.direction === 'income' && row.active,
              )?.id ?? 0,
          },
    );
    setEditing(item?.id ?? null);
  };
  const rows = (items.data ?? []).filter(
    (row) =>
      selectedIds.includes(row.member_id) &&
      (direction === 'all' || row.direction === direction) &&
      row.name.toLowerCase().includes(keyword.toLowerCase()),
  );
  const visible = rows.slice(page * 50, page * 50 + 50);
  const annual =
    (Number(form.amount_original) *
      { day: 365, week: 52, month: 12, year: 1, once: 0 }[
        form.frequency_unit
      ]) /
    Math.max(1, form.interval);
  return (
    <div className="space-y-6">
      <PageHeader
        title={cashflowCopy.title}
        description={cashflowCopy.description}
        actions={
          <>
            <Link className={buttonVariants({ variant: 'outline' })} to="/import?domain=cashflow&view=csv">{cashflowCopy.import}</Link>
            <Button
              variant="outline"
              onClick={() => {
                setError('');
                setCategoryEdit(undefined);
                setCategoryForm({
                  name: '',
                  direction: 'income',
                  active: true,
                });
                setCategoryOpen(true);
              }}
            >{cashflowCopy.manageCategories}</Button>
            <Button
              disabled={!members.data?.length || !categories.data?.length}
              onClick={() => open()}
            ><Plus size={16} aria-hidden="true" />{cashflowCopy.newItem}</Button>
          </>
        }
      />
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      {members.isError ||
      categories.isError ||
      items.isError ||
      analytics.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {formatError(
            members.error || categories.error || items.error || analytics.error,
          )}
        </p>
      ) : null}
      {members.isSuccess && !members.data.length ? (
        <Card>
          <CardContent className="p-6">{cashflowCopy.createMemberFirst}<Link className={buttonVariants({ variant: 'outline', className: 'ml-3' })} to="/members">{cashflowCopy.createMember}</Link>
          </CardContent>
        </Card>
      ) : null}
      <div className="ledger-well flex flex-wrap items-center justify-between gap-3 p-2.5">
        <div className="flex min-w-0 flex-wrap gap-1.5">
          <Button
            aria-pressed={selected === null}
            variant="ghost"
            className="ledger-member-chip rounded-full border border-border/70 bg-card"
            onClick={() => {
              setSelected(null);
              setPage(0);
            }}
          ><UsersRound aria-hidden="true" size={15} />{cashflowCopy.allMembers}</Button>
          {members.data?.map((member) => (
            <Button
              key={member.id}
              className="ledger-member-chip h-auto min-h-10 max-w-full whitespace-normal text-left rounded-full border border-border/70 bg-card"
              variant="ghost"
              aria-pressed={selectedIds.includes(member.id)}
              onClick={() => {
                if (selectedIds.includes(member.id) && selectedIds.length === 1)
                  return;
                setSelected(
                  selectedIds.includes(member.id)
                    ? selectedIds.filter((id) => id !== member.id)
                    : [...selectedIds, member.id],
                );
                setPage(0);
              }}
            >
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${memberColor(member.id).dot}`} />
              <span className="min-w-0 break-words">{member.name}</span>
            </Button>
          ))}
        </div>
        <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">{cashflowCopy.grain}<Select
            aria-label={cashflowCopy.grain}
            value={grain}
            onChange={(event) => setGrain(event.target.value)}
            options={[
              { value: 'month', label: cashflowCopy.monthly },
              { value: 'week', label: cashflowCopy.weekly },
            ]}
          />
        </label>
      </div>
      {analytics.data ? (
        <CashflowSummary data={analytics.data} />
      ) : analytics.isFetching ? (
        <p role="status" className="text-sm text-muted-foreground">{formCopy.loadingEstimate}</p>
      ) : null}
      <Card>
        <CardHeader className="pb-3"><CardTitle>{cashflowCopy.items}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="ledger-well flex flex-wrap gap-2.5 p-2.5">
            <Input
              aria-label={cashflowCopy.search}
              className="max-w-xs"
              placeholder={cashflowCopy.searchPlaceholder}
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(0);
              }}
            />
            <Select
              aria-label={cashflowCopy.filterDirection}
              wrapperClassName="w-32"
              value={direction}
              onChange={(event) => {
                setDirection(event.target.value);
                setPage(0);
              }}
              options={[
                { value: 'all', label: cashflowCopy.allDirections },
                { value: 'income', label: cashflowCopy.income },
                { value: 'expense', label: cashflowCopy.expense },
              ]}
            />
            <span className="self-center text-sm text-muted-foreground">
              {items.data && members.data ? cashflowCopy.filteredCount(rows.length) : ''}
            </span>
          </div>
          {!items.data || !members.data ? (
            items.isPending || members.isPending ? <p role="status">{formCopy.loadingCashflows}</p> : null
          ) : !rows.length ? (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">
              {items.data.length ? formCopy.noMatchingCashflows : cashflowCopy.empty}
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {visible.map((row) => (
                <div
                  key={row.id}
                  className="grid min-w-0 grid-cols-1 gap-3 break-words px-3 py-4 hover:bg-surface-subtle sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_auto] [&>div]:min-w-0"
                >
                  <div>
                    <div className="font-semibold">{row.name}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <Badge dot variant={row.direction === 'income' ? 'success' : 'danger'} className="px-2 py-0">
                        {row.direction === 'income' ? cashflowCopy.income : cashflowCopy.expense}
                      </Badge>
                      {
                        categories.data?.find(
                          (category) => category.id === row.category_id,
                        )?.name
                      }
                      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${memberColor(row.member_id).dot}`} />
                      {
                        members.data?.find(
                          (member) => member.id === row.member_id,
                        )?.name
                      }
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">{cashflowCopy.original}</div>
                    <div className="font-mono text-[13px] tabular-nums">
                      {row.currency}{' '}
                      {Number(row.amount_original).toLocaleString('zh-CN', {
                        maximumFractionDigits: 6,
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">{cashflowCopy.frequencyStatus}</div>
                    <div>
                      {frequencyLabel(row.frequency_unit, row.interval)} ·{' '}
                      {
                        { active: cashflowCopy.active, paused: cashflowCopy.paused, ended: cashflowCopy.ended }[
                          row.status
                        ]
                      }
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">{cashflowCopy.estimated}{grain === 'month' ? cashflowCopy.month : cashflowCopy.week}{cashflowCopy.average}</div>
                    <div className="tabular-nums">
                      {!analytics.data ? (analytics.isError ? formCopy.failedEstimate : formCopy.loadingEstimate) : analytics.data.items.find((item) => item.id === row.id)
                        ? formatCurrency(
                            Number(
                              analytics.data.items.find(
                                (item) => item.id === row.id,
                              )?.normalized_amount,
                            ),
                            analytics.data.base_currency,
                          )
                        : row.frequency_unit === 'once'
                          ? cashflowCopy.oneOff
                          : row.status !== 'active'
                            ? cashflowCopy.excluded
                            : analytics.data?.unconverted.some(
                                  (item) => item.id === row.id,
                                )
                              ? cashflowCopy.missingRate
                              : cashflowCopy.outsideRange}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => open(row)}
                    >{cashflowCopy.edit}</Button>
                    {row.status !== 'ended' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={end.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              cashflowCopy.confirmEnd,
                            )
                          )
                            end.mutate(row.id);
                        }}
                      >{cashflowCopy.ended}</Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center justify-end gap-3">
            <Button
              variant="outline"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >{cashflowCopy.previous}</Button>
            <span className="text-sm">
              {page + 1} / {Math.max(1, Math.ceil(rows.length / 50))}
            </span>
            <Button
              variant="outline"
              disabled={(page + 1) * 50 >= rows.length}
              onClick={() => setPage(page + 1)}
            >{cashflowCopy.next}</Button>
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">{cashflowCopy.estimateHelp}{analytics.data?.unconverted.length
          ? cashflowCopy.missingRates(analytics.data.unconverted.length)
          : ''}
      </p>
      <Dialog
        side="right"
        open={editing !== false}
        title={editing === null ? cashflowCopy.createTitle : cashflowCopy.editTitle}
        description={cashflowCopy.estimateDescription}
        onClose={close}
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={save.isPending}>{cashflowCopy.cancel}</Button>
            <Button
              form="cashflow-form"
              type="submit"
              disabled={save.isPending}
            >
              {save.isPending ? cashflowCopy.saving : cashflowCopy.save}
            </Button>
          </>
        }
      >
        <form
          id="cashflow-form"
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (pendingForm.current) return;
            pendingForm.current = true;
            save.mutate();
          }}
        >
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label>{cashflowCopy.direction}<Select
                value={form.direction}
                onChange={(event) => {
                  const value = event.target.value as 'income' | 'expense';
                  setForm((current) => ({
                    ...current,
                    direction: value,
                    category_id:
                      categories.data?.find(
                        (category) =>
                          category.direction === value && category.active,
                      )?.id ?? 0,
                  }));
                }}
                options={[
                  { value: 'income', label: cashflowCopy.income },
                  { value: 'expense', label: cashflowCopy.expense },
                ]}
              />
            </label>
            <label>{cashflowCopy.owner}<Select
                value={form.member_id}
                onChange={(event) =>
                  change('member_id', Number(event.target.value))
                }
                options={(members.data ?? []).map((row) => ({
                  value: row.id,
                  label: row.name,
                }))}
              />
            </label>
          </div>
          <label className="block">{cashflowCopy.itemName}<Input
              required
              maxLength={200}
              value={form.name}
              onChange={(event) => change('name', event.target.value)}
              placeholder={cashflowCopy.namePlaceholder}
            />
          </label>
          <label className="block">{cashflowCopy.category}<Select
              value={form.category_id}
              onChange={(event) =>
                change('category_id', Number(event.target.value))
              }
              options={(categories.data ?? [])
                .filter(
                  (row) =>
                    row.direction === form.direction &&
                    (row.active || row.id === form.category_id),
                )
                .map((row) => ({
                  value: row.id,
                  label: row.name + (row.active ? '' : cashflowCopy.inactive),
                }))}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>{cashflowCopy.originalAmount}<Input
                required
                type="number"
                min="0.000001"
                step="0.000001"
                value={form.amount_original}
                onChange={(event) =>
                  change('amount_original', event.target.value)
                }
              />
            </label>
            <label>{cashflowCopy.currency}<Input
                required
                minLength={3}
                maxLength={10}
                pattern="[A-Za-z]{3,10}"
                value={form.currency}
                onChange={(event) =>
                  change('currency', event.target.value.toUpperCase())
                }
                placeholder="CNY / USD / HKD"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>{cashflowCopy.frequency}<Select
                value={form.frequency_unit}
                onChange={(event) =>
                  change(
                    'frequency_unit',
                    event.target.value as CashflowPayload['frequency_unit'],
                  )
                }
                options={[
                  { value: 'month', label: cashflowCopy.month },
                  { value: 'week', label: cashflowCopy.week },
                  { value: 'year', label: cashflowCopy.year },
                  { value: 'day', label: cashflowCopy.day },
                  { value: 'once', label: cashflowCopy.once },
                ]}
              />
            </label>
            <label>{cashflowCopy.interval}<Input
                required
                type="number"
                min={1}
                max={10000}
                step={1}
                value={form.interval}
                onChange={(event) =>
                  change('interval', Number(event.target.value))
                }
              />
            </label>
          </div>
          {form.frequency_unit === 'once' ? (
            <label className="block">{cashflowCopy.onceDate}<Input
                required
                type="date"
                value={form.one_off_date ?? ''}
                onChange={(event) => change('one_off_date', event.target.value)}
              />
            </label>
          ) : (
            <p className="rounded-xl bg-secondary p-3 text-sm">
              {frequencyLabel(form.frequency_unit, form.interval)}{cashflowCopy.estimatedMonthly}{' '}
              {Number.isFinite(annual)
                ? `${form.currency} ${(annual / 12).toFixed(2)}`
                : '—'}{' '}{cashflowCopy.estimatedWeekly}{Number.isFinite(annual) ? (annual / 52).toFixed(2) : '—'}{cashflowCopy.estimateDisclaimer}</p>
          )}
          <label className="block">{cashflowCopy.status}<Select
              value={form.status}
              onChange={(event) =>
                change(
                  'status',
                  event.target.value as CashflowPayload['status'],
                )
              }
              options={[
                { value: 'active', label: cashflowCopy.activeStatus },
                { value: 'paused', label: cashflowCopy.paused },
                { value: 'ended', label: cashflowCopy.ended },
              ]}
            />
          </label>
          <label className="block">{cashflowCopy.note}<Textarea
              maxLength={2000}
              value={form.note}
              onChange={(event) => change('note', event.target.value)}
              placeholder={cashflowCopy.notePlaceholder}
            />
          </label>
          <details>
            <summary className="cursor-pointer text-sm">{cashflowCopy.moreDates}</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label>{cashflowCopy.starts}<Input
                  type="date"
                  value={form.effective_from ?? ''}
                  onChange={(event) =>
                    change('effective_from', event.target.value)
                  }
                />
              </label>
              <label>{cashflowCopy.ends}<Input
                  type="date"
                  min={form.effective_from ?? undefined}
                  value={form.effective_to ?? ''}
                  onChange={(event) =>
                    change('effective_to', event.target.value)
                  }
                />
              </label>
            </div>
          </details>
          </fieldset>
        </form>
      </Dialog>
      <Dialog
        open={categoryOpen}
        title={cashflowCopy.categoryTitle}
        onClose={closeCategory}
        footer={
          <Button variant="outline" onClick={closeCategory}>{cashflowCopy.close}</Button>
        }
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (pendingForm.current) return;
            pendingForm.current = true;
            categorySave.mutate();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label>{cashflowCopy.categoryDirection}<Select
                disabled={categoryEdit !== undefined || categorySave.isPending}
                value={categoryForm.direction}
                onChange={(event) =>
                  setCategoryForm((current) => ({
                    ...current,
                    direction: event.target.value as 'income' | 'expense',
                  }))
                }
                options={[
                  { value: 'income', label: cashflowCopy.income },
                  { value: 'expense', label: cashflowCopy.expense },
                ]}
              />
            </label>
            <label>{cashflowCopy.categoryName}<Input
                required
                maxLength={100}
                disabled={categorySave.isPending}
                value={categoryForm.name}
                onChange={(event) =>
                  setCategoryForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </label>
          </div>
          <Button type="submit" disabled={categorySave.isPending}>
            {categoryEdit ? cashflowCopy.saveCategory : cashflowCopy.addCategory}
          </Button>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </form>
        <div className="mt-5 space-y-1">
          {categories.data?.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-3 even:bg-surface-subtle"
            >
              <span>
                {row.direction === 'income' ? cashflowCopy.income : cashflowCopy.expense} / {row.name}{' '}
                {row.active ? '' : cashflowCopy.inactive}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setCategoryEdit(row.id);
                    setCategoryForm({
                      name: row.name,
                      direction: row.direction,
                      active: row.active,
                    });
                  }}
                >{cashflowCopy.rename}</Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={categoryToggle.isPending}
                  onClick={() => categoryToggle.mutate(row)}
                >
                  {row.active ? cashflowCopy.disable : cashflowCopy.enable}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
