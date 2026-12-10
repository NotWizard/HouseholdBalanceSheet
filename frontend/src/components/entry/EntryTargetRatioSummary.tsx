import { entryCopy } from '../../content/entryCopy';
import { memo, type MouseEvent } from 'react';
import { CheckCircle2, ChevronRight, Sparkles, TriangleAlert } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { cn } from '../../lib/cn';
import { memberColor } from '../../lib/memberColors';
import {
  formatAllocationDeviation,
  formatTargetRatioSummary,
  hasMemberAllocationImbalance,
  type MemberAllocationOverview,
  type MemberAllocationSummary,
} from './entryPageLogic';

type EntryTargetRatioSummaryProps = {
  hasLoadedHoldings: boolean;
  memberSummaries: MemberAllocationSummary[];
  overview: MemberAllocationOverview;
  focusedMemberId: number | null;
  onFocusMember: (memberId: number | null) => void;
  onOpenNormalize: (memberId: number) => void;
};

function EntryTargetRatioSummaryBase({
  hasLoadedHoldings,
  memberSummaries,
  overview,
  focusedMemberId,
  onFocusMember,
  onOpenNormalize,
}: EntryTargetRatioSummaryProps) {
  if (!hasLoadedHoldings || memberSummaries.length === 0) {
    return null;
  }

  const showableMembers = memberSummaries.filter((summary) => summary.hasAssets);
  if (showableMembers.length === 0) {
    return null;
  }

  // 全部达标稳态：整块返回 null（标题/说明/徽章/卡片全部 0 高度）。
  // 表格组首已经能让用户在该情境下查看 + 触发每个成员的合计与配比，无需顶部冗余露出。
  // 仅当出现 未达标 / 已超出 时才展开，作为"信号化"提醒；展开时仍渲染所有成员卡片以便对照。
  if (!hasMemberAllocationImbalance(overview)) {
    return null;
  }

  return (
    <section
      className="rounded-2xl border border-warning/25 bg-card px-4 py-4 shadow-card sm:px-5"
      aria-label={entryCopy.allocationOverview}
    >
      <header className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold"><TriangleAlert size={16} aria-hidden="true" className="text-warning" />{entryCopy.allocationPending}</h2>
          <div className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{entryCopy.allocationHint}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {overview.balanced > 0 ? (
            <Badge variant="success" className="font-semibold">{entryCopy.balancedCount}{overview.balanced}
            </Badge>
          ) : null}
          {overview.underAllocated > 0 ? (
            <Badge variant="warning" className="font-semibold">{entryCopy.underCount}{overview.underAllocated}
            </Badge>
          ) : null}
          {overview.overAllocated > 0 ? (
            <Badge variant="danger" className="font-semibold">{entryCopy.overCount}{overview.overAllocated}
            </Badge>
          ) : null}
          {focusedMemberId != null ? (
            <Button variant="ghost" size="sm" onClick={() => onFocusMember(null)}>{entryCopy.clearFocus}</Button>
          ) : null}
        </div>
      </header>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-2.5">
        {showableMembers.map((summary) => (
          <MemberAllocationCard
            key={summary.memberId}
            summary={summary}
            focused={focusedMemberId === summary.memberId}
            focusedMemberId={focusedMemberId}
            onFocusMember={onFocusMember}
            onOpenNormalize={onOpenNormalize}
          />
        ))}
      </div>
    </section>
  );
}

// memo 包装：父 EntryPage 因 form 编辑 / 输入触发的频繁重渲染，只要 summaries / overview
// 与稳定 handler 引用不变就能短路。需配合 EntryPage 端 useCallback 稳定化 onFocusMember
// / onOpenNormalize。
export const EntryTargetRatioSummary = memo(EntryTargetRatioSummaryBase);

type MemberAllocationCardProps = {
  summary: MemberAllocationSummary;
  focused: boolean;
  focusedMemberId: number | null;
  onFocusMember: (memberId: number | null) => void;
  onOpenNormalize: (memberId: number) => void;
};

