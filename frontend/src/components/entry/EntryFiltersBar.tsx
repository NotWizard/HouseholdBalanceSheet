import { entryCopy } from '../../content/entryCopy';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { formCopy } from '../../content/forms';

type EntryFiltersBarProps = {
  keyword: string;
  memberFilter: string;
  typeFilter: 'all' | 'asset' | 'liability';
  memberOptions: Array<{ label: string; value: string | number }>;
  filteredCount: number;
  selectedCount: number;
  hasAnyHoldings: boolean;
  bulkDeletePending: boolean;
  onKeywordChange: (value: string) => void;
  onMemberFilterChange: (value: string) => void;
  onTypeFilterChange: (value: 'all' | 'asset' | 'liability') => void;
  onOpenMemberDeleteDialog: () => void;
  onOpenSelectedDeleteDialog: () => void;
};

export function EntryFiltersBar({
  keyword,
  memberFilter,
  typeFilter,
  memberOptions,
  filteredCount,
  selectedCount,
  hasAnyHoldings,
  bulkDeletePending,
  onKeywordChange,
  onMemberFilterChange,
  onTypeFilterChange,
  onOpenMemberDeleteDialog,
  onOpenSelectedDeleteDialog,
}: EntryFiltersBarProps) {
  return (
    <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
      <div className="grid gap-3 md:grid-cols-3 xl:flex-1">
        <div>
          <label htmlFor="entry-keyword" className="mb-1 block text-sm text-muted-foreground">{formCopy.searchName}</label>
          <Input id="entry-keyword" placeholder={entryCopy.searchPlaceholder} value={keyword} onChange={(event) => onKeywordChange(event.target.value)} />
        </div>
        <div>
          <label htmlFor="entry-member" className="mb-1 block text-sm text-muted-foreground">{formCopy.filterMember}</label>
          <Select id="entry-member" value={memberFilter} onChange={(event) => onMemberFilterChange(event.target.value)} options={memberOptions} />
        </div>
        <div>
          <label htmlFor="entry-type" className="mb-1 block text-sm text-muted-foreground">{formCopy.filterType}</label>
          <Select
            id="entry-type"
            value={typeFilter}
            onChange={(event) => onTypeFilterChange(event.target.value as 'all' | 'asset' | 'liability')}
            options={[
              { label: entryCopy.allTypes, value: 'all' },
              { label: entryCopy.asset, value: 'asset' },
              { label: entryCopy.liability, value: 'liability' },
            ]}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 xl:justify-end">
        <div className="inline-flex h-10 items-center rounded-lg border bg-secondary/25 px-3 text-sm text-muted-foreground">{entryCopy.filteredPrefix}{filteredCount}{entryCopy.selectedSuffix}{selectedCount}{entryCopy.countUnit}</div>
        <Button variant="outline" onClick={onOpenMemberDeleteDialog} disabled={!hasAnyHoldings || bulkDeletePending}>{entryCopy.deleteByMember}</Button>
        <Button variant="destructive" onClick={onOpenSelectedDeleteDialog} disabled={selectedCount === 0 || bulkDeletePending}>{entryCopy.deleteSelected}</Button>
      </div>
    </div>
  );
}
