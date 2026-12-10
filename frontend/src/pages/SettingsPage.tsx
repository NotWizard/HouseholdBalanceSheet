import { settingsCopy } from '../content/settingsCopy';
import { AgentConnections } from '../components/settings/AgentConnections';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AppearanceSettings } from '../components/settings/AppearanceSettings';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Archive, Cable, Download, RefreshCcw, Save, SlidersHorizontal, Sparkles, SunMoon, Upload } from 'lucide-react';
import { getDesktopBridge, isDesktopRuntime } from '../config/runtime';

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
import { formCopy } from '../content/forms';

// 币种清单统一来自 utils/currency，新增币种只改一处
const COMMON_CURRENCY_OPTIONS = COMMON_CURRENCIES.map((currency) => ({
  value: currency,
  label: CURRENCY_LABELS[currency],
}));

const sectionLinks = [
  { id: 'settings-agent', label: settingsCopy.agentSection, icon: Cable },
  { id: 'settings-general', label: settingsCopy.generalSection, icon: SlidersHorizontal },
  { id: 'settings-appearance', label: settingsCopy.appearanceSection, icon: SunMoon },
  { id: 'settings-updates', label: settingsCopy.updateSection, icon: RefreshCcw },
  { id: 'settings-ai', label: settingsCopy.aiSection, icon: Sparkles },
  { id: 'settings-migration', label: settingsCopy.migrationSection, icon: Archive },
] as const;

