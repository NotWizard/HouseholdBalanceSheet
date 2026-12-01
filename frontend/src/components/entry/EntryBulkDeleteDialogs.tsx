import { entryCopy } from '../../content/entryCopy';
import { formatCurrency } from '../../utils/format';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Select } from '../ui/select';
import type { Holding } from '../../types';
import type { BulkDeleteSummary } from './entryPageLogic';

type EntryBulkDeleteDialogsProps = {
  selectedDeleteOpen: boolean;
  memberDeleteOpen: boolean;
  bulkDeleteError: string | null;
  selectedSummary: BulkDeleteSummary;
  memberDeleteId: string;
  memberDeleteOptions: Array<{ label: string; value: number }>;
  memberDeleteSummary: BulkDeleteSummary;
  baseCurrency: string;
  pending: boolean;
  onCloseSelectedDelete: () => void;
  onCloseMemberDelete: () => void;
  onMemberDeleteIdChange: (value: string) => void;
  onSubmitDeleteSelected: () => void;
  onSubmitDeleteByMember: () => void;
  // 单个删除的二次确认：目标为 null 时弹窗关闭
  singleDeleteTarget: Holding | null;
  singleDeletePending: boolean;
  onCloseSingleDelete: () => void;
  onSubmitSingleDelete: () => void;
};

export function EntryBulkDeleteDialogs({
  selectedDeleteOpen,
  memberDeleteOpen,
  bulkDeleteError,
  selectedSummary,
  memberDeleteId,
  memberDeleteOptions,
  memberDeleteSummary,
  baseCurrency,
  pending,
  onCloseSelectedDelete,
  onCloseMemberDelete,
  onMemberDeleteIdChange,
  onSubmitDeleteSelected,
  onSubmitDeleteByMember,
  singleDeleteTarget,
  singleDeletePending,
  onCloseSingleDelete,
  onSubmitSingleDelete,
}: EntryBulkDeleteDialogsProps) {
  return (
    <>
      <Dialog
        open={singleDeleteTarget != null}
        title={entryCopy.deleteTitle}
        description={entryCopy.deleteDescription}
        onClose={onCloseSingleDelete}
        footer={
          <>
            <Button variant="outline" onClick={onCloseSingleDelete}>{entryCopy.cancel}</Button>
            <Button
              variant="destructive"
              onClick={onSubmitSingleDelete}
              disabled={singleDeletePending}
            >
              {singleDeletePending ? entryCopy.deleting : entryCopy.confirmDelete}
            </Button>
          </>
        }
      >
        {singleDeleteTarget ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge
                variant={
                  singleDeleteTarget.type === 'asset' ? 'default' : 'secondary'
                }
              >
                {singleDeleteTarget.type === 'asset' ? entryCopy.asset : entryCopy.liability}
              </Badge>
              <span className="font-medium">{singleDeleteTarget.name}</span>
              <span className="text-muted-foreground">
                {formatCurrency(
                  singleDeleteTarget.amount_original,
                  singleDeleteTarget.currency
                )}
              </span>
            </div>
            <div className="rounded-lg border border-negative/30 bg-negative-tint/70 p-3 text-sm text-negative">{entryCopy.singleDeleteWarning}</div>
          </div>
        ) : null}
      </Dialog>
      <Dialog
        open={selectedDeleteOpen}
        title={entryCopy.deleteSelectedTitle}
        description={entryCopy.deleteDescription}
        onClose={onCloseSelectedDelete}
        footer={
          <>
            <Button variant="outline" onClick={onCloseSelectedDelete}>{entryCopy.cancel}</Button>
            <Button
              variant="destructive"
              onClick={onSubmitDeleteSelected}
              disabled={pending || selectedSummary.count === 0}
            >
              {pending ? entryCopy.deleting : entryCopy.deleteSelectedCount(selectedSummary.count)}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <SummaryCards
            summary={selectedSummary}
            baseCurrency={baseCurrency}
            countLabel={entryCopy.selectedItems}
          />
          <div className="rounded-lg border border-negative/30 bg-negative-tint/70 p-3 text-sm text-negative">{entryCopy.selectedDeleteWarning}</div>
          {selectedSummary.previewNames.length > 0 ? (
            <div className="text-sm text-muted-foreground">{entryCopy.exampleItems}{selectedSummary.previewNames.join('、')}
            </div>
          ) : null}
          {bulkDeleteError ? (
            <p className="text-sm text-negative">{bulkDeleteError}</p>
          ) : null}
        </div>
      </Dialog>

      <Dialog
        open={memberDeleteOpen}
        title={entryCopy.memberDeleteTitle}
        description={entryCopy.memberDeleteDescription}
        onClose={onCloseMemberDelete}
        footer={
          <>
            <Button variant="outline" onClick={onCloseMemberDelete}>{entryCopy.cancel}</Button>
            <Button
              variant="destructive"
              onClick={onSubmitDeleteByMember}
              disabled={pending || memberDeleteSummary.count === 0}
            >
              {pending ? entryCopy.deleting : entryCopy.deleteMemberItems}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label htmlFor="delete-by-member" className="mb-1 block text-sm text-muted-foreground">{entryCopy.member}</label>
            <Select
              id="delete-by-member"
              value={memberDeleteId}
              onChange={(event) => onMemberDeleteIdChange(event.target.value)}
              options={memberDeleteOptions}
            />
          </div>
          <SummaryCards
            summary={memberDeleteSummary}
            baseCurrency={baseCurrency}
            countLabel={entryCopy.pendingDeleteItems}
          />
          <div className="rounded-lg border border-negative/30 bg-negative-tint/70 p-3 text-sm text-negative">{entryCopy.memberDeleteWarning}</div>
          {memberDeleteSummary.previewNames.length > 0 ? (
            <div className="text-sm text-muted-foreground">{entryCopy.exampleItems}{memberDeleteSummary.previewNames.join('、')}
            </div>
          ) : null}
          {bulkDeleteError ? (
            <p className="text-sm text-negative">{bulkDeleteError}</p>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}

function SummaryCards({
  summary,
  baseCurrency,
  countLabel,
}: {
  summary: BulkDeleteSummary;
  baseCurrency: string;
  countLabel: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-lg border bg-secondary/20 p-3">
        <div className="text-xs text-muted-foreground">{countLabel}</div>
        <div className="mt-1 text-lg font-semibold">{summary.count}</div>
      </div>
      <div className="rounded-lg border bg-secondary/20 p-3">
        <div className="text-xs text-muted-foreground">{entryCopy.kindPair}</div>
        <div className="mt-1 text-lg font-semibold">
          {summary.assetCount} / {summary.liabilityCount}
        </div>
      </div>
      <div className="rounded-lg border bg-secondary/20 p-3">
        <div className="text-xs text-muted-foreground">{entryCopy.baseAmount}</div>
        <div className="mt-1 text-lg font-semibold">
          {formatCurrency(summary.totalBase, baseCurrency)}
        </div>
      </div>
    </div>
  );
}
