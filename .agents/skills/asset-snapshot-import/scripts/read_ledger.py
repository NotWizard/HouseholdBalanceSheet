"""读取 HouseholdBalanceSheet 实时账本现状（只读，WAL 安全）。

用法（仓库根目录）：
    .venv/bin/python .agents/skills/asset-snapshot-import/scripts/read_ledger.py [--db <sqlite路径>]

默认依次尝试：桌面版 userData 库 → 开发库 backend/data/app.db。
输出：成员、设置（基准币/阈值）、活跃持仓（含三级分类路径）、资产分类树。
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
DESKTOP_DB = Path.home() / "Library/Application Support/HouseholdBalanceSheet/data/app.db"
DEV_DB = REPO_ROOT / "backend/data/app.db"


def resolve_db(cli_arg: str | None) -> Path:
    if cli_arg:
        return Path(cli_arg)
    for candidate in (DESKTOP_DB, DEV_DB):
        if candidate.exists():
            return candidate
    raise SystemExit(f"找不到数据库：{DESKTOP_DB} 与 {DEV_DB} 都不存在")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", default=None)
    args = parser.parse_args()

    db_path = resolve_db(args.db)
    # 只读 + WAL 安全：mode=ro（不要 immutable=1，否则读不到 WAL 里的最新提交）
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    cur = conn.cursor()

    print(f"# 数据库：{db_path}")

    print("\n## 成员")
    for row in cur.execute("SELECT id, name FROM member ORDER BY id"):
        print(f"  id={row[0]} name={row[1]!r}")

    print("\n## 设置")
    for row in cur.execute(
        "SELECT base_currency, timezone, rebalance_threshold_pct FROM settings"
    ):
        print(f"  基准币={row[0]} 时区={row[1]} 再平衡阈值={row[2]}%")

    print("\n## 活跃持仓（未删除）")
    rows = list(
        cur.execute(
            """
            SELECT h.id, m.name, h.type, h.name, c1.name, c2.name, c3.name,
                   h.currency, h.amount_original, h.target_ratio, h.updated_at
            FROM holding_item h
            JOIN member m ON m.id = h.member_id
            JOIN category c1 ON c1.id = h.category_l1_id
            JOIN category c2 ON c2.id = h.category_l2_id
            JOIN category c3 ON c3.id = h.category_l3_id
            WHERE h.is_deleted = 0
            ORDER BY m.id, h.type, h.id
            """
        )
    )
    print(f"  共 {len(rows)} 条")
    for r in rows:
        print(
            f"  [{r[0]}] {r[1]} | {r[2]} | {r[3]} | {r[4]}/{r[5]}/{r[6]} | "
            f"{r[7]} {r[8]} | target={r[9]} | {r[10]}"
        )

    print("\n## 已删除条目（参考）")
    for r in cur.execute(
        "SELECT id, name, amount_base, updated_at FROM holding_item WHERE is_deleted = 1"
    ):
        print(f"  [{r[0]}] {r[1]} base={r[2]} deleted_at={r[3]}")

    print("\n## 分类树（资产）")
    for r in cur.execute(
        """
        SELECT c1.name, c2.name, c3.name
        FROM category c1
        JOIN category c2 ON c2.parent_id = c1.id
        JOIN category c3 ON c3.parent_id = c2.id
        WHERE c1.type = 'asset'
        ORDER BY c1.sort_order, c2.sort_order, c3.sort_order
        """
    ):
        print(f"  {r[0]} / {r[1]} / {r[2]}")

    print("\n## 分类树（负债）")
    for r in cur.execute(
        """
        SELECT c1.name, c2.name, c3.name
        FROM category c1
        JOIN category c2 ON c2.parent_id = c1.id
        JOIN category c3 ON c3.parent_id = c2.id
        WHERE c1.type = 'liability'
        ORDER BY c1.sort_order, c2.sort_order, c3.sort_order
        """
    ):
        print(f"  {r[0]} / {r[1]} / {r[2]}")

    conn.close()


if __name__ == "__main__":
    sys.exit(main())
