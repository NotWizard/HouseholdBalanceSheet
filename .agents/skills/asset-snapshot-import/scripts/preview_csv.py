"""用应用自带的导入预检引擎干跑一份 CSV（绝不写真实数据库）。

把实时库用 sqlite3 在线备份 API 复制到 /tmp（WAL 安全、应用运行中也一致），
再在副本上跑 ImportService.preview_csv，输出逐行动作（insert/update/invalid）与错误。

用法（仓库根目录）：
    .venv/bin/python .agents/skills/asset-snapshot-import/scripts/preview_csv.py <csv路径> [--db <sqlite路径>]
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
DESKTOP_DB = Path.home() / "Library/Application Support/HouseholdBalanceSheet/data/app.db"
DEV_DB = REPO_ROOT / "backend/data/app.db"
COPY_PATH = Path("/tmp/hbs-preview-copy.db")

sys.path.insert(0, str(REPO_ROOT / "backend"))


def resolve_db(cli_arg: str | None) -> Path:
    if cli_arg:
        return Path(cli_arg)
    for candidate in (DESKTOP_DB, DEV_DB):
        if candidate.exists():
            return candidate
    raise SystemExit(f"找不到数据库：{DESKTOP_DB} 与 {DEV_DB} 都不存在")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("csv_path")
    parser.add_argument("--db", default=None)
    args = parser.parse_args()

    csv_path = Path(args.csv_path)
    if not csv_path.exists():
        raise SystemExit(f"CSV 不存在：{csv_path}")

    db_path = resolve_db(args.db)
    print(f"# 账本副本来源：{db_path}")

    # 在线备份 API：WAL 模式下也能拿到一致的最新提交态，且不锁源库
    source = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    target = sqlite3.connect(str(COPY_PATH))
    source.backup(target)
    target.close()
    source.close()

    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    from app.services.import_service import ImportService

    engine = create_engine(f"sqlite:///{COPY_PATH}")
    with Session(engine) as session:
        preview = ImportService.preview_csv(session, csv_path.read_bytes())

    print(
        f"总行数={preview['total_rows']} 新增={preview['inserted_rows']} "
        f"更新={preview['updated_rows']} 失败={preview['failed_rows']}"
    )
    for row in preview["rows"]:
        name = row.get("name") or "—"
        error = row.get("error") or ""
        print(f"  行{row['row']}: {row['action']} | {name} | {error}")

    if preview["failed_rows"] > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
