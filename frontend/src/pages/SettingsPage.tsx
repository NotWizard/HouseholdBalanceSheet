import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Download, Save, Upload } from 'lucide-react';

import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { PageHeader } from '../components/layout/PageHeader';
import { DesktopUpdateSettingsCard } from '../components/settings/DesktopUpdateSettingsCard';
import { AIProviderSettings } from '../components/settings/AIProviderSettings';
import {
  invalidateLightSettingsQueries,
  invalidateMemberQueries,
  invalidateSettingsQueries,
  queryKeys,
} from '../services/holdingRelatedQueries';
import { exportMigrationPackage, importMigrationPackage } from '../services/migration';
import { fetchSettings, updateSettings } from '../services/settings';
import type { MigrationImportResult, SettingsUpdatePayload } from '../types';
import { COMMON_CURRENCIES, CURRENCY_LABELS, formatCurrencyLabel } from '../utils/currency';
import { formatError } from '../utils/formatError';

// 币种清单统一来自 utils/currency，新增币种只改一处
const COMMON_CURRENCY_OPTIONS = COMMON_CURRENCIES.map((currency) => ({
  value: currency,
  label: CURRENCY_LABELS[currency],
}));

export function SettingsPage() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({ queryKey: queryKeys.settings.all(), queryFn: fetchSettings });
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const settingsUnavailable = settingsQuery.isError && !settingsQuery.data;
  const settingsErrorMessage = settingsQuery.isError ? formatError(settingsQuery.error) : null;
  const timezoneDisplay = settingsQuery.data?.timezone ?? `${browserTimezone}（本机默认，未从服务端读取到）`;
  const fxProviderDisplay = settingsQuery.data?.fx_provider ?? 'frankfurter';

  const [form, setForm] = useState<SettingsUpdatePayload>({
    base_currency: 'CNY',
    rebalance_threshold_pct: 5,
  });
  const [error, setError] = useState<string | null>(null);
  const [migrationFile, setMigrationFile] = useState<File | null>(null);
  const [migrationInputKey, setMigrationInputKey] = useState(0);
  const [migrationError, setMigrationError] = useState<string | null>(null);
  const [migrationMessage, setMigrationMessage] = useState<string | null>(null);
  const [includeAISettings, setIncludeAISettings] = useState(false);

  const baseCurrencyOptions = useMemo(() => {
    const current = form.base_currency.toUpperCase();
    if (COMMON_CURRENCY_OPTIONS.some((option) => option.value === current)) {
      return COMMON_CURRENCY_OPTIONS;
    }
    return [{ value: current, label: formatCurrencyLabel(current) }, ...COMMON_CURRENCY_OPTIONS];
  }, [form.base_currency]);

  useEffect(() => {
    if (settingsQuery.data) {
      setForm({
        base_currency: settingsQuery.data.base_currency,
        rebalance_threshold_pct: settingsQuery.data.rebalance_threshold_pct,
      });
    }
  }, [settingsQuery.data]);

  const mutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: async (_data, variables) => {
      setError(null);
      // base_currency 改变会触发后端 holding 重估值 → 必须刷新所有分析端点；
      // 否则只是阈值类调整 → 用 light invalidation 避免雪崩重计算 trend / correlation 等重端点。
      const baseCurrencyChanged =
        settingsQuery.data?.base_currency !== variables.base_currency;
      if (baseCurrencyChanged) {
        await invalidateSettingsQueries(queryClient);
      } else {
        await invalidateLightSettingsQueries(queryClient);
      }
    },
    onError: (e) => setError(formatError(e)),
  });

  const exportMutation = useMutation({
    mutationFn: () => exportMigrationPackage(includeAISettings),
    onSuccess: (filename) => {
      setMigrationError(null);
      setMigrationMessage(`迁移包已开始下载：${filename}`);
    },
    onError: (e) => {
      setMigrationMessage(null);
      setMigrationError(formatError(e));
    },
  });

  const importMutation = useMutation({
    mutationFn: importMigrationPackage,
    onSuccess: async (result: MigrationImportResult) => {
      setMigrationError(null);
      setMigrationFile(null);
      setMigrationMessage(
        `导入完成：已恢复 ${result.members_count} 位成员、${result.holdings_count} 条资产负债、${result.cashflow_items_count ?? 0} 条收支估算、${result.daily_snapshots_count} 条日快照。`
      );
      setMigrationInputKey((prev) => prev + 1);
      await invalidateSettingsQueries(queryClient);
      await invalidateMemberQueries(queryClient);
    },
    onError: (e) => {
      setMigrationMessage(null);
      setMigrationError(formatError(e));
    },
  });

  const submit = () => {
    if (!settingsQuery.data) {
      setError(settingsQuery.isError ? '设置加载失败，暂时无法保存，请刷新后重试' : '设置尚未加载完成，暂时无法保存');
      return;
    }
    if (!form.base_currency.trim()) {
      setError('基准币种不能为空');
      return;
    }
    if (form.rebalance_threshold_pct <= 0 || form.rebalance_threshold_pct >= 100) {
      setError('再平衡阈值应在 0 到 100 之间');
      return;
    }
    mutation.mutate(form);
  };

  const handleImport = () => {
    if (!migrationFile) {
      setMigrationError('请先选择迁移包 zip 文件');
      return;
    }
    const confirmed = window.confirm(
      '导入迁移包将清空当前环境的设置、成员、资产负债、收支估算、导入草稿及审计，并恢复迁移包内容。密钥不在包内；旧v1包的现金流为空。是否继续？'
    );
    if (!confirmed) return;
    importMutation.mutate(migrationFile);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SETTINGS"
        title="系统设置"
        description="配置基准币种、业务时区、再平衡阈值、汇率提供方与迁移备份能力。"
      />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">全局设置</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {settingsQuery.isError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-700">
              <p className="font-medium">{settingsUnavailable ? '设置加载失败' : '设置刷新失败'}</p>
              <p className="mt-1 text-xs text-rose-700/90">
                {settingsUnavailable
                  ? settingsErrorMessage
                  : `当前展示最近一次成功结果：${settingsErrorMessage}`}
              </p>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="基准币种">
              {settingsQuery.data ? (
                <Select
                  value={form.base_currency}
                  onChange={(event) => setForm((prev) => ({ ...prev, base_currency: event.target.value.toUpperCase() }))}
                  options={baseCurrencyOptions}
                />
              ) : (
                <Input value={settingsQuery.isError ? '设置加载失败' : '读取中...'} disabled readOnly />
              )}
            </Field>
            <Field label="服务端业务时区（只读）">
              <Input value={timezoneDisplay} disabled readOnly />
              <p className="text-xs text-muted-foreground">优先显示服务端业务时区；未读取到时回退为本机时区，用于快照与调度时间语义，不支持手动修改</p>
            </Field>
            <Field label="再平衡阈值(%)">
              {settingsQuery.data ? (
                <Input
                  type="number"
                  min="0.01"
                  max="99.99"
                  step="0.1"
                  value={form.rebalance_threshold_pct}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      rebalance_threshold_pct: Number(event.target.value || 0),
                    }))
                  }
                />
              ) : (
                <Input value={settingsQuery.isError ? '设置加载失败' : '读取中...'} disabled readOnly />
              )}
            </Field>
            <Field label="汇率提供方">
              <Input value={fxProviderDisplay} disabled readOnly />
            </Field>
          </div>

          {error ? <p className="text-sm text-rose-600">{error}</p> : null}

          <Button onClick={submit} disabled={mutation.isPending || settingsQuery.isLoading || !settingsQuery.data}>
            <Save className="mr-2 h-4 w-4" />
            保存设置
          </Button>
        </CardContent>
      </Card>

      <DesktopUpdateSettingsCard />
      <AIProviderSettings />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">数据迁移 / 备份</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-medium">导入迁移包会覆盖当前环境核心数据</p>
                <p className="text-xs leading-5 text-amber-800">
                  导入时会覆盖设置、成员、资产负债、收支估算、快照、导入草稿和审计。API Key、原图不进入迁移包，进行中的识别任务恢复为中断状态。已导入的 AI 配置需要重新填写密钥并验证。
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-xl border p-4">
              <div>
                <p className="text-sm font-medium">导出迁移包</p>
                <p className="mt-1 text-xs text-muted-foreground">导出账本信息、设置、成员、资产负债、收支估算、每日快照、导入草稿与审计。</p>
              </div>
              <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={includeAISettings} onChange={event=>setIncludeAISettings(event.target.checked)} />包含AI连接配置（不含密钥）</label>
              <Button variant="secondary" onClick={() => exportMutation.mutate()} disabled={exportMutation.isPending}>
                <Download className="mr-2 h-4 w-4" />
                {exportMutation.isPending ? '正在导出...' : '导出迁移包'}
              </Button>
            </div>

            <div className="space-y-3 rounded-xl border p-4">
              <div>
                <p className="text-sm font-medium">导入迁移包</p>
                <p className="mt-1 text-xs text-muted-foreground">上传 zip 迁移包，在确认后恢复到当前环境。</p>
              </div>
              <Input
                key={migrationInputKey}
                type="file"
                accept=".zip,application/zip"
                onChange={(event) => {
                  const nextFile = event.target.files?.[0] ?? null;
                  setMigrationFile(nextFile);
                  setMigrationError(null);
                  setMigrationMessage(null);
                }}
              />
              <p className="text-xs text-muted-foreground">
                {migrationFile ? `已选择：${migrationFile.name}` : '请选择一个 `.zip` 迁移包文件'}
              </p>
              <Button onClick={handleImport} disabled={!migrationFile || importMutation.isPending}>
                <Upload className="mr-2 h-4 w-4" />
                {importMutation.isPending ? '正在导入...' : '导入迁移包'}
              </Button>
            </div>
          </div>

          {migrationError ? <p className="text-sm text-rose-600">{migrationError}</p> : null}
          {migrationMessage ? <p className="text-sm text-emerald-600">{migrationMessage}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
