import { Search } from 'lucide-react';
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
    <div className="ledger-well mb-4 flex flex-col gap-3 p-3 xl:flex-row xl:items-end xl:justify-between">
      <div className="grid gap-3 min-[940px]:grid-cols-3 xl:flex-1">
        <div>
          <label htmlFor="entry-keyword" className="mb-1.5 block text-xs font-semibold text-muted-foreground">{formCopy.searchName}</label>
          <div className="relative">
            <Search aria-hidden="true" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input id="entry-keyword" className="pl-9" placeholder={entryCopy.searchPlaceholder} value={keyword} onChange={(event) => onKeywordChange(event.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="entry-member" className="mb-1.5 block text-xs font-semibold text-muted-foreground">{formCopy.filterMember}</label>
          <Select id="entry-member" value={memberFilter} onChange={(event) => onMemberFilterChange(event.target.value)} options={memberOptions} />
        </div>
        <div>
          <label htmlFor="entry-type" className="mb-1.5 block text-xs font-semibold text-muted-foreground">{formCopy.filterType}</label>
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
        <div className="inline-flex min-h-10 items-center rounded-xl border border-border/70 bg-card px-3 text-xs text-muted-foreground">{entryCopy.filteredPrefix}{filteredCount}{entryCopy.selectedSuffix}{selectedCount}{entryCopy.countUnit}</div>
        <Button variant="outline" onClick={onOpenMemberDeleteDialog} disabled={!hasAnyHoldings || bulkDeletePending}>{entryCopy.deleteByMember}</Button>
        <Button variant="destructive" onClick={onOpenSelectedDeleteDialog} disabled={selectedCount === 0 || bulkDeletePending}>{entryCopy.deleteSelected}</Button>
      </div>
    </div>
  );
}
