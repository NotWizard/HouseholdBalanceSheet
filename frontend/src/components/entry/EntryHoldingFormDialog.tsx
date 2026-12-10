import { entryCopy } from '../../content/entryCopy';
import type { Dispatch, SetStateAction } from 'react';
import { memo, useRef } from 'react';

import type { CategoryNode, Member } from '../../types';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '../ui/searchable-select';
import { Select } from '../ui/select';
import { Tooltip } from '../ui/tooltip';
import { CategoryTreePicker } from './CategoryTreePicker';
import type { CategoryPickerValue } from './categoryTreePickerLogic';
import {
  normalizeAmountInput,
} from './entryPageLogic';
import type { EntryFormState } from './entryPageController';
import { formCopy } from '../../content/forms';

type EntryHoldingFormDialogProps = {
  open: boolean;
  editingTitle: string;
  editing: boolean;
  form: EntryFormState;
  error: string | null;
  members: Member[];
  assetTree: CategoryNode[];
  liabilityTree: CategoryNode[];
  currencyOptions: SearchableSelectOption[];
  submitting: boolean;
  setForm: Dispatch<SetStateAction<EntryFormState>>;
  onClose: () => void;
  onSubmit: () => void;
};

function EntryHoldingFormDialogBase({
  open,
  editingTitle,
  editing,
  form,
  error,
  members,
  assetTree,
  liabilityTree,
  currencyOptions,
  submitting,
  setForm,
  onClose,
  onSubmit,
}: EntryHoldingFormDialogProps) {
  const isAsset = form.category?.type === 'asset';
  const categoryFieldRef = useRef<HTMLDivElement>(null);
  return (
    <Dialog
      open={open}
      title={editing ? editingTitle : entryCopy.add}
      description={entryCopy.snapshotHelp}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>{entryCopy.cancel}</Button>
          <Button type="submit" form="holding-form" disabled={submitting} aria-busy={submitting}>
            {editing ? entryCopy.saveChanges : entryCopy.createItem}
          </Button>
        </>
      }
    >
      <form id="holding-form" onSubmit={(event) => { event.preventDefault(); if (!submitting) onSubmit(); }}>
      <fieldset disabled={submitting} className="grid min-w-0 gap-x-4 gap-y-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="holding-owner" className="mb-1 block text-sm font-medium text-foreground">{formCopy.selectMember}</label>
          <Select
            id="holding-owner"
            value={form.memberId}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, memberId: event.target.value }))
            }
            options={members.map((member) => ({
              label: member.name,
              value: member.id,
            }))}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="holding-name" className="mb-1 block text-sm font-medium text-foreground">{formCopy.itemName}</label>
          <Input
            id="holding-name"
            required
            value={form.name}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, name: event.target.value }))
            }
          />
        </div>
        <div ref={categoryFieldRef} className="sm:col-span-2">
          <div className="mb-1 flex items-center gap-1.5">
            <label htmlFor="holding-category" className="block text-sm font-medium text-foreground">{formCopy.category}</label>
            <Tooltip
              content={entryCopy.categoryHelp}
              label={entryCopy.categoryHelpLabel}
            />
          </div>
          <CategoryTreePicker
            id="holding-category"
            value={form.category}
            onChange={(next: CategoryPickerValue) =>
              setForm((prev) => ({
                ...prev,
                category: next,
                targetRatio: next.type === 'asset' ? prev.targetRatio : '',
              }))
            }
            assetTree={assetTree}
            liabilityTree={liabilityTree}
            onOpenChange={(open) => {
              if (!open) return;
              // 等 popover 渲染完后，把整个「分类」字段（含 label）滚到 dialog body 顶部，
              // 让用户一次性看到 trigger + tab + 面包屑 + 搜索 + 列表 的完整组件。
              requestAnimationFrame(() => {
                categoryFieldRef.current?.scrollIntoView({
                  behavior: 'auto',
                  block: 'start',
                });
              });
            }}
          />
        </div>
        <div>
          <label htmlFor="holding-currency" className="mb-1 block text-sm font-medium text-foreground">{formCopy.currency}</label>
          <SearchableSelect
            id="holding-currency"
            value={form.currency}
            onValueChange={(value) =>
              setForm((prev) => ({ ...prev, currency: value }))
            }
            options={currencyOptions}
            placeholder={entryCopy.currencySearch}
            emptyMessage={entryCopy.noCurrency}
          />
        </div>
        <div>
          <div className="mb-1 flex items-center gap-1.5">
            <label htmlFor="holding-amount" className="block text-sm font-medium text-foreground">{formCopy.amount}</label>
            <Tooltip
              content={entryCopy.amountHelp}
              label={entryCopy.amountHelpLabel}
            />
          </div>
          <Input
            id="holding-amount"
            required
            type="text"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={form.amountOriginal}
            onChange={(event) => {
              const nextValue = normalizeAmountInput(event.target.value);
              if (nextValue !== null) {
                setForm((prev) => ({ ...prev, amountOriginal: nextValue }));
              }
            }}
          />
        </div>
        {isAsset ? (
          <div className="sm:col-span-2">
            <div className="mb-1 flex items-center gap-1.5">
              <label htmlFor="holding-ratio" className="block text-sm font-medium text-foreground">
                {formCopy.allocation}
              </label>
              <Tooltip
                content={entryCopy.targetHelp}
                label={entryCopy.targetHelpLabel}
              />
            </div>
            <Input
              id="holding-ratio"
              type="number"
              step="any"
              min="0"
              max="100"
              value={form.targetRatio}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  targetRatio: event.target.value,
                }))
              }
            />
            <p className="mt-1 text-xs text-muted-foreground">{entryCopy.targetCaption}</p>
          </div>
        ) : null}
      </fieldset>
      {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
      </form>
    </Dialog>
  );
}

// memo 包装：表单内部维护 ref + 大量条件渲染，父 EntryPage 重渲染时只要 form / 树 /
// onClose / onSubmit / setForm 引用稳定就能短路。
export const EntryHoldingFormDialog = memo(EntryHoldingFormDialogBase);
