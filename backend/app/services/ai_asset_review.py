"""Reconcile observations in their original currencies; never infer a balance from buying power."""
from collections import defaultdict
from decimal import Decimal, InvalidOperation
import re

from app.core.exceptions import AppError


def amount_of(record):
    try:
        value = Decimal(str(record.get("amount_original")))
        if value.is_finite() and value.copy_abs() < 10**14 and value.as_tuple().exponent >= -6:
            return value
    except (InvalidOperation, OverflowError):
        pass
    return None


def account(record):
    return (record.get("member_id"), str(record.get("account_label") or "").strip().casefold())


def check_selected_totals(records):
    totals = [account(r) for r in records if r.get("measurement_kind") == "account_total"]
    if not totals:
        return
    observations = [account(part) for r in records for part in r.get("_components") or [r]]
    for member, label in totals:
        if sum(mid == member and (not label or not other or label == other) for mid, other in observations) > 1:
            raise AppError(4001, "同账户总览与明细不可同时提交或导出，请选择一种口径")


def prepare_assets(records, mode, category_names):
    observations = defaultdict(list)
    for row in records:
        if row.get("measurement_kind") == "position" and row.get("source_file_id") not in (None, "notes"):
            # Only plain shares or fund units quoted in the same currency; never
            # apply a guessed option multiplier or invent a replacement value.
            qty, price, reported = (amount_of({"amount_original": row.get(k)}) for k in
                                     ("units", "unit_price", "amount_original"))
            if qty is not None and price is not None and reported is not None and qty > 0 and price > 0:
                tolerance = (qty * Decimal(1).scaleb(price.as_tuple().exponent)
                             + Decimal(1).scaleb(reported.as_tuple().exponent)) / 2
                if abs(qty * price - reported) > tolerance:
                    row["_needs_confirmation"] = True
                    row["assumptions"] = f"数量 {qty} × 原币现价 {price} 与市值 {reported} 不符，请对照原图。" + (row.get("assumptions") or "")
        security = (row.get("security_id") or "").strip().upper()
        row["security_id"] = security if re.fullmatch(r"(?:[A-Z]{2}[A-Z0-9]{9}[0-9]|[A-Z0-9._-]{1,16}:[A-Z0-9][A-Z0-9. /_-]{0,96})", security) else None
        if account(row)[1]:
            identity = row["security_id"] or (row.get("name") or "").strip().casefold()
            observations[account(row), identity, row.get("currency"), row.get("measurement_kind")].append(row)
    for repeated in observations.values():
        if len(repeated) > 1:
            for row in repeated:
                row["_needs_confirmation"] = True
                row["assumptions"] = "同账户有多次观察，不能当作独立持仓相加。" + (row.get("assumptions") or "")
    if mode == "individual":
        return records

    groups = defaultdict(list)
    for row in records:
        key = (row.get("member_id"), row.get("type"), row.get("category_l3_id"), row.get("currency"), row.get("observed_at"))
        groups[key + ((row["security_id"],) if mode == "security" else ())].append(row)
    result = []
    for group in groups.values():
        first = group[0]
        category = category_names.get(first.get("category_l3_id"))
        if (len(group) < 2 or not category or not first.get("observed_at") or not first.get("currency")
            or any(r.get("_error") or r.get("_needs_confirmation") or not account(r)[1]
                   or not r.get("name") or r.get("type") not in ("asset", "liability")
                   or r.get("measurement_kind") not in ("position", "cash")
                   or (amount_of(r) or 0) <= 0 for r in group)
            or (mode == "security" and (not first["security_id"] or len({account(r) for r in group}) != len(group)
                                       or any(r.get("measurement_kind") != "position" for r in group)))):
            result.extend(group)
            continue
        # No guessed target or first-account identity survives the rollup.
        result.append({**first, "name": category if mode == "category" else first["name"],
                       "security_id": first["security_id"] if mode == "security" else None,
                       "amount_original": str(sum(amount_of(r) for r in group)), "existing_id": None,
                       "account_label": None, "source_file_id": None, "_components": group,
                       "measurement_kind": "aggregate", "_needs_confirmation": True,
                       "evidence_text": "\n".join(f"{r['account_label']} · {r['name']}：{r['amount_original']} {r['currency']}" for r in group),
                       "assumptions": "汇总包含多笔资料，请核对组成并指定更新目标或明确新增。"})
    return result


def reconciliation_notes(records):
    groups = defaultdict(list)
    for record in records:
        for part in record.get("_components") or [record]:
            if account(part)[1]:
                groups[account(part), part.get("observed_at")].append(part)
    notes = []
    for group in groups.values():
        totals = [r for r in group if r.get("measurement_kind") == "account_total"]
        details = [r for r in group if r.get("measurement_kind") != "account_total"]
        label = group[0]["account_label"]
        if (not group[0].get("observed_at") or len(totals) != 1 or not details or any(amount_of(r) is None or r.get("_needs_confirmation")
                or r.get("_error") or r.get("assumptions") for r in group)
                or not totals[0].get("currency") or len({r.get("currency") for r in group}) != 1
                or any(r.get("measurement_kind") not in ("position", "cash") for r in details)):
            notes.append(f"{label}：缺少可比的同币种总额或完整明细，无法核对差额。")
        else:
            net = sum(-abs(amount_of(r)) if r.get("type") == "liability" else amount_of(r) for r in details)
            total = amount_of(totals[0])
            notes.append(f"{label}：账户总额 {total} − 可见明细净额 {net} = {total-net} {totals[0]['currency']}（仅核对，不补差入账）。")
    return notes
