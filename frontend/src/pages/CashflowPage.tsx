import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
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
  const client = useQueryClient(),
    navigate = useNavigate();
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
    queryFn: () => fetchCashflowAnalytics(selectedIds, grain),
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
  const close = useCallback(() => setEditing(false), []),
    closeCategory = useCallback(() => setCategoryOpen(false), []);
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
      close();
      setError('');
      await refresh();
    },
    onError: (e) => setError(formatError(e)),
  });
  const end = useMutation({
    mutationFn: endCashflow,
    onSuccess: refresh,
    onError: (e) => setError(formatError(e)),
  });
  const categorySave = useMutation({
    mutationFn: () => saveCashflowCategory(categoryForm, categoryEdit),
    onSuccess: async () => {
      closeCategory();
      await refresh();
    },
    onError: (e) => setError(formatError(e)),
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
        title="现金流"
        description="记录工资、房租、保险等大项估算。不需要逐笔记账，不自动改动资产余额。"
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => navigate('/import?domain=cashflow')}
            >
              导入收支
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setCategoryEdit(undefined);
                setCategoryForm({
                  name: '',
                  direction: 'income',
                  active: true,
                });
                setCategoryOpen(true);
              }}
            >
              管理分类
            </Button>
            <Button
              disabled={!members.data?.length || !categories.data?.length}
              onClick={() => open()}
            >
              新增项目
            </Button>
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
      {!members.isLoading && !members.data?.length ? (
        <Card>
          <CardContent className="p-6">
            请先创建归属成员，再添加收支估算。
            <Button
              variant="outline"
              className="ml-3"
              onClick={() => navigate('/members')}
            >
              创建成员
            </Button>
          </CardContent>
        </Card>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={selected === null ? 'default' : 'outline'}
          onClick={() => {
            setSelected(null);
            setPage(0);
          }}
        >
          全部成员
        </Button>
        {members.data?.map((member) => (
          <Button
            key={member.id}
            className="h-auto min-h-10 max-w-full whitespace-normal text-left"
            variant={selectedIds.includes(member.id) ? 'default' : 'outline'}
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
            <span className="min-w-0 break-words">{member.name}</span>
          </Button>
        ))}
        <label className="flex items-center gap-2 text-sm">
          均摊维度
          <Select
            aria-label="均摊维度"
            value={grain}
            onChange={(event) => setGrain(event.target.value)}
            options={[
              { value: 'month', label: '预计月均' },
              { value: 'week', label: '预计周均' },
            ]}
          />
        </label>
      </div>
      {analytics.data ? (
        <CashflowSummary data={analytics.data} />
      ) : (
        <p className="text-sm text-muted-foreground">加载收支估算…</p>
      )}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap gap-3">
            <Input
              aria-label="搜索收支项目"
              className="max-w-xs"
              placeholder="搜索项目名称"
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(0);
              }}
            />
            <Select
              aria-label="收支方向筛选"
              wrapperClassName="w-32"
              value={direction}
              onChange={(event) => {
                setDirection(event.target.value);
                setPage(0);
              }}
              options={[
                { value: 'all', label: '全部方向' },
                { value: 'income', label: '收入' },
                { value: 'expense', label: '支出' },
              ]}
            />
            <span className="self-center text-sm text-muted-foreground">
              {rows.length} 项 · 筛选只影响项目明细
            </span>
          </div>
          {!rows.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              暂无项目，点击“新增项目”填写金额与频率即可。
            </p>
          ) : (
            <div className="divide-y">
              {visible.map((row) => (
                <div
                  key={row.id}
                  className="grid min-w-0 grid-cols-1 gap-3 break-words py-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_auto] [&>div]:min-w-0"
                >
                  <div>
                    <div className="font-medium">{row.name}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {row.direction === 'income' ? '收入' : '支出'} ·{' '}
                      {
                        categories.data?.find(
                          (category) => category.id === row.category_id,
                        )?.name
                      }{' '}
                      ·{' '}
                      {
                        members.data?.find(
                          (member) => member.id === row.member_id,
                        )?.name
                      }
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">
                      每周期原币金额
                    </div>
                    <div className="tabular-nums">
                      {row.currency}{' '}
                      {Number(row.amount_original).toLocaleString('zh-CN', {
                        maximumFractionDigits: 6,
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">
                      频率 / 状态
                    </div>
                    <div>
                      {frequencyLabel(row.frequency_unit, row.interval)} ·{' '}
                      {
                        { active: '生效', paused: '暂停', ended: '结束' }[
                          row.status
                        ]
                      }
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">
                      预计{grain === 'month' ? '月' : '周'}均
                    </div>
                    <div className="tabular-nums">
                      {analytics.data?.items.find((item) => item.id === row.id)
                        ? formatCurrency(
                            Number(
                              analytics.data.items.find(
                                (item) => item.id === row.id,
                              )?.normalized_amount,
                            ),
                            analytics.data.base_currency,
                          )
                        : row.frequency_unit === 'once'
                          ? '单次，不均摊'
                          : row.status !== 'active'
                            ? '不参与'
                            : analytics.data?.unconverted.some(
                                  (item) => item.id === row.id,
                                )
                              ? '缺少汇率'
                              : '不在生效区间'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => open(row)}
                    >
                      编辑
                    </Button>
                    {row.status !== 'ended' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={end.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              '结束此估算项目？不会删除历史导入审计。',
                            )
                          )
                            end.mutate(row.id);
                        }}
                      >
                        结束
                      </Button>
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
            >
              上一页
            </Button>
            <span className="text-sm">
              {page + 1} / {Math.max(1, Math.ceil(rows.length / 50))}
            </span>
            <Button
              variant="outline"
              disabled={(page + 1) * 50 >= rows.length}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </Button>
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        年化估算 ÷12 为月均，÷52
        为周均；日频按365期。单次与未折算项目不计入上述汇总。
        {analytics.data?.unconverted.length
          ? ` ${analytics.data.unconverted.length}项缺少汇率，请在分析页刷新汇率。`
          : ''}
      </p>
      <Dialog
        side="right"
        open={editing !== false}
        title={editing === null ? '新增收支估算' : '编辑收支估算'}
        description="只维护大项，不要求实际到账日或每笔消费。"
        onClose={close}
        footer={
          <>
            <Button variant="outline" onClick={close}>
              取消
            </Button>
            <Button
              form="cashflow-form"
              type="submit"
              disabled={save.isPending}
            >
              {save.isPending ? '保存中…' : '保存项目'}
            </Button>
          </>
        }
      >
        <form
          id="cashflow-form"
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              收支方向
              <Select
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
                  { value: 'income', label: '收入' },
                  { value: 'expense', label: '支出' },
                ]}
              />
            </label>
            <label>
              归属成员
              <Select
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
          <label className="block">
            项目名称
            <Input
              required
              maxLength={200}
              value={form.name}
              onChange={(event) => change('name', event.target.value)}
              placeholder="例如工资、年度保险、旅游预算"
            />
          </label>
          <label className="block">
            收支分类
            <Select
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
                  label: row.name + (row.active ? '' : '（已停用）'),
                }))}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              每周期估算金额
              <Input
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
            <label>
              币种代码
              <Input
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
            <label>
              频率
              <Select
                value={form.frequency_unit}
                onChange={(event) =>
                  change(
                    'frequency_unit',
                    event.target.value as CashflowPayload['frequency_unit'],
                  )
                }
                options={[
                  { value: 'month', label: '月' },
                  { value: 'week', label: '周' },
                  { value: 'year', label: '年' },
                  { value: 'day', label: '天' },
                  { value: 'once', label: '单次（不均摊）' },
                ]}
              />
            </label>
            <label>
              每隔几期
              <Input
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
            <label className="block">
              单次项目预计日期
              <Input
                required
                type="date"
                value={form.one_off_date ?? ''}
                onChange={(event) => change('one_off_date', event.target.value)}
              />
            </label>
          ) : (
            <p className="rounded-xl bg-secondary p-3 text-sm">
              {frequencyLabel(form.frequency_unit, form.interval)}：预计月均{' '}
              {Number.isFinite(annual)
                ? `${form.currency} ${(annual / 12).toFixed(2)}`
                : '—'}{' '}
              / 周均 {Number.isFinite(annual) ? (annual / 52).toFixed(2) : '—'}
              ，以保存后的服务端计算为准。
            </p>
          )}
          <label className="block">
            状态
            <Select
              value={form.status}
              onChange={(event) =>
                change(
                  'status',
                  event.target.value as CashflowPayload['status'],
                )
              }
              options={[
                { value: 'active', label: '生效中' },
                { value: 'paused', label: '暂停' },
                { value: 'ended', label: '结束' },
              ]}
            />
          </label>
          <label className="block">
            估算依据 / 备注
            <Textarea
              maxLength={2000}
              value={form.note}
              onChange={(event) => change('note', event.target.value)}
              placeholder="例如按去年奖金估算、生活费为大致预算"
            />
          </label>
          <details>
            <summary className="cursor-pointer text-sm">
              更多设置：可选生效区间
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label>
                开始日期
                <Input
                  type="date"
                  value={form.effective_from ?? ''}
                  onChange={(event) =>
                    change('effective_from', event.target.value)
                  }
                />
              </label>
              <label>
                结束日期
                <Input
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
        </form>
      </Dialog>
      <Dialog
        open={categoryOpen}
        title="管理收支分类"
        onClose={closeCategory}
        footer={
          <Button variant="outline" onClick={closeCategory}>
            关闭
          </Button>
        }
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            categorySave.mutate();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label>
              方向
              <Select
                disabled={categoryEdit !== undefined}
                value={categoryForm.direction}
                onChange={(event) =>
                  setCategoryForm((current) => ({
                    ...current,
                    direction: event.target.value as 'income' | 'expense',
                  }))
                }
                options={[
                  { value: 'income', label: '收入' },
                  { value: 'expense', label: '支出' },
                ]}
              />
            </label>
            <label>
              名称
              <Input
                required
                maxLength={100}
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
          <Button disabled={categorySave.isPending}>
            {categoryEdit ? '保存分类名称' : '新增分类'}
          </Button>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </form>
        <div className="mt-5 divide-y">
          {categories.data?.map((row) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <span>
                {row.direction === 'income' ? '收入' : '支出'} / {row.name}{' '}
                {row.active ? '' : '（已停用）'}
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
                >
                  改名
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={categoryToggle.isPending}
                  onClick={() => categoryToggle.mutate(row)}
                >
                  {row.active ? '停用' : '启用'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
