import { entryCopy } from '../../content/entryCopy.ts';
import type { HoldingPayload } from '../../services/holdings';
import type { Holding } from '../../types';
import type { CategoryPickerValue } from './categoryTreePickerLogic';

export type EntryFormState = {
  memberId: string;
  name: string;
  category: CategoryPickerValue | null;
  currency: string;
  amountOriginal: string;
  targetRatio: string;
};

export type EntryFormValidationResult =
  | {
      error: string;
      category: null;
    }
  | {
      error: null;
      category: CategoryPickerValue;
    };

type MemberLike = {
  id: number;
};

export const INITIAL_ENTRY_FORM: EntryFormState = {
  memberId: '',
  name: '',
  category: null,
  currency: '',
  amountOriginal: '',
  targetRatio: '',
};

export function hasValidTwoDecimalAmount(value: string): boolean {
  return /^\d+(?:\.\d{1,2})?$/.test(value) && Number(value) > 0;
}

export function buildCreateEntryForm(members: MemberLike[]): EntryFormState {
  return {
    ...INITIAL_ENTRY_FORM,
    memberId: String(members[0]?.id ?? ''),
  };
}

export function buildEditEntryForm(row: Holding): EntryFormState {
  return {
    memberId: String(row.member_id),
    name: row.name,
    category: {
      type: row.type,
      l1Id: row.category_l1_id,
      l2Id: row.category_l2_id,
      l3Id: row.category_l3_id,
    },
    currency: row.currency,
    amountOriginal: String(row.amount_original),
    targetRatio: row.target_ratio == null ? '' : String(row.target_ratio),
  };
}

export function resolveDefaultMemberDeleteId(options: {
  memberFilter: string;
  members: MemberLike[];
  holdings: Holding[];
}): string {
  const { memberFilter, members, holdings } = options;
  if (memberFilter !== 'all') {
    return memberFilter;
  }

  const firstMemberWithHoldings = members.find((member) =>
    holdings.some((row) => row.member_id === member.id)
  );

  return String(firstMemberWithHoldings?.id ?? members[0]?.id ?? '');
}

export function validateEntryForm(form: EntryFormState): EntryFormValidationResult {
  if (!form.memberId) {
    return { error: entryCopy.chooseMember, category: null };
  }
  if (!form.name.trim()) {
    return { error: entryCopy.missingName, category: null };
  }
  if (!form.category) {
    return { error: entryCopy.chooseCategory, category: null };
  }
  if (!form.currency.trim()) {
    return { error: entryCopy.missingCurrency, category: null };
  }
  if (!form.amountOriginal) {
    return { error: entryCopy.missingAmount, category: null };
  }
  if (!hasValidTwoDecimalAmount(form.amountOriginal)) {
    return { error: entryCopy.invalidAmount, category: null };
  }
  // 资产期望占比：留空合法（不参与再平衡，与表单提示文案一致）；
  // 非空才校验为 0–100 的有效数字（顺带拦住 'abc' 这类 NaN 穿透）。
  const rawTargetRatio = form.targetRatio.trim();
  if (form.category.type === 'asset' && rawTargetRatio !== '') {
    const ratio = Number(rawTargetRatio);
    if (!Number.isFinite(ratio) || ratio < 0 || ratio > 100) {
      return { error: entryCopy.invalidRatio, category: null };
    }
  }

  return {
    error: null,
    category: form.category,
  };
}

export function buildHoldingPayload(
  form: EntryFormState,
  category: CategoryPickerValue
): HoldingPayload {
  return {
    member_id: Number(form.memberId),
    type: category.type,
    name: form.name.trim(),
    category_l1_id: category.l1Id,
    category_l2_id: category.l2Id,
    category_l3_id: category.l3Id,
    currency: form.currency.trim().toUpperCase(),
    amount_original: form.amountOriginal,
    // 资产留空 → null（不参与再平衡）；负债永远为 null
    target_ratio:
      category.type === 'asset' && form.targetRatio.trim() !== ''
        ? form.targetRatio.trim()
        : null,
  };
}