function MemberAllocationCardBase({
  summary,
  focused,
  focusedMemberId,
  onFocusMember,
  onOpenNormalize,
}: MemberAllocationCardProps) {
  const isBalanced = summary.status.label === entryCopy.inRange;
  const isOverAllocated = summary.status.label === entryCopy.over;
  const StatusIcon = isBalanced ? CheckCircle2 : TriangleAlert;
  const deviationLabel = formatAllocationDeviation(summary.delta);
  const badgeText = isBalanced || deviationLabel === null ? entryCopy.inRange : deviationLabel;

  const progressClampedRatio = Math.max(0, Math.min(summary.totalRatio, 150));
  const progressBarRatio = Math.min(100, progressClampedRatio);
  const overflowBarRatio = Math.max(0, progressClampedRatio - 100);
  const barColor = isBalanced
    ? 'bg-positive'
    : !isOverAllocated
      ? 'bg-warning'
      : 'bg-negative';

  const handleFocusClick = () => {
    onFocusMember(focusedMemberId === summary.memberId ? null : summary.memberId);
  };
  const handleNormalizeClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenNormalize(summary.memberId);
  };

  return (
    <article
      className={cn(
        'ledger-well px-3 py-2.5 transition-colors',
        focused
          ? 'border-primary/60 shadow-soft ring-1 ring-primary/40'
          : 'border-border/70 hover:border-primary/40'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleFocusClick}
          className="flex min-w-0 items-center gap-1.5 rounded-md text-left"
          aria-pressed={focused}
          aria-label={
            focused ? entryCopy.allocatedFocus(summary.memberName) : entryCopy.focusMember(summary.memberName)
          }
        >
          <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', memberColor(summary.memberId).dot)} />
          <span className="truncate text-sm font-semibold text-foreground">
            {summary.memberName}
          </span>
          <ChevronRight
            className={cn(
              'h-3 w-3 shrink-0 motion-safe:transition-transform',
              focused ? 'rotate-90 text-primary' : 'text-muted-foreground/70'
            )}
          />
        </button>
        <Badge
          className={cn('whitespace-nowrap px-1.5 py-0 font-semibold', summary.status.badgeClassName)}
        >
          <StatusIcon className="h-3 w-3" />
          {badgeText}
        </Badge>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">
          {summary.assetCount}{entryCopy.itemCount}{summary.withTargetCount}{entryCopy.hasTarget}</span>
        <Button
          variant={summary.needsAdjustment ? 'default' : 'outline'}
          size="sm"
          className="min-h-8 gap-1 px-2 text-xs"
          onClick={handleNormalizeClick}
          disabled={summary.assetCount === 0}
        >
          <Sparkles className="h-3 w-3" />
          {summary.needsAdjustment ? entryCopy.normalize : entryCopy.rebalance}
        </Button>
      </div>

      <div className="mb-1.5 mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
        <span>{entryCopy.totalAsset}</span>
        <span className="font-mono font-semibold text-foreground">{formatTargetRatioSummary(summary.totalRatio)}</span>
      </div>
      <div aria-hidden="true" className="bg-hatch-subtle flex h-2 w-full overflow-hidden rounded-full bg-surface-strong">
        <div
          className={cn('h-full rounded-full motion-safe:transition-[width]', barColor)}
          style={{ width: `${progressBarRatio}%` }}
        />
        {overflowBarRatio > 0 ? (
          <div
            className="bg-hatch-subtle h-full shrink-0 bg-negative/30 motion-safe:transition-[width]"
            style={{ width: `${(overflowBarRatio / 1.5).toFixed(2)}%` }}
            aria-hidden="true"
          />
        ) : null}
      </div>
    </article>
  );
}

// memo 包装：父 EntryTargetRatioSummary 重渲染时，summary 引用一般稳定（来自上游 memo）+
// 父级稳定 onFocusMember / onOpenNormalize 让 props 浅比较短路未变 card。
const MemberAllocationCard = memo(MemberAllocationCardBase);
