import { entryCopy } from '../content/entryCopy';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';

import { EntryBulkDeleteDialogs } from '../components/entry/EntryBulkDeleteDialogs';
import {
  buildBulkErrorMessage,
  buildMemberAllocationSummaries,
  buildNormalizationPlan,
  summarizeHoldings,
  summarizeMemberAllocations,
} from '../components/entry/entryPageLogic';
import { EntryFiltersBar } from '../components/entry/EntryFiltersBar';
import { EntryHoldingFormDialog } from '../components/entry/EntryHoldingFormDialog';
import { EntryHoldingsTable } from '../components/entry/EntryHoldingsTable';
import { EntryNormalizeDialog } from '../components/entry/EntryNormalizeDialog';
import { EntryTargetRatioSummary } from '../components/entry/EntryTargetRatioSummary';
import {
  buildCreateEntryForm,
  buildEditEntryForm,
  buildHoldingPayload,
  INITIAL_ENTRY_FORM,
  resolveDefaultMemberDeleteId,
  type EntryFormState,
  validateEntryForm,
} from '../components/entry/entryPageController';
import { Button, buttonVariants } from '../components/ui/button';
import { formCopy } from '../content/forms';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { type SearchableSelectOption } from '../components/ui/searchable-select';
import {
  COMMON_CURRENCIES,
  CURRENCY_LABELS,
  CURRENCY_SEARCH_TEXT,
  formatCurrencyLabel,
} from '../utils/currency';
import { PageHeader } from '../components/layout/PageHeader';
import { fetchCategories } from '../services/categories';
import {
  invalidateHoldingRelatedQueries,
  invalidateAllHoldingDependentQueries,
  queryKeys,
} from '../services/holdingRelatedQueries';
import {
  bulkDeleteHoldings,
  bulkUpdateHoldingTargetRatio,
  createHolding,
  deleteHolding,
  fetchHoldings,
  updateHolding,
  type HoldingBulkDeletePayload,
  type HoldingPayload,
} from '../services/holdings';
import { fetchMembers } from '../services/members';
import { fetchSettings } from '../services/settings';
import type { Holding, Member } from '../types';

type HoldingFilterType = 'all' | 'asset' | 'liability';

// 模块级冻结空数组，给 `holdingsQuery.data ?? EMPTY_HOLDINGS` 用：
// 避免 `?? []` 每次 render 产生新引用，击穿下游所有 useMemo 依赖。
const EMPTY_HOLDINGS: Holding[] = [];
const EMPTY_MEMBERS: Member[] = [];

// 币种清单统一来自 utils/currency，新增币种只改一处
const COMMON_CURRENCY_OPTIONS: SearchableSelectOption[] = COMMON_CURRENCIES.map(
  (currency) => ({
    value: currency,
    label: CURRENCY_LABELS[currency],
    searchText: CURRENCY_SEARCH_TEXT[currency],
  })
);