export function SettingsPage() {
  const { hash, key, pathname, search } = useLocation();
  const desktopUpdates = isDesktopRuntime() && Boolean(getDesktopBridge());
  // React Router owns the outer hash in Electron, so use route-local fragments
  // instead of letting a bare anchor replace #/settings.
  useEffect(() => {
    const section = sectionLinks.find(item => '#' + item.id === hash);
    if (!section) return;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(section.id);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key]);
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({ queryKey: queryKeys.settings.all(), queryFn: fetchSettings });
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const settingsUnavailable = settingsQuery.isError && !settingsQuery.data;
  const settingsErrorMessage = settingsQuery.isError ? formatError(settingsQuery.error) : '';
  const timezoneDisplay = settingsQuery.data?.timezone ?? settingsCopy.fallbackZone(browserTimezone);
  const fxProviderDisplay = settingsQuery.data?.fx_provider ?? 'frankfurter';

  // A background refresh may update untouched fields, never an unsaved edit.
  const [draft, setDraft] = useState<Partial<SettingsUpdatePayload>>({});
  const form: SettingsUpdatePayload = {
    base_currency: draft.base_currency ?? settingsQuery.data?.base_currency ?? 'CNY',
    rebalance_threshold_pct: draft.rebalance_threshold_pct ?? settingsQuery.data?.rebalance_threshold_pct ?? 5,
  };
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

  const mutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: async (saved, variables) => {
      setError(null);
      // base_currency 改变会触发后端 holding 重估值 → 必须刷新所有分析端点；
      // 否则只是阈值类调整 → 用 light invalidation 避免雪崩重计算 trend / correlation 等重端点。
      const baseCurrencyChanged =
        settingsQuery.data?.base_currency !== variables.base_currency;
      queryClient.setQueryData(queryKeys.settings.all(), saved);
      setDraft({});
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
      setMigrationMessage(settingsCopy.downloading(filename));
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
      setDraft({});
      setMigrationMessage(
        settingsCopy.restored(result.members_count, result.holdings_count, result.cashflow_items_count ?? 0, result.daily_snapshots_count)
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
    if (mutation.isPending) return;
    if (!settingsQuery.data) {
      setError(settingsQuery.isError ? settingsCopy.loadBeforeSave : settingsCopy.waitBeforeSave);
      return;
    }
    if (!form.base_currency.trim()) {
      setError(settingsCopy.missingCurrency);
      return;
    }
    if (!Number.isFinite(form.rebalance_threshold_pct) || form.rebalance_threshold_pct <= 0 || form.rebalance_threshold_pct >= 100) {
      setError(settingsCopy.invalidThreshold);
      return;
    }
    mutation.mutate(form);
  };

  const handleImport = () => {
    if (!migrationFile) {
      setMigrationError(settingsCopy.chooseZip);
      return;
    }
    const confirmed = window.confirm(
      settingsCopy.confirmRestore
    );
    if (!confirmed) return;
    importMutation.mutate(migrationFile);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={settingsCopy.title}
        description={settingsCopy.description}
      />
      <div className="grid min-w-0 gap-5 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label={settingsCopy.sections} className="ledger-settings-nav self-start lg:sticky lg:top-5">
          {sectionLinks.map(({ id, label, icon: Icon }) => (
            <Link key={id} to={{ pathname, search, hash: '#' + id }} aria-current={hash === '#' + id ? 'location' : undefined}
              className="ledger-control flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-card hover:text-foreground">
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />{label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0 space-y-5">
          <section id="settings-agent" tabIndex={-1} className="ledger-section-target rounded-2xl" aria-label={settingsCopy.agentSection}>
            <AgentConnections timeZone={settingsQuery.data?.timezone} />
          </section>

          <section id="settings-general" tabIndex={-1} className="ledger-section-target rounded-2xl" aria-label={settingsCopy.generalSection}>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{settingsCopy.general}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {settingsQuery.isError ? (
                  <div className="rounded-xl border border-negative/30 bg-negative-tint/60 p-4 text-sm text-negative">
                    <p className="font-medium">{settingsUnavailable ? settingsCopy.loadFailed : settingsCopy.refreshFailed}</p>
                    <p className="mt-1 text-xs text-negative">
                      {settingsUnavailable
                        ? settingsErrorMessage
                        : settingsCopy.cached(settingsErrorMessage)}
                    </p>
                  </div>
                ) : null}

                <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
                  <fieldset disabled={mutation.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <Field label={settingsCopy.currency}>
                      {settingsQuery.data ? (
                        <Select
                          value={form.base_currency}
                          onChange={(event) => setDraft((prev) => ({ ...prev, base_currency: event.target.value.toUpperCase() }))}
                          options={baseCurrencyOptions}
                        />
                      ) : (
                        <Input value={settingsQuery.isError ? settingsCopy.loadFailed : settingsCopy.loading} disabled readOnly />
                      )}
                    </Field>
                    <Field label={settingsCopy.timezone}>
                      <Input value={timezoneDisplay} disabled readOnly />
                      <p className="text-xs text-muted-foreground">{settingsCopy.timezoneHelp}</p>
                    </Field>
                    <Field label={settingsCopy.threshold}>
                      {settingsQuery.data ? (
                        <Input
                          type="number"
                          min="0.01"
                          max="99.99"
                          step="0.01"
                          value={form.rebalance_threshold_pct}
                          onChange={(event) =>
                            setDraft((prev) => ({
                              ...prev,
                              rebalance_threshold_pct: Number(event.target.value || 0),
                            }))
                          }
                        />
                      ) : (
                        <Input value={settingsQuery.isError ? settingsCopy.loadFailed : settingsCopy.loading} disabled readOnly />
                      )}
                    </Field>
                    <Field label={settingsCopy.fxProvider}>
                      <Input value={fxProviderDisplay} disabled readOnly />
                    </Field>
                  </fieldset>

                  {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
                  <p role="status" className="text-sm text-muted-foreground">{mutation.isSuccess && !Object.keys(draft).length ? formCopy.settingsSaved : ''}</p>

                  <Button type="submit" className="mt-4" disabled={mutation.isPending || settingsQuery.isLoading || !settingsQuery.data}>
                    <Save className="mr-2 h-4 w-4" />{settingsCopy.save}</Button>
                </form>
              </CardContent>
            </Card>
          </section>

          <section id="settings-appearance" tabIndex={-1} className="ledger-section-target rounded-2xl" aria-label={settingsCopy.appearanceSection}>
            <AppearanceSettings />
          </section>
          <section id="settings-updates" tabIndex={-1} className="ledger-section-target rounded-2xl" aria-label={settingsCopy.updateSection}>
            <DesktopUpdateSettingsCard timeZone={settingsQuery.data?.timezone} />
            {!desktopUpdates && <Card>
              <CardHeader className="pb-2"><CardTitle>{settingsCopy.updateSection}</CardTitle></CardHeader>
              <CardContent><p className="text-sm text-muted-foreground">{settingsCopy.webUpdateHelp}</p></CardContent>
            </Card>}
          </section>
          <section id="settings-ai" tabIndex={-1} className="ledger-section-target rounded-2xl" aria-label={settingsCopy.aiSection}>
            <AIProviderSettings />
          </section>

          <section id="settings-migration" tabIndex={-1} className="ledger-section-target rounded-2xl" aria-label={settingsCopy.migrationSection}>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{settingsCopy.migration}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl border border-warning/30 bg-warning-tint/70 p-4 text-sm text-warning">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-1">
                      <p className="font-medium">{settingsCopy.restoreWarning}</p>
                      <p className="text-xs leading-5 text-warning">{settingsCopy.restoreHelp}</p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="ledger-well space-y-3 p-4">
                    <div>
                      <p className="text-sm font-medium">{settingsCopy.exportPackage}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{settingsCopy.exportHelp}</p>
                    </div>
                    <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={includeAISettings} onChange={event=>setIncludeAISettings(event.target.checked)} />{settingsCopy.includeAI}</label>
                    <Button variant="secondary" onClick={() => exportMutation.mutate()} disabled={exportMutation.isPending}>
                      <Download className="mr-2 h-4 w-4" />
                      {exportMutation.isPending ? settingsCopy.exporting : settingsCopy.exportPackage}
                    </Button>
                  </div>

                  <div className="ledger-well space-y-3 p-4">
                    <div>
                      <label htmlFor="migration-file" className="text-sm font-medium">{settingsCopy.importPackage}</label>
                      <p className="mt-1 text-xs text-muted-foreground">{settingsCopy.importHelp}</p>
                    </div>
                    <Input
                      id="migration-file"
                      disabled={importMutation.isPending}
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
                      {migrationFile ? settingsCopy.filename(migrationFile.name) : settingsCopy.zipPlaceholder}
                    </p>
                    <Button onClick={handleImport} disabled={!migrationFile || importMutation.isPending}>
                      <Upload className="mr-2 h-4 w-4" />
                      {importMutation.isPending ? settingsCopy.importing : settingsCopy.importPackage}
                    </Button>
                  </div>
                </div>

                {migrationError ? <p role="alert" className="text-sm text-destructive">{migrationError}</p> : null}
                {migrationMessage ? <p role="status" className="text-sm text-foreground">{migrationMessage}</p> : null}
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="space-y-1 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      {children}
    </label>
  );
}
