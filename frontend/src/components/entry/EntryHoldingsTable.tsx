import { entryCopy } from '../../content/entryCopy';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Pencil, Sparkles, Trash2 } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { cn } from '../../lib/cn';
import { memberColor } from '../../lib/memberColors';
import { FormattedAmount } from '../ui/FormattedAmount';
import type { Holding } from '../../types';
import { formatCurrency } from '../../utils/format';
import {
  formatTargetRatioDelta,
  formatTargetRatioSummary,
  type MemberAllocationSummary,
  TARGET_RATIO_EPSILON,
} from './entryPageLogic';

type GroupedHoldings = {
  summary: MemberAllocationSummary;
  rows: Holding[];
};

type EntryHoldingsTableProps = {
  filteredHoldings: Holding[];
  allHoldingsCount: number;
  allVisibleSelected: boolean;
  selectedIdSet: Set<number>;
  memberNameMap: Map<number, string>;
  baseCurrency: string;
  deletePending: boolean;
  memberSummaries: MemberAllocationSummary[];
  focusedMemberId: number | null;
  onToggleSelectAllVisible: (checked: boolean) => void;
  onToggleHoldingSelection: (holdingId: number, checked: boolean) => void;
  onOpenEditDialog: (row: Holding) => void;
  onDeleteHolding: (holdingId: number) => void;
  onOpenNormalize: (memberId: number) => void;
};

const COLUMN_COUNT = 9;