export function EntryPage() {
  const queryClient = useQueryClient();
  const saving = useRef(false);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Holding | null>(null);
  const [form, setForm] = useState<EntryFormState>(INITIAL_ENTRY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [memberFilter, setMemberFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<HoldingFilterType>('all');
  const [selectedHoldingIds, setSelectedHoldingIds] = useState<number[]>([]);
  const [selectedDeleteOpen, setSelectedDeleteOpen] = useState(false);
  const [memberDeleteOpen, setMemberDeleteOpen] = useState(false);
  const [memberDeleteId, setMemberDeleteId] = useState('');
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);
  // 单个删除的二次确认目标：点垃圾桶只开弹窗，确认后才真正删除
  const [pendingDeleteHolding, setPendingDeleteHolding] = useState<Holding | null>(null);
  const [focusedMemberId, setFocusedMemberId] = useState<number | null>(null);
  const [normalizeMemberId, setNormalizeMemberId] = useState<number | null>(null);
  const [normalizeError, setNormalizeError] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: queryKeys.members.all(),
    queryFn: fetchMembers,
    staleTime: 5 * 60_000,
  });
  const holdingsQuery = useQuery({
    queryKey: queryKeys.holdings.all(),
    queryFn: fetchHoldings,
    staleTime: 60_000,
  });
  const assetCategoryQuery = useQuery({
    queryKey: queryKeys.categories.type('asset'),
    queryFn: () => fetchCategories('asset'),
    staleTime: 5 * 60_000,
  });
  const liabilityCategoryQuery = useQuery({
    queryKey: queryKeys.categories.type('liability'),
    queryFn: () => fetchCategories('liability'),
    staleTime: 5 * 60_000,
  });
  const settingsQuery = useQuery({ queryKey: queryKeys.settings.all(), queryFn: fetchSettings });
  const baseCurrency = settingsQuery.data?.base_currency ?? 'CNY';

  const createHoldingMutation = useMutation({
    mutationFn: createHolding,
    onSettled: () => { saving.current = false; },
    onSuccess: async () => {
      setOpen(false);
      setForm(INITIAL_ENTRY_FORM);
      setEditing(null);
      setError(null);
      await invalidateHoldingRelatedQueries(queryClient);
    },
    onError: (e) => {
      setError(e instanceof Error ? e.message : entryCopy.saveFailed);
    },
  });

  const updateHoldingMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: HoldingPayload }) => updateHolding(id, payload),
    onSettled: () => { saving.current = false; },
    onSuccess: async () => {
      setOpen(false);
      setForm(INITIAL_ENTRY_FORM);
      setEditing(null);
      setError(null);
      await invalidateHoldingRelatedQueries(queryClient);
    },
    onError: (e) => {
      setError(e instanceof Error ? e.message : entryCopy.saveFailed);
    },
  });

  const deleteHoldingMutation = useMutation({
    mutationFn: deleteHolding,
    onSuccess: async () => {
      setActionError(null);
      setPendingDeleteHolding(null);
      await invalidateHoldingRelatedQueries(queryClient);
    },
    onError: (e) => {
      setActionError(e instanceof Error ? e.message : entryCopy.deleteFailed);
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (payload: HoldingBulkDeletePayload) => bulkDeleteHoldings(payload),
    onSuccess: async () => {
      setSelectedHoldingIds([]);
      setSelectedDeleteOpen(false);
      setMemberDeleteOpen(false);
      setMemberDeleteId('');
      setBulkDeleteError(null);
      // 批量删除可能涉及多成员、跨币种、跨大类，对分析数据冲击大，走全失效刷所有派生缓存
      await invalidateAllHoldingDependentQueries(queryClient);
    },
    onError: (mutationError) => {
      setBulkDeleteError(buildBulkErrorMessage(mutationError));
    },
  });

  const normalizeMutation = useMutation({
    mutationFn: bulkUpdateHoldingTargetRatio,
    onSuccess: async () => {
      setNormalizeMemberId(null);
      setNormalizeError(null);
      await invalidateHoldingRelatedQueries(queryClient);
    },
    onError: (mutationError) => {
      setNormalizeError(
        mutationError instanceof Error ? mutationError.message : entryCopy.normalizeFailed
      );
    },
  });

  const assetTree = assetCategoryQuery.data ?? [];
  const liabilityTree = liabilityCategoryQuery.data ?? [];

  // 用模块级 EMPTY 常量替代 `?? []`，保证 query 数据未加载时下游 useMemo 依赖引用稳定，
  // 不会因为每次 render 新建空数组而被击穿。
  const allHoldings = holdingsQuery.data ?? EMPTY_HOLDINGS;
  // useMemo 兜底：在 query 数据未加载时返回模块级 EMPTY_MEMBERS，让下游 useMemo 依赖
  // 直接用 `members` 而不是 `membersQuery.data`，避免数据从 undefined → [] 切换时
  // 下游漏掉重算或重复 invalidate 的潜伏 bug。
  const members = useMemo(
    () => membersQuery.data ?? EMPTY_MEMBERS,
    [membersQuery.data]
  );
  const hasMembers = members.length > 0;
  const hasLoadedHoldings = holdingsQuery.data != null;

  const currencyOptions = useMemo(() => {
    const current = form.currency.trim().toUpperCase();
    if (!current || COMMON_CURRENCY_OPTIONS.some((option) => String(option.value) === current)) {
      return COMMON_CURRENCY_OPTIONS;
    }
    return [{ value: current, label: formatCurrencyLabel(current), searchText: current }, ...COMMON_CURRENCY_OPTIONS];
  }, [form.currency]);

  const memberNameMap = useMemo(() => {
    const map = new Map<number, string>();
    members.forEach((member) => map.set(member.id, member.name));
    return map;
  }, [members]);

  const memberSummaries = useMemo(
    () => buildMemberAllocationSummaries(allHoldings, members),
    [allHoldings, members]
  );

  const memberAllocationOverview = useMemo(
    () => summarizeMemberAllocations(memberSummaries),
    [memberSummaries]
  );

  const filteredHoldings = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    return allHoldings.filter((row) => {
      if (focusedMemberId != null && row.member_id !== focusedMemberId) {
        return false;
      }
      if (memberFilter !== 'all' && row.member_id !== Number(memberFilter)) {
        return false;
      }
      if (typeFilter !== 'all' && row.type !== typeFilter) {
        return false;
      }
      if (!normalizedKeyword) {
        return true;
      }
      const memberName = memberNameMap.get(row.member_id) ?? '';
      const searchText = [row.name, memberName, row.currency, row.type === 'asset' ? entryCopy.asset : entryCopy.liability].join(' ').toLowerCase();
      return searchText.includes(normalizedKeyword);
    });
  }, [allHoldings, keyword, memberFilter, typeFilter, memberNameMap, focusedMemberId]);

  const normalizeMember = useMemo(
    () =>
      normalizeMemberId == null
        ? null
        : memberSummaries.find((summary) => summary.memberId === normalizeMemberId) ?? null,
    [memberSummaries, normalizeMemberId]
  );

  const normalizeMemberAssets = useMemo(() => {
    if (normalizeMemberId == null) {
      return [];
    }
    return allHoldings.filter(
      (row) => row.type === 'asset' && row.member_id === normalizeMemberId
    );
  }, [allHoldings, normalizeMemberId]);

  const normalizationPlan = useMemo(
    () => buildNormalizationPlan(normalizeMemberAssets),
    [normalizeMemberAssets]
  );

  const selectedIdSet = useMemo(() => new Set(selectedHoldingIds), [selectedHoldingIds]);

  const selectedHoldings = useMemo(
    () => allHoldings.filter((row) => selectedIdSet.has(row.id)),
    [allHoldings, selectedIdSet]
  );

  const selectedSummary = useMemo(() => summarizeHoldings(selectedHoldings), [selectedHoldings]);
  const memberDeleteTargetRows = useMemo(() => {
    if (!memberDeleteId) {
      return [];
    }
    return allHoldings.filter((row) => row.member_id === Number(memberDeleteId));
  }, [allHoldings, memberDeleteId]);
  const memberDeleteSummary = useMemo(() => summarizeHoldings(memberDeleteTargetRows), [memberDeleteTargetRows]);

  const memberDeleteOptions = useMemo(
    () =>
      (members).map((member) => {
        const count = allHoldings.filter((row) => row.member_id === member.id).length;
        return {
          label: entryCopy.memberCount(member.name, count),
          value: member.id,
        };
      }),
    [allHoldings, members]
  );

  const allVisibleSelected = filteredHoldings.length > 0 && filteredHoldings.every((row) => selectedIdSet.has(row.id));

  useEffect(() => {
    setSelectedHoldingIds([]);
  }, [keyword, memberFilter, typeFilter]);

  useEffect(() => {
    const validIds = new Set(allHoldings.map((row) => row.id));
    setSelectedHoldingIds((current) => current.filter((id) => validIds.has(id)));
  }, [allHoldings]);

  const openCreateDialog = () => {
    void assetCategoryQuery.refetch();
    void liabilityCategoryQuery.refetch();
    setEditing(null);
    setForm(buildCreateEntryForm(members));
    setError(null);
    setOpen(true);
  };

  const openEditDialog = useCallback(
    (row: Holding) => {
      void assetCategoryQuery.refetch();
      void liabilityCategoryQuery.refetch();
      setEditing(row);
      setError(null);
      setForm(buildEditEntryForm(row));
      setOpen(true);
    },
    [assetCategoryQuery, liabilityCategoryQuery]
  );

  const openSelectedDeleteDialog = () => {
    setBulkDeleteError(null);
    setSelectedDeleteOpen(true);
  };

  const openMemberDeleteDialog = () => {
    setMemberDeleteId(
      resolveDefaultMemberDeleteId({
        memberFilter,
        members: members,
        holdings: allHoldings,
      })
    );
    setBulkDeleteError(null);
    setMemberDeleteOpen(true);
  };

  const submitForm = useCallback(() => {
    if (saving.current) return;
    setError(null);
    const validation = validateEntryForm(form);
    if (validation.error || validation.category == null) {
      setError(validation.error ?? entryCopy.invalidCategory);
      return;
    }

    const payload: HoldingPayload = buildHoldingPayload(
      form,
      validation.category
    );

    saving.current = true;
    if (editing) {
      updateHoldingMutation.mutate({ id: editing.id, payload });
    } else {
      createHoldingMutation.mutate(payload);
    }
  }, [form, editing, updateHoldingMutation, createHoldingMutation]);

  const closeEntryDialog = useCallback(() => {
    if (!saving.current) setOpen(false);
  }, []);

  const handleFocusMember = useCallback((memberId: number | null) => {
    setFocusedMemberId(memberId);
    if (memberId != null) {
      const target = document.getElementById(`entry-group-${memberId}`);
      if (target) {
        target.scrollIntoView({ block: 'start' });
      }
    }
  }, []);

  const toggleHoldingSelection = useCallback((holdingId: number, checked: boolean) => {
    setSelectedHoldingIds((current) => {
      if (checked) {
        return current.includes(holdingId) ? current : [...current, holdingId];
      }
      return current.filter((id) => id !== holdingId);
    });
  }, []);

  const toggleSelectAllVisible = useCallback((checked: boolean) => {
    setSelectedHoldingIds((current) => {
      const next = new Set(current);
      if (checked) {
        filteredHoldings.forEach((row) => next.add(row.id));
      } else {
        filteredHoldings.forEach((row) => next.delete(row.id));
      }
      return Array.from(next);
    });
  }, [filteredHoldings]);

  const handleDeleteHolding = useCallback(
    (holdingId: number) => {
      // 只开确认弹窗，不直接删除：防止误点垃圾桶导致数据丢失
      const target = allHoldings.find((row) => row.id === holdingId);
      if (target) {
        setPendingDeleteHolding(target);
      }
    },
    [allHoldings]
  );

  const confirmDeleteHolding = useCallback(() => {
    if (pendingDeleteHolding) {
      deleteHoldingMutation.mutate(pendingDeleteHolding.id);
    }
  }, [pendingDeleteHolding, deleteHoldingMutation]);

  const handleOpenNormalize = useCallback(
    (memberId: number) => {
      setNormalizeError(null);
      setNormalizeMemberId(memberId);
    },
    []
  );

  const submitDeleteSelected = () => {
    if (selectedHoldings.length === 0) {
      setBulkDeleteError(entryCopy.selectRows);
      return;
    }
    setBulkDeleteError(null);
    bulkDeleteMutation.mutate({
      mode: 'ids',
      holding_ids: selectedHoldings.map((row) => row.id),
    });
  };

  const submitDeleteByMember = () => {
    if (!memberDeleteId) {
      setBulkDeleteError(entryCopy.chooseMember);
      return;
    }
    if (memberDeleteSummary.count === 0) {
      setBulkDeleteError(entryCopy.nothingToDelete);
      return;
    }
    setBulkDeleteError(null);
    bulkDeleteMutation.mutate({ mode: 'member', member_id: Number(memberDeleteId) });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={entryCopy.title}
        description={entryCopy.description}
        actions={
          <Button onClick={openCreateDialog} disabled={!hasMembers}>
            <Plus className="mr-2 h-4 w-4" />{entryCopy.add}</Button>
        }
      />

      {membersQuery.isSuccess && !hasMembers ? (
        <Card className="border-warning/30 bg-warning-tint/60">
          <CardContent className="flex flex-col gap-3 p-5 md:p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-warning">{entryCopy.noMembers}</div>
            <Link className={buttonVariants({ variant: 'secondary' })} to="/members">
              <UsersRound className="mr-2 h-4 w-4" />{entryCopy.addMember}</Link>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{entryCopy.list}</CardTitle>
        </CardHeader>
        <CardContent>
          {[membersQuery, holdingsQuery, assetCategoryQuery, liabilityCategoryQuery].filter((query) => query.isError).map((query, index) => (
            <div key={index} role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-destructive">
              {query.error?.message}
              <Button variant="outline" size="sm" onClick={() => void query.refetch()}>{formCopy.retry}</Button>
            </div>
          ))}
          {actionError ? (
            <div role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {actionError}
            </div>
          ) : null}
          <EntryTargetRatioSummary
            hasLoadedHoldings={hasLoadedHoldings}
            memberSummaries={memberSummaries}
            overview={memberAllocationOverview}
            focusedMemberId={focusedMemberId}
            onFocusMember={handleFocusMember}
            onOpenNormalize={handleOpenNormalize}
          />
          <EntryFiltersBar
            keyword={keyword}
            memberFilter={memberFilter}
            typeFilter={typeFilter}
            memberOptions={[
              { label: entryCopy.allMembers, value: 'all' },
              ...(members).map((member) => ({ label: member.name, value: member.id })),
            ]}
            filteredCount={filteredHoldings.length}
            selectedCount={selectedHoldingIds.length}
            hasAnyHoldings={allHoldings.length > 0}
            bulkDeletePending={bulkDeleteMutation.isPending}
            onKeywordChange={setKeyword}
            onMemberFilterChange={setMemberFilter}
            onTypeFilterChange={setTypeFilter}
            onOpenMemberDeleteDialog={openMemberDeleteDialog}
            onOpenSelectedDeleteDialog={openSelectedDeleteDialog}
          />

          {holdingsQuery.isPending ? <p role="status" className="py-5 text-sm text-muted-foreground">{entryCopy.loading}</p> : holdingsQuery.data && <EntryHoldingsTable
            filteredHoldings={filteredHoldings}
            allHoldingsCount={allHoldings.length}
            allVisibleSelected={allVisibleSelected}
            selectedIdSet={selectedIdSet}
            memberNameMap={memberNameMap}
            baseCurrency={baseCurrency}
            deletePending={deleteHoldingMutation.isPending}
            memberSummaries={memberSummaries}
            focusedMemberId={focusedMemberId}
            onToggleSelectAllVisible={toggleSelectAllVisible}
            onToggleHoldingSelection={toggleHoldingSelection}
            onOpenEditDialog={openEditDialog}
            onDeleteHolding={handleDeleteHolding}
            onOpenNormalize={handleOpenNormalize}
          />}
        </CardContent>
      </Card>

      <EntryBulkDeleteDialogs
        selectedDeleteOpen={selectedDeleteOpen}
        memberDeleteOpen={memberDeleteOpen}
        bulkDeleteError={bulkDeleteError}
        selectedSummary={selectedSummary}
        memberDeleteId={memberDeleteId}
        memberDeleteOptions={memberDeleteOptions}
        memberDeleteSummary={memberDeleteSummary}
        baseCurrency={baseCurrency}
        pending={bulkDeleteMutation.isPending}
        onCloseSelectedDelete={() => {
          setSelectedDeleteOpen(false);
          setBulkDeleteError(null);
        }}
        onCloseMemberDelete={() => {
          setMemberDeleteOpen(false);
          setBulkDeleteError(null);
        }}
        onMemberDeleteIdChange={setMemberDeleteId}
        onSubmitDeleteSelected={submitDeleteSelected}
        onSubmitDeleteByMember={submitDeleteByMember}
        singleDeleteTarget={pendingDeleteHolding}
        singleDeletePending={deleteHoldingMutation.isPending}
        onCloseSingleDelete={() => setPendingDeleteHolding(null)}
        onSubmitSingleDelete={confirmDeleteHolding}
      />

      <EntryHoldingFormDialog
        open={open}
        editingTitle={entryCopy.edit}
        editing={editing != null}
        form={form}
        error={error}
        members={members}
        assetTree={assetTree}
        liabilityTree={liabilityTree}
        currencyOptions={currencyOptions}
        submitting={
          createHoldingMutation.isPending || updateHoldingMutation.isPending
        }
        setForm={setForm}
        onClose={closeEntryDialog}
        onSubmit={submitForm}
      />

      <EntryNormalizeDialog
        open={normalizeMember != null}
        memberName={normalizeMember?.memberName ?? ''}
        plan={normalizationPlan}
        pending={normalizeMutation.isPending}
        error={normalizeError}
        onClose={() => {
          setNormalizeMemberId(null);
          setNormalizeError(null);
        }}
        onSubmit={() => {
          if (normalizationPlan.items.length === 0) {
            return;
          }
          normalizeMutation.mutate({
            items: normalizationPlan.items.map((item) => ({
              id: item.id,
              target_ratio: item.proposed.toFixed(2),
            })),
          });
        }}
      />
    </div>
  );
}