export function EntryHoldingsTable({
  filteredHoldings,
  allHoldingsCount,
  allVisibleSelected,
  selectedIdSet,
  memberNameMap,
  baseCurrency,
  deletePending,
  memberSummaries,
  focusedMemberId,
  onToggleSelectAllVisible,
  onToggleHoldingSelection,
  onOpenEditDialog,
  onDeleteHolding,
  onOpenNormalize,
}: EntryHoldingsTableProps) {
  // buildGroups 内部对每组 rows 都 [...rows].sort()，38+ 行时不 memo 每次 render
  // 都全量重排——勾选 / 输入触发的父组件 re-render 会传导到这里。
  const groups = useMemo(
    () => buildGroups(filteredHoldings, memberSummaries, memberNameMap),
    [filteredHoldings, memberSummaries, memberNameMap]
  );
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<number>>(() => new Set());
  const groupKey = useMemo(
    () => groups.map((group) => group.summary.memberId).join(','),
    [groups]
  );

  useEffect(() => {
    setCollapsedGroupIds((current) => {
      const validIds = new Set(groups.map((group) => group.summary.memberId));
      const next = new Set<number>();
      current.forEach((id) => {
        if (validIds.has(id)) {
          next.add(id);
        }
      });
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupKey]);

  useEffect(() => {
    if (focusedMemberId == null) {
      return;
    }
    setCollapsedGroupIds((current) => {
      if (!current.has(focusedMemberId)) {
        return current;
      }
      const next = new Set(current);
      next.delete(focusedMemberId);
      return next;
    });
    const target = document.getElementById(`entry-group-${focusedMemberId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusedMemberId]);

  // useCallback 锁定引用：GroupBlock 是 memo 组件，每次 render 新建闭包会让
  // 浅比较永远失败、memo 形同虚设。memberId 由子组件内部回传。
  const toggleGroup = useCallback((memberId: number) => {
    setCollapsedGroupIds((current) => {
      const next = new Set(current);
      if (next.has(memberId)) {
        next.delete(memberId);
      } else {
        next.add(memberId);
      }
      return next;
    });
  }, []);

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[880px] [&_th]:whitespace-nowrap">
        <TableHeader>
          <TableRow>
            <TableHead className="w-12 px-3">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border"
                checked={allVisibleSelected}
                onChange={(event) => onToggleSelectAllVisible(event.target.checked)}
                aria-label={entryCopy.selectAll}
              />
            </TableHead>
            <TableHead>{entryCopy.name}</TableHead>
            <TableHead>{entryCopy.kind}</TableHead>
            <TableHead>{entryCopy.member}</TableHead>
            <TableHead>{entryCopy.currency}</TableHead>
            <TableHead className="text-right">{entryCopy.original}</TableHead>
            <TableHead className="text-right">{entryCopy.baseAmount}</TableHead>
            <TableHead className="text-right">{entryCopy.target}</TableHead>
            <TableHead className="text-right">{entryCopy.actions}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => {
            const collapsed = collapsedGroupIds.has(group.summary.memberId);
            const focused = focusedMemberId === group.summary.memberId;
            const overflowRatio = Math.max(0, group.summary.totalRatio - 100);
            return (
              <GroupBlock
                key={group.summary.memberId}
                group={group}
                collapsed={collapsed}
                focused={focused}
                overflowRatio={overflowRatio}
                selectedIdSet={selectedIdSet}
                deletePending={deletePending}
                baseCurrency={baseCurrency}
                onToggle={toggleGroup}
                onToggleHoldingSelection={onToggleHoldingSelection}
                onOpenEditDialog={onOpenEditDialog}
                onDeleteHolding={onDeleteHolding}
                onOpenNormalize={onOpenNormalize}
              />
            );
          })}
          {groups.length === 0 ? (
            <TableRow>
              <TableCell colSpan={COLUMN_COUNT} className="text-center text-muted-foreground">
                {allHoldingsCount === 0 ? entryCopy.noItems : entryCopy.noFiltered}
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}

type GroupBlockProps = {
  group: GroupedHoldings;
  collapsed: boolean;
  focused: boolean;
  overflowRatio: number;
  selectedIdSet: Set<number>;
  deletePending: boolean;
  baseCurrency: string;
  onToggle: (memberId: number) => void;
  onToggleHoldingSelection: (id: number, checked: boolean) => void;
  onOpenEditDialog: (row: Holding) => void;
  onDeleteHolding: (id: number) => void;
  onOpenNormalize: (memberId: number) => void;
};

function GroupBlockBase({
  group,
  collapsed,
  focused,
  overflowRatio,
  selectedIdSet,
  deletePending,
  baseCurrency,
  onToggle,
  onToggleHoldingSelection,
  onOpenEditDialog,
  onDeleteHolding,
  onOpenNormalize,
}: GroupBlockProps) {
  const { summary, rows } = group;
  const visibleAssetTotal = summary.totalRatio;
  const showRows = !collapsed && rows.length > 0;
  const ChevronIcon = collapsed ? ChevronRight : ChevronDown;

  return (
    <>
      <TableRow
        id={`entry-group-${summary.memberId}`}
        className={cn(
          'border-y bg-surface-subtle hover:bg-surface-strong/60',
          focused && 'bg-primary/5 ring-1 ring-inset ring-primary/30'
        )}
      >
        <TableCell colSpan={COLUMN_COUNT} className="py-2.5">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onToggle(summary.memberId)}
                aria-label={collapsed ? entryCopy.expandGroup : entryCopy.collapseGroup}
                aria-expanded={!collapsed}
              >
                <ChevronIcon className="h-4 w-4" />
              </Button>
              <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-lg', memberColor(summary.memberId).tint)} aria-hidden="true">
                <span className={cn('h-2.5 w-2.5 rounded-full', memberColor(summary.memberId).dot)} />
              </span>
              <span className="text-sm font-semibold">{summary.memberName}</span>
              <span className="text-xs text-muted-foreground">
                {rows.length}{entryCopy.assetGroupCount}{summary.assetCount}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {summary.hasAssets ? (
                <>
                  <Badge className={cn('font-semibold', summary.status.badgeClassName)}>
                    {summary.status.label}
                  </Badge>
                  <span className="text-xs font-medium text-foreground">{entryCopy.totalAsset}{formatTargetRatioSummary(visibleAssetTotal)}
                  </span>
                  <span className={cn('text-xs', summary.status.detailClassName)}>
                    {summary.status.label === entryCopy.inRange
                      ? entryCopy.atHundred
                      : summary.delta > 0
                        ? entryCopy.belowBy(formatTargetRatioDelta(summary.delta))
                        : entryCopy.aboveBy(formatTargetRatioDelta(summary.delta))}
                  </span>
                  <Button
                    variant={summary.needsAdjustment ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => onOpenNormalize(summary.memberId)}
                    disabled={summary.assetCount === 0}
                  >
                    <Sparkles className="mr-1 h-3.5 w-3.5" />
                    {summary.needsAdjustment ? entryCopy.normalize : entryCopy.rebalance}
                  </Button>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">{entryCopy.noAllocation}</span>
              )}
            </div>
          </div>
        </TableCell>
      </TableRow>
      {showRows
        ? rows.map((row) => {
            const isAsset = row.type === 'asset';
            const ratioValue = row.target_ratio == null ? null : Number(row.target_ratio);
            const ratioCellClass = computeRatioCellClass({
              isAsset,
              ratioValue,
              overflowRatio,
              memberAssetTotal: visibleAssetTotal,
            });
            return (
              <EntryHoldingRow
                key={row.id}
                row={row}
                isAsset={isAsset}
                ratioValue={ratioValue}
                ratioCellClass={ratioCellClass}
                focused={focused}
                selected={selectedIdSet.has(row.id)}
                memberName={summary.memberName}
                baseCurrency={baseCurrency}
                deletePending={deletePending}
                onToggleHoldingSelection={onToggleHoldingSelection}
                onOpenEditDialog={onOpenEditDialog}
                onDeleteHolding={onDeleteHolding}
              />
            );
          })
        : null}
    </>
  );
}

type EntryHoldingRowProps = {
  row: Holding;
  isAsset: boolean;
  ratioValue: number | null;
  ratioCellClass: string;
  focused: boolean;
  selected: boolean;
  memberName: string;
  baseCurrency: string;
  deletePending: boolean;
  onToggleHoldingSelection: (id: number, checked: boolean) => void;
  onOpenEditDialog: (row: Holding) => void;
  onDeleteHolding: (id: number) => void;
};

function EntryHoldingRowBase({
  row,
  isAsset,
  ratioValue,
  ratioCellClass,
  focused,
  selected,
  memberName,
  baseCurrency,
  deletePending,
  onToggleHoldingSelection,
  onOpenEditDialog,
  onDeleteHolding,
}: EntryHoldingRowProps) {
  // 抽出为独立 memo 组件后，父 GroupBlock 重渲染时只有 props 变化的 row 重渲染；
  // 三个 inline handler 用 useCallback 锁定，依赖只指向 row.id / row 引用与父稳定 handler，
  // 避免再次击穿 memo。
  const handleSelectionChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onToggleHoldingSelection(row.id, event.target.checked);
    },
    [row.id, onToggleHoldingSelection]
  );
  const handleEditClick = useCallback(() => {
    onOpenEditDialog(row);
  }, [row, onOpenEditDialog]);
  const handleDeleteClick = useCallback(() => {
    onDeleteHolding(row.id);
  }, [row.id, onDeleteHolding]);

  return (
    <TableRow className={cn('group', focused && 'bg-accent/45')}>
      <TableCell className="w-12 px-3">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border"
          checked={selected}
          onChange={handleSelectionChange}
          aria-label={entryCopy.selectItem(row.name)}
        />
      </TableCell>
      <TableCell className="max-w-64 break-words font-medium">{row.name}</TableCell>
      <TableCell>
        <Badge dot variant={isAsset ? 'default' : 'danger'}>{isAsset ? entryCopy.asset : entryCopy.liability}</Badge>
      </TableCell>
      <TableCell className="max-w-40 break-words"><span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', memberColor(row.member_id).dot)} />{memberName}
      </span></TableCell>
      <TableCell><Badge variant="subtle" className="font-mono">{row.currency}</Badge></TableCell>
      <TableCell className="whitespace-nowrap text-right">
        <FormattedAmount value={formatCurrency(row.amount_original, row.currency)} />
      </TableCell>
      <TableCell className="whitespace-nowrap text-right">
        <FormattedAmount value={formatCurrency(row.amount_base, baseCurrency)} />
      </TableCell>
      <TableCell className={cn('text-right tabular-nums', ratioCellClass)}>
        {ratioValue == null ? '-' : `${ratioValue}%`}
      </TableCell>
      <TableCell>
        <div className="ledger-row-actions flex justify-end gap-2">
          <Button variant="ghost" size="icon" onClick={handleEditClick} aria-label={entryCopy.editItem(row.name)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleDeleteClick}
            aria-label={entryCopy.deleteItem(row.name)}
            disabled={deletePending}
          >
            <Trash2 className="h-4 w-4 text-negative" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

const EntryHoldingRow = memo(EntryHoldingRowBase);

// GroupBlock 包 React.memo：父 EntryHoldingsTable 重渲染（如勾选 / 输入）时，
// 只有 props 真正变化的 group 才重渲染，其它组短路。
// 调用方 EntryPage 已用 useCallback 锁定 onToggleHoldingSelection / onOpenEditDialog
// 等 handler，配合此处 memo 才能生效。
const GroupBlock = memo(GroupBlockBase);

function buildGroups(
  filteredHoldings: Holding[],
  memberSummaries: MemberAllocationSummary[],
  memberNameMap: Map<number, string>
): GroupedHoldings[] {
  const summaryByMember = new Map<number, MemberAllocationSummary>();
  memberSummaries.forEach((summary) => summaryByMember.set(summary.memberId, summary));

  const rowsByMember = new Map<number, Holding[]>();
  filteredHoldings.forEach((row) => {
    const list = rowsByMember.get(row.member_id) ?? [];
    list.push(row);
    rowsByMember.set(row.member_id, list);
  });

  const memberIdsInOrder: number[] = [];
  const seen = new Set<number>();
  memberSummaries.forEach((summary) => {
    if (rowsByMember.has(summary.memberId)) {
      memberIdsInOrder.push(summary.memberId);
      seen.add(summary.memberId);
    }
  });
  rowsByMember.forEach((_rows, memberId) => {
    if (!seen.has(memberId)) {
      memberIdsInOrder.push(memberId);
    }
  });

  return memberIdsInOrder.map((memberId) => {
    const rows = rowsByMember.get(memberId) ?? [];
    const summary =
      summaryByMember.get(memberId) ??
      ({
        memberId,
        memberName: memberNameMap.get(memberId) ?? entryCopy.memberNumber(memberId),
        assetCount: rows.filter((row) => row.type === 'asset').length,
        withTargetCount: rows.filter((row) => row.type === 'asset' && row.target_ratio != null).length,
        totalRatio: 0,
        status: {
          label: entryCopy.inRange,
          detail: entryCopy.exactlyBalanced,
          badgeClassName: 'border-positive/30 bg-positive-tint text-positive',
          detailClassName: 'text-positive',
        },
        delta: 0,
        needsAdjustment: false,
        hasAssets: rows.some((row) => row.type === 'asset'),
      } satisfies MemberAllocationSummary);

    const sortedRows = [...rows].sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'asset' ? -1 : 1;
      }
      const ratioA = a.type === 'asset' ? Number(a.target_ratio ?? 0) : 0;
      const ratioB = b.type === 'asset' ? Number(b.target_ratio ?? 0) : 0;
      if (ratioA !== ratioB) {
        return ratioB - ratioA;
      }
      return a.id - b.id;
    });

    return { summary, rows: sortedRows };
  });
}

type RatioCellClassArgs = {
  isAsset: boolean;
  ratioValue: number | null;
  overflowRatio: number;
  memberAssetTotal: number;
};

function computeRatioCellClass({
  isAsset,
  ratioValue,
  overflowRatio,
  memberAssetTotal,
}: RatioCellClassArgs): string {
  if (!isAsset || ratioValue == null) {
    return 'text-muted-foreground';
  }
  if (overflowRatio <= TARGET_RATIO_EPSILON) {
    return '';
  }
  const baseRatio = memberAssetTotal > 0 ? ratioValue / memberAssetTotal : 0;
  if (baseRatio >= 0.4) {
    return 'text-negative font-semibold bg-negative-tint/70';
  }
  if (baseRatio >= 0.2) {
    return 'text-negative font-medium';
  }
  return 'text-negative';
}
