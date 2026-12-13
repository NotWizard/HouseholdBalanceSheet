import hashlib
import logging
import shutil
import sqlite3
import tempfile
import zipfile
from collections.abc import Callable, Iterable, Iterator
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any, BinaryIO
from uuid import UUID, uuid4

from sqlalchemy import delete
from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.orm import undefer

from app.core.clock import format_utc_iso_z
from app.core.clock import normalize_utc_naive
from app.core.clock import utc_now_naive
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.utils.serialization import dumps as _json_dumps
from app.utils.serialization import dumps_bytes as _json_dumps_bytes
from app.utils.serialization import loads as _json_loads

logger = logging.getLogger(__name__)
from app.models.category import Category
from app.models.daily_total import DailyTotal
from app.models.holding_item import HoldingItem
from app.models.import_log import ImportLog
from app.models.member import Member
from app.models.settings import SettingsModel
from app.models.snapshot_daily import SnapshotDaily
from app.models.snapshot_event import SnapshotEvent
from app.models.cashflow import CashflowCategory, CashflowItem
from app.models.ai_import import AIProvider, ImportBatch, ImportChange
from app.schemas.cashflow import CashflowPayload
from app.schemas.ai import ProviderPayload
from app.services.cashflow_service import serialize_item
from app.services.ai_service import validate_url
from app.services.common import get_default_family
from app.services.settings_service import DEFAULT_FX_PROVIDER

PACKAGE_TYPE = "ham_migration"
SCHEMA_VERSION = 2
DOMAIN_SPECS = [
    ("family", "family.json", "json"),
    ("settings", "settings.json", "json"),
    ("members", "members.json", "json"),
    ("holdings", "holdings.ndjson", "ndjson"),
    ("daily_snapshots", "daily_snapshots.ndjson", "ndjson"),
    ("cashflow_categories", "cashflow_categories.json", "json"),
    ("cashflow_items", "cashflow_items.ndjson", "ndjson"),
    ("import_audit", "import_audit.ndjson", "ndjson"),
    ("ai_settings", "ai_settings.json", "json"),
]
NDJSON_DOMAINS = {"holdings", "daily_snapshots"}


class MigrationService:
    @staticmethod
    def export_package(session: Session, include_ai_settings: bool = False) -> tuple[str, str, str]:
        family = get_default_family(session)
        settings = session.scalar(
            select(SettingsModel).where(SettingsModel.family_id == family.id).limit(1)
        )
        members = list(
            session.scalars(
                select(Member)
                .where(Member.family_id == family.id)
                .order_by(Member.id.asc())
            )
        )
        holdings_rows = list(
            session.scalars(
                select(HoldingItem)
                .where(HoldingItem.family_id == family.id, HoldingItem.is_deleted.is_(False))
                .order_by(HoldingItem.id.asc())
            )
        )
        snapshot_rows = session.scalars(
            select(SnapshotDaily)
            .options(undefer(SnapshotDaily.payload_json))
            .where(SnapshotDaily.family_id == family.id)
            .order_by(SnapshotDaily.snapshot_date.asc())
        )

        export_dir = Path(tempfile.mkdtemp(prefix="ham-migration-export-"))

        try:
            # 一次 IN(...) 预取 holdings 用到的所有 category，替代原 lazy
            # session.get(Category, id) per holding 的 N+1 三连查（每条 holding
            # 三段分类 = 3 次单查）。300 条 holding = 900 次单查压成 1 次 IN。
            needed_cids: set[int] = set()
            for row in holdings_rows:
                needed_cids.add(row.category_l1_id)
                needed_cids.add(row.category_l2_id)
                needed_cids.add(row.category_l3_id)
            category_name_by_id: dict[int, str] = {}
            if needed_cids:
                for cat in session.scalars(
                    select(Category).where(Category.id.in_(needed_cids))
                ):
                    category_name_by_id[cat.id] = cat.name

            def category_name(category_id: int) -> str:
                name = category_name_by_id.get(category_id)
                if name is None:
                    raise AppError(4002, f"分类不存在: {category_id}")
                return name

            file_paths: dict[str, Path] = {
                "family.json": export_dir / "family.json",
                "settings.json": export_dir / "settings.json",
                "members.json": export_dir / "members.json",
                "holdings.ndjson": export_dir / "holdings.ndjson",
                "daily_snapshots.ndjson": export_dir / "daily_snapshots.ndjson",
            }

            _write_json_file(
                file_paths["family.json"],
                {
                    "name": family.name,
                    "created_at": format_utc_iso_z(family.created_at),
                    "updated_at": format_utc_iso_z(family.updated_at),
                },
            )
            _write_json_file(
                file_paths["settings.json"],
                {
                    "base_currency": settings.base_currency if settings else "CNY",
                    "timezone": settings.timezone if settings else "Asia/Shanghai",
                    "rebalance_threshold_pct": (
                        settings.rebalance_threshold_pct if settings else 5.0
                    ),
                },
            )
            _write_json_file(
                file_paths["members.json"],
                [
                    {
                        "id": member.id,
                        "name": member.name,
                        "created_at": format_utc_iso_z(member.created_at),
                        "updated_at": format_utc_iso_z(member.updated_at),
                    }
                    for member in members
                ],
            )

            holdings_count = _write_ndjson_file(
                file_paths["holdings.ndjson"],
                (
                    {
                        "id": row.id,
                        "member_id": row.member_id,
                        "type": row.type,
                        "name": row.name,
                        "currency": row.currency,
                        "amount_original": str(row.amount_original),
                        "amount_base": str(row.amount_base),
                        "target_ratio": (
                            str(row.target_ratio) if row.target_ratio is not None else None
                        ),
                        "source": row.source,
                        "is_deleted": bool(row.is_deleted),
                        "created_at": format_utc_iso_z(row.created_at),
                        "updated_at": format_utc_iso_z(row.updated_at),
                        "category_l1_name": category_name(row.category_l1_id),
                        "category_l2_name": category_name(row.category_l2_id),
                        "category_l3_name": category_name(row.category_l3_id),
                    }
                    for row in holdings_rows
                ),
            )
            snapshots_count = _write_ndjson_file(
                file_paths["daily_snapshots.ndjson"],
                (
                    {
                        "snapshot_date": row.snapshot_date.isoformat(),
                        "created_at": format_utc_iso_z(row.created_at),
                        "payload": _json_loads(row.payload_json),
                    }
                    for row in snapshot_rows
                ),
            )

            domain_metadata = {
                "family": {
                    "file": "family.json",
                    "format": "json",
                    "row_count": 1,
                    "checksum": _file_checksum(file_paths["family.json"]),
                },
                "settings": {
                    "file": "settings.json",
                    "format": "json",
                    "row_count": 1,
                    "checksum": _file_checksum(file_paths["settings.json"]),
                },
                "members": {
                    "file": "members.json",
                    "format": "json",
                    "row_count": len(members),
                    "checksum": _file_checksum(file_paths["members.json"]),
                },
                "holdings": {
                    "file": "holdings.ndjson",
                    "format": "ndjson",
                    "row_count": holdings_count,
                    "checksum": _file_checksum(file_paths["holdings.ndjson"]),
                },
                "daily_snapshots": {
                    "file": "daily_snapshots.ndjson",
                    "format": "ndjson",
                    "row_count": snapshots_count,
                    "checksum": _file_checksum(file_paths["daily_snapshots.ndjson"]),
                },
            }

            export_batches = list(session.scalars(select(ImportBatch).where(ImportBatch.family_id == family.id)))
            changes_by_batch: dict[str, list[dict]] = {}
            if export_batches:
                batch_ids = [b.id for b in export_batches]
                for change in session.scalars(select(ImportChange).where(ImportChange.batch_id.in_(batch_ids))):
                    changes_by_batch.setdefault(change.batch_id, []).append(
                        {"domain": change.domain, "entity_id": change.entity_id, "before": change.before, "after": change.after, "evidence": change.evidence}
                    )
            extra_data = {
                "cashflow_categories": [{"id": row.id, "direction": row.direction, "name": row.name, "active": row.active}
                                        for row in session.scalars(select(CashflowCategory).where(CashflowCategory.family_id == family.id))],
                "cashflow_items": (serialize_item(row) for row in session.scalars(select(CashflowItem).where(CashflowItem.family_id == family.id))),
                "ai_settings": [{key: getattr(row, key) for key in ProviderPayload.model_fields}
                                for row in session.scalars(select(AIProvider).where(AIProvider.family_id == family.id))] if include_ai_settings else [],
                "import_audit": ({"batch": {key: getattr(row, key) for key in ("id", "domain", "source", "status", "filename", "revision", "records", "preview", "result", "error", "idempotency_key", "created_at", "updated_at")},
                                  "changes": changes_by_batch.get(row.id, [])}
                                 for row in export_batches),
            }
            for domain_name, file_name, file_format in DOMAIN_SPECS[5:]:
                path = export_dir / file_name
                file_paths[file_name] = path
                if file_format == "json":
                    _write_json_file(path, extra_data[domain_name])
                    count = len(extra_data[domain_name])
                else:
                    count = _write_ndjson_file(path, extra_data[domain_name])
                domain_metadata[domain_name] = {"file": file_name, "format": file_format, "row_count": count, "checksum": _file_checksum(path)}

            manifest = {
                "package_type": PACKAGE_TYPE,
                "schema_version": SCHEMA_VERSION,
                "minimum_supported_version": SCHEMA_VERSION,
                "exported_at": format_utc_iso_z(),
                "domains": [
                    {
                        "name": domain_name,
                        "file": domain_metadata[domain_name]["file"],
                        "format": domain_metadata[domain_name]["format"],
                        "row_count": domain_metadata[domain_name]["row_count"],
                        "checksum": domain_metadata[domain_name]["checksum"],
                    }
                    for domain_name, _, _ in DOMAIN_SPECS
                ],
            }
            _write_json_file(export_dir / "manifest.json", manifest)

            filename = f"ham-migration-{utc_now_naive().strftime('%Y-%m-%dT%H-%M-%S')}.zip"
            archive_path = export_dir / filename
            with zipfile.ZipFile(archive_path, "w", zipfile.ZIP_DEFLATED) as archive:
                for file_path in sorted(export_dir.iterdir()):
                    if file_path.name == filename:
                        continue
                    archive.write(file_path, arcname=file_path.name)

            return filename, str(archive_path), str(export_dir)
        except Exception:
            shutil.rmtree(export_dir, ignore_errors=True)
            raise

    @staticmethod
    def import_package(session: Session, file_obj: BinaryIO, filename: str) -> dict[str, Any]:
        import_dir = Path(tempfile.mkdtemp(prefix="ham-migration-import-"))
        archive_path = import_dir / (Path(filename).name or "migration.zip")
        # 在删除并重建之前先做 SQLite 文件级备份，作为最后一道安全网。
        # 即使 _restore_package 内部部分失败而事务回滚不彻底，用户仍可从这份备份手动恢复。
        backup_file = _create_sqlite_backup_before_import()

        try:
            if hasattr(file_obj, "seek"):
                file_obj.seek(0)
            with archive_path.open("wb") as target:
                shutil.copyfileobj(file_obj, target, length=1024 * 1024)

            package = _load_package(archive_path, filename)
            _validate_package(session, package)

            try:
                return _restore_package(session, package)
            except AppError:
                session.rollback()
                raise
            except Exception as exc:  # noqa: BLE001
                session.rollback()
                raise AppError(4002, f"迁移包导入失败: {exc}") from exc
        finally:
            shutil.rmtree(import_dir, ignore_errors=True)
            if backup_file is not None:
                logger.info("migration import: SQLite 备份已保留于 %s", backup_file)


def _create_sqlite_backup_before_import() -> Path | None:
    """在迁移导入开始前对 SQLite 数据库文件做 best-effort 备份。

    返回备份文件路径；非 SQLite / 备份失败则返回 None（不抛错以免中断主流程）。
    备份默认放在 `Settings.storage_dir/backups/migration-<UTC>.db`，由用户自行清理。
    """
    settings = get_settings()
    db_url = settings.database_url
    if not db_url.startswith("sqlite"):
        return None

    try:
        # sqlite:///./relative/path  或  sqlite:////absolute/path
        path_part = db_url.split("sqlite://", 1)[1]
        if path_part.startswith("/"):
            db_path = Path(path_part[1:]) if path_part.startswith("/./") else Path(path_part)
        else:
            db_path = Path(path_part.lstrip("/"))
        if not db_path.exists():
            return None

        backups_dir = Path(settings.storage_dir) / "backups"
        backups_dir.mkdir(parents=True, exist_ok=True)
        timestamp = utc_now_naive().strftime("%Y-%m-%dT%H-%M-%S")
        backup_path = backups_dir / f"migration-{timestamp}.db"
        # 用 sqlite3 在线备份 API 而不是 shutil.copy2：WAL 模式下最近提交可能仍在
        # app.db-wal 中未 checkpoint，直接 copy 主文件会缺最新事务，复制途中遇到
        # 写入还会得到 torn copy。online backup 读到的是一致的最新已提交状态。
        try:
            source = sqlite3.connect(str(db_path))
            try:
                target = sqlite3.connect(str(backup_path))
                try:
                    source.backup(target)
                finally:
                    target.close()
            finally:
                source.close()
        except Exception:
            backup_path.unlink(missing_ok=True)
            raise
        return backup_path
    except Exception as exc:  # noqa: BLE001
        logger.warning("migration import: 创建 SQLite 备份失败：%s", exc, exc_info=True)
        return None


_MAX_MANIFEST_BYTES = 1 * 1024 * 1024  # 1MB
_MAX_ENTRY_BYTES = 256 * 1024 * 1024  # 256MB / 单条目（NDJSON 也覆盖）
_MAX_TOTAL_UNCOMPRESSED_BYTES = 512 * 1024 * 1024  # 512MB / 包总解压量
_MAX_COMPRESSION_RATIO = 200  # 单条压缩比超过 200 视为 zip-bomb


def _read_archive_entry_safe(archive: zipfile.ZipFile, name: str, max_bytes: int) -> bytes:
    """带上限的 zip entry 读取：超过 max_bytes 直接拒绝（防 zip-bomb）。"""
    info = archive.getinfo(name)
    declared = info.file_size  # 解压后大小（zip header 声明）
    compressed = info.compress_size or 1
    if declared > max_bytes:
        raise AppError(
            4002,
            f"迁移包条目 {name} 解压后大小 {declared}B 超出限制 {max_bytes}B",
        )
    if declared / max(compressed, 1) > _MAX_COMPRESSION_RATIO:
        raise AppError(
            4002,
            f"迁移包条目 {name} 压缩比异常（{declared}/{compressed}），疑似 zip-bomb",
        )
    with archive.open(name) as fh:
        # 实际限读 max_bytes+1，越界即拒
        data = fh.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise AppError(4002, f"迁移包条目 {name} 实际读取超过限制 {max_bytes}B")
    return data


def _load_package(archive_path: Path, filename: str) -> dict[str, Any]:
    if not archive_path.exists() or archive_path.stat().st_size == 0:
        raise AppError(4001, "迁移包内容为空")
    if not filename.lower().endswith(".zip"):
        raise AppError(4001, "迁移包必须是 zip 文件")

    try:
        with zipfile.ZipFile(archive_path) as archive:
            # 拒绝总解压量超限的整个包（cumulative 防御）
            total_uncompressed = sum(info.file_size for info in archive.infolist())
            if total_uncompressed > _MAX_TOTAL_UNCOMPRESSED_BYTES:
                raise AppError(
                    4002,
                    f"迁移包总解压大小 {total_uncompressed}B 超过限制 "
                    f"{_MAX_TOTAL_UNCOMPRESSED_BYTES}B，疑似 zip-bomb",
                )

            names = set(archive.namelist())
            if "manifest.json" not in names:
                raise AppError(4002, "迁移包缺少 manifest.json")

            manifest_bytes = _read_archive_entry_safe(archive, "manifest.json", _MAX_MANIFEST_BYTES)
            manifest = _json_loads(manifest_bytes)
            if manifest.get("package_type") != PACKAGE_TYPE:
                raise AppError(4002, "迁移包类型不受支持")
            if manifest.get("schema_version") not in (1, SCHEMA_VERSION):
                raise AppError(4002, "迁移包版本不受支持")

            domain_entries = {domain["name"]: domain for domain in manifest.get("domains", [])}
            package: dict[str, Any] = {
                "manifest": manifest,
                "archive_path": str(archive_path),
                "domain_entries": domain_entries,
            }

            for domain_name, file_name, expected_format in DOMAIN_SPECS:
                if manifest["schema_version"] == 1 and domain_name in {"cashflow_categories", "cashflow_items", "import_audit", "ai_settings"}:
                    package[domain_name] = []
                    continue
                if file_name not in names:
                    raise AppError(4002, f"迁移包缺少文件: {file_name}")
                domain = domain_entries.get(domain_name)
                if domain is None:
                    raise AppError(4002, f"迁移包缺少域定义: {domain_name}")
                if domain.get("file") != file_name or domain.get("format") != expected_format:
                    raise AppError(4002, f"迁移包域定义不正确: {domain_name}")

                if expected_format == "json":
                    payload_bytes = _read_archive_entry_safe(archive, file_name, _MAX_ENTRY_BYTES)
                    if domain.get("checksum") != _bytes_checksum(payload_bytes):
                        raise AppError(4002, f"迁移包校验失败: {domain_name}")
                    payload = _json_loads(payload_bytes)
                    row_count = 1 if domain_name in {"family", "settings"} else len(payload)
                    if row_count != domain.get("row_count"):
                        raise AppError(4002, f"迁移包行数不匹配: {domain_name}")
                    package[domain_name] = payload
                else:
                    row_count, checksum = _ndjson_stats_from_archive(archive_path, file_name)
                    if domain.get("checksum") != checksum:
                        raise AppError(4002, f"迁移包校验失败: {domain_name}")
                    if row_count != domain.get("row_count"):
                        raise AppError(4002, f"迁移包行数不匹配: {domain_name}")

            return package
    except zipfile.BadZipFile as exc:
        raise AppError(4001, "迁移包格式不正确") from exc


def _validate_package(session: Session, package: dict[str, Any]) -> None:
    family = package["family"]
    if not str(family.get("name", "")).strip():
        raise AppError(4002, "家庭名称不能为空")
    _parse_datetime(family.get("created_at"))
    _parse_datetime(family.get("updated_at"))

    settings = package["settings"]
    if not str(settings.get("base_currency", "")).strip():
        raise AppError(4002, "基准币种不能为空")
    if not str(settings.get("timezone", "")).strip():
        raise AppError(4002, "时区不能为空")
    threshold = float(settings.get("rebalance_threshold_pct"))
    if threshold <= 0 or threshold >= 100:
        raise AppError(4002, "再平衡阈值应在 0 到 100 之间")

    members = package["members"]
    if not isinstance(members, list):
        raise AppError(4002, "成员数据格式不正确")
    member_ids: set[int] = set()
    for member in members:
        member_id = int(member["id"])
        if member_id in member_ids:
            raise AppError(4002, "成员 ID 不能重复")
        member_ids.add(member_id)
        if not str(member.get("name", "")).strip():
            raise AppError(4002, "成员名称不能为空")
        _parse_datetime(member.get("created_at"))
        _parse_datetime(member.get("updated_at"))

    holding_ids: set[int] = set()
    cashflow_categories = {int(row["id"]): row for row in package.get("cashflow_categories", [])}
    if len(cashflow_categories) != len(package.get("cashflow_categories", [])):
        raise AppError(4002, "收支分类ID重复")
    names = set()
    for category in cashflow_categories.values():
        key = (category.get("direction"), str(category.get("name", "")).strip())
        if key[0] not in ("income", "expense") or not key[1] or key in names:
            raise AppError(4002, "收支分类名称/方向不合法或重复")
        names.add(key)
    if package["manifest"]["schema_version"] == 2:
        cashflow_ids = set()
        for row in _iter_ndjson_records(Path(package["archive_path"]), "cashflow_items.ndjson"):
            try:
                payload = CashflowPayload.model_validate({key: value for key, value in row.items() if key in CashflowPayload.model_fields})
                if payload.member_id not in member_ids or payload.category_id not in cashflow_categories:
                    raise ValueError("收支条目引用不存在的成员或分类")
                if cashflow_categories[payload.category_id]["direction"] != payload.direction or int(row["id"]) in cashflow_ids:
                    raise ValueError("收支方向不匹配或ID重复")
                cashflow_ids.add(int(row["id"]))
            except (ValueError, KeyError, TypeError) as error:
                raise AppError(4002, "迁移包收支项目校验失败") from error
        for config in package.get("ai_settings", []):
            try:
                payload = ProviderPayload.model_validate(config)
                validate_url(payload.base_url, payload.allow_local_http)
                native = {"gemini":"gemini","anthropic":"anthropic"}.get(payload.provider)
                if (native and payload.protocol != native) or (not native and payload.protocol not in ("responses","chat")):
                    raise ValueError("provider protocol")
            except (ValueError, AppError) as error:
                raise AppError(4002, "迁移包AI配置校验失败") from error
        audit_ids = set()
        for audit in _iter_ndjson_records(Path(package["archive_path"]), "import_audit.ndjson"):
            try:
                batch = audit["batch"]
                identifier = str(UUID(batch["id"]))
                if identifier in audit_ids or batch["domain"] not in ("assets", "cashflow") or batch["source"] not in ("ai", "csv", "manual", "agent"):
                    raise ValueError("audit")
                if not isinstance(batch["records"], list) or len(batch["records"]) > 5000 or not all(isinstance(row,dict) for row in batch["records"]) or not isinstance(audit["changes"], list):
                    raise ValueError("audit")
                if type(batch.get("revision",1)) is not int or batch.get("revision",1) < 1 or batch.get("status","committed") not in ("draft","previewed","committed","recognizing","committing","failed","interrupted","cancelled"):
                    raise ValueError("audit status")
                result = batch.get("result") or {}
                if not isinstance(result,dict) or not isinstance(result.get("sources",[]),list) or not all(isinstance(source,dict) for source in result.get("sources",[])):
                    raise ValueError("audit result")
                preview = batch.get("preview")
                if preview is not None:
                    if not isinstance(preview,dict) or not isinstance(preview.get("rows"),list):
                        raise ValueError("audit preview")
                    for row in preview["rows"]:
                        if not isinstance(row,dict) or type(row.get("index")) is not int or not 0 <= row["index"] < len(batch["records"]) or row.get("action") not in ("insert","update","unchanged","needs_confirmation","error"):
                            raise ValueError("audit preview row")
                        if not isinstance(row.get("evidence"),dict) or not isinstance(row.get("candidates"),list) or not isinstance(row.get("name"),str):
                            raise ValueError("audit preview fields")
                for change in audit["changes"]:
                    if not isinstance(change,dict) or change.get("domain") != batch["domain"] or type(change.get("entity_id")) is not int or change["entity_id"] <= 0 or not isinstance(change.get("after"),dict) or not isinstance(change.get("evidence",{}),dict):
                        raise ValueError("audit change")
                audit_ids.add(identifier)
            except (ValueError, KeyError, TypeError) as error:
                raise AppError(4002, "迁移包导入审计校验失败") from error
    resolve_category_path = _build_category_path_resolver(session)
    for row in _iter_ndjson_records(Path(package["archive_path"]), "holdings.ndjson"):
        holding_id = int(row["id"])
        if holding_id in holding_ids:
            raise AppError(4002, "持仓 ID 不能重复")
        holding_ids.add(holding_id)

        member_id = int(row["member_id"])
        if member_id not in member_ids:
            raise AppError(4002, f"持仓关联成员不存在: {member_id}")

        holding_type = str(row.get("type", "")).strip()
        if holding_type not in {"asset", "liability"}:
            raise AppError(4002, "持仓类型不正确")

        if not str(row.get("name", "")).strip():
            raise AppError(4002, "持仓名称不能为空")

        currency = str(row.get("currency", "")).strip().upper()
        if len(currency) < 3:
            raise AppError(4002, "持仓币种格式不正确")

        amount_original = Decimal(str(row["amount_original"]))
        amount_base = Decimal(str(row["amount_base"]))
        if amount_original <= 0 or amount_base <= 0:
            raise AppError(4002, "持仓金额必须大于 0")

        target_ratio = row.get("target_ratio")
        if holding_type == "asset":
            if target_ratio is None:
                raise AppError(4002, "资产必须包含期望占比")
            target_value = Decimal(str(target_ratio))
            if target_value < 0 or target_value > 100:
                raise AppError(4002, "资产期望占比必须在 0 到 100 之间")
        elif target_ratio is not None:
            raise AppError(4002, "负债不应包含期望占比")

        if bool(row.get("is_deleted", False)):
            raise AppError(4002, "迁移包不应包含已删除持仓")

        resolve_category_path(
            holding_type,
            str(row["category_l1_name"]),
            str(row["category_l2_name"]),
            str(row["category_l3_name"]),
        )
        _parse_datetime(row.get("created_at"))
        _parse_datetime(row.get("updated_at"))

    for snapshot in _iter_ndjson_records(Path(package["archive_path"]), "daily_snapshots.ndjson"):
        _parse_date(snapshot.get("snapshot_date"))
        _parse_datetime(snapshot.get("created_at"))
        payload = snapshot.get("payload")
        if not isinstance(payload, dict):
            raise AppError(4002, "每日快照 payload 格式不正确")

        totals = payload.get("totals")
        holdings = payload.get("holdings")
        if not isinstance(totals, dict):
            raise AppError(4002, "每日快照 totals 格式不正确")
        if not isinstance(holdings, list):
            raise AppError(4002, "每日快照 holdings 格式不正确")

        for key in ("total_asset", "total_liability", "net_asset"):
            if key not in totals:
                raise AppError(4002, f"每日快照 totals 缺少字段: {key}")

        for item in holdings:
            if not isinstance(item, dict):
                raise AppError(4002, "每日快照持仓项格式不正确")
            if "member_id" in item and int(item["member_id"]) not in member_ids:
                raise AppError(4002, f"每日快照引用成员不存在: {item['member_id']}")
            if "id" in item and int(item["id"]) not in holding_ids:
                raise AppError(4002, f"每日快照引用持仓不存在: {item['id']}")


def _build_category_path_resolver(
    session: Session,
) -> Callable[[str, str, str, str], tuple[Category, Category, Category]]:
    """一次性预取全部分类，返回按名字路径 O(1) 解析的函数。

    迁移校验与恢复每条 holding 都要按名字解析三级分类；逐行 3 次 SELECT
    在大包下是 6N 次小查询，这里压到 1 次全表预取。错误消息与
    CategoryService.resolve_path_by_name 保持一致。
    """
    l1_by_name: dict[tuple[str, str], Category] = {}
    l2_by_parent: dict[tuple[str, int, str], Category] = {}
    l3_by_parent: dict[tuple[str, int, str], Category] = {}
    for cat in session.scalars(select(Category).order_by(Category.id.asc())):
        if cat.level == 1:
            l1_by_name.setdefault((cat.type, cat.name), cat)
        elif cat.level == 2 and cat.parent_id is not None:
            l2_by_parent.setdefault((cat.type, cat.parent_id, cat.name), cat)
        elif cat.level == 3 and cat.parent_id is not None:
            l3_by_parent.setdefault((cat.type, cat.parent_id, cat.name), cat)

    def resolve(
        ctype: str, l1_name: str, l2_name: str, l3_name: str
    ) -> tuple[Category, Category, Category]:
        l1 = l1_by_name.get((ctype, l1_name))
        if l1 is None:
            raise ValueError(f"找不到一级分类: {l1_name}")
        l2 = l2_by_parent.get((ctype, l1.id, l2_name))
        if l2 is None:
            raise ValueError(f"找不到二级分类: {l2_name}")
        l3 = l3_by_parent.get((ctype, l2.id, l3_name))
        if l3 is None:
            raise ValueError(f"找不到三级分类: {l3_name}")
        return l1, l2, l3

    return resolve


def _restore_package(session: Session, package: dict[str, Any]) -> dict[str, Any]:
    archive_path = Path(package["archive_path"])
    family = get_default_family(session)
    family_payload = package["family"]
    family.name = str(family_payload["name"]).strip()
    family.created_at = _parse_datetime(family_payload.get("created_at")) or family.created_at
    family.updated_at = _parse_datetime(family_payload.get("updated_at")) or family.updated_at
    family.ledger_instance_uuid = str(uuid4())
    session.flush()

    # 导出包不含 snapshot_event / import_log 两个域，恢复时必须一并清掉：
    # 否则会残留导入前旧家庭状态的“幽灵”事件快照（payload 引用已删除的
    # holding/member id、旧基准币）与旧导入日志。
    session.execute(delete(DailyTotal).where(DailyTotal.family_id == family.id))
    session.execute(delete(SnapshotDaily).where(SnapshotDaily.family_id == family.id))
    session.execute(delete(SnapshotEvent).where(SnapshotEvent.family_id == family.id))
    session.execute(delete(ImportLog).where(ImportLog.family_id == family.id))
    batch_ids = select(ImportBatch.id).where(ImportBatch.family_id == family.id)
    session.execute(delete(ImportChange).where(ImportChange.batch_id.in_(batch_ids)))
    session.execute(delete(ImportBatch).where(ImportBatch.family_id == family.id))
    session.execute(delete(CashflowItem).where(CashflowItem.family_id == family.id))
    session.execute(delete(CashflowCategory).where(CashflowCategory.family_id == family.id))
    session.execute(delete(HoldingItem).where(HoldingItem.family_id == family.id))
    session.execute(delete(Member).where(Member.family_id == family.id))
    session.execute(delete(SettingsModel).where(SettingsModel.family_id == family.id))
    session.flush()

    for category in package.get("cashflow_categories", []):
        session.add(CashflowCategory(id=int(category["id"]), family_id=family.id, direction=category["direction"],
                                     name=str(category["name"]).strip(), active=bool(category.get("active", True))))
    session.flush()

    settings_payload = package["settings"]
    session.add(
        SettingsModel(
            family_id=family.id,
            base_currency=str(settings_payload["base_currency"]).upper(),
            timezone=str(settings_payload["timezone"]),
            rebalance_threshold_pct=float(settings_payload["rebalance_threshold_pct"]),
            fx_provider=DEFAULT_FX_PROVIDER,
        )
    )

    members = package["members"]
    for member_payload in members:
        session.add(
            Member(
                id=int(member_payload["id"]),
                family_id=family.id,
                name=str(member_payload["name"]).strip(),
                created_at=_parse_datetime(member_payload.get("created_at")) or utc_now_naive(),
                updated_at=_parse_datetime(member_payload.get("updated_at")) or utc_now_naive(),
            )
        )
    session.flush()

    holdings_count = 0
    resolve_category_path = _build_category_path_resolver(session)
    for row in _iter_ndjson_records(archive_path, "holdings.ndjson"):
        l1, l2, l3 = resolve_category_path(
            str(row["type"]),
            str(row["category_l1_name"]),
            str(row["category_l2_name"]),
            str(row["category_l3_name"]),
        )
        session.add(
            HoldingItem(
                id=int(row["id"]),
                family_id=family.id,
                member_id=int(row["member_id"]),
                type=str(row["type"]),
                name=str(row["name"]).strip(),
                category_l1_id=l1.id,
                category_l2_id=l2.id,
                category_l3_id=l3.id,
                currency=str(row["currency"]).upper(),
                amount_original=Decimal(str(row["amount_original"])),
                amount_base=Decimal(str(row["amount_base"])),
                target_ratio=(
                    Decimal(str(row["target_ratio"]))
                    if row.get("target_ratio") is not None
                    else None
                ),
                source=str(row.get("source") or "manual"),
                is_deleted=False,
                created_at=_parse_datetime(row.get("created_at")) or utc_now_naive(),
                updated_at=_parse_datetime(row.get("updated_at")) or utc_now_naive(),
            )
        )
        holdings_count += 1
    session.flush()

    snapshots_count = 0
    for snapshot_payload in _iter_ndjson_records(archive_path, "daily_snapshots.ndjson"):
        snapshot_date = _parse_date(snapshot_payload["snapshot_date"])
        payload = snapshot_payload["payload"]
        totals = payload["totals"]
        session.add(
            SnapshotDaily(
                family_id=family.id,
                snapshot_date=snapshot_date,
                payload_json=_json_dumps(payload),
                created_at=_parse_datetime(snapshot_payload.get("created_at")) or utc_now_naive(),
            )
        )
        session.add(
            DailyTotal(
                family_id=family.id,
                snapshot_date=snapshot_date,
                total_asset=Decimal(str(totals["total_asset"])),
                total_liability=Decimal(str(totals["total_liability"])),
                net_asset=Decimal(str(totals["net_asset"])),
            )
        )
        snapshots_count += 1

    cashflow_count = 0
    if package["manifest"]["schema_version"] == 2:
        for item in _iter_ndjson_records(archive_path, "cashflow_items.ndjson"):
            payload = CashflowPayload.model_validate({key: value for key, value in item.items() if key in CashflowPayload.model_fields})
            session.add(CashflowItem(id=int(item["id"]), family_id=family.id, **payload.model_dump(), source=str(item.get("source") or "manual")))
            cashflow_count += 1
        for audit in _iter_ndjson_records(archive_path, "import_audit.ndjson"):
            data = audit["batch"]
            result = data.get("result") or {}
            for source in result.get("sources", []):
                source["retained"] = False
            row = ImportBatch(id=data["id"], family_id=family.id, domain=data["domain"], source=data["source"], filename=data.get("filename", ""),
                              revision=int(data.get("revision", 1)), status="committed" if data.get("status", "committed") == "committed" else "draft" if data.get("status") in ("draft", "previewed") else "interrupted", records=data["records"],
                              preview=data.get("preview") if data.get("status", "committed") == "committed" else None,
                              result=result, error=data.get("error"), idempotency_key=data.get("idempotency_key"))
            row.created_at = _parse_datetime(data.get("created_at")) or utc_now_naive()
            row.updated_at = _parse_datetime(data.get("updated_at")) or utc_now_naive()
            session.add(row)
            session.flush()
            for change in audit["changes"]:
                session.add(ImportChange(batch_id=row.id, domain=change["domain"], entity_id=int(change["entity_id"]),
                                         before=change.get("before"), after=change["after"], evidence=change.get("evidence") or {}))
        for config in package.get("ai_settings", []):
            payload = ProviderPayload.model_validate(config).model_dump()
            payload["is_default"] = False
            payload["name"] = ("迁移 · " + payload["name"])[:100]
            session.add(AIProvider(id=str(uuid4()), family_id=family.id, **payload, text_verified=False, image_verified=False))
    else:
        from app.services.cashflow_service import CashflowService
        CashflowService.seed_categories(session)
    session.flush()
    return {
        "family_name": family.name,
        "members_count": len(members),
        "holdings_count": holdings_count,
        "daily_snapshots_count": snapshots_count,
        "cashflow_items_count": cashflow_count,
    }


def _write_json_file(path: Path, payload: Any) -> None:
    path.write_bytes(_json_dumps_bytes(payload))


def _write_ndjson_file(path: Path, items: Iterable[dict[str, Any]]) -> int:
    count = 0
    with path.open("wb") as handle:
        for item in items:
            if count > 0:
                handle.write(b"\n")
            handle.write(_json_dumps_bytes(item))
            count += 1
    return count


def _file_checksum(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(1024 * 1024):
            hasher.update(chunk)
    return f"sha256:{hasher.hexdigest()}"


def _bytes_checksum(content: bytes) -> str:
    return f"sha256:{hashlib.sha256(content).hexdigest()}"


def _ndjson_stats_from_archive(archive_path: Path, file_name: str) -> tuple[int, str]:
    hasher = hashlib.sha256()
    count = 0
    with zipfile.ZipFile(archive_path) as archive:
        with archive.open(file_name) as handle:
            for raw_line in handle:
                hasher.update(raw_line)
                if raw_line.strip():
                    count += 1
    return count, f"sha256:{hasher.hexdigest()}"


def _iter_ndjson_records(archive_path: Path, file_name: str) -> Iterator[dict[str, Any]]:
    with zipfile.ZipFile(archive_path) as archive:
        with archive.open(file_name) as handle:
            for raw_line in handle:
                if not raw_line.strip():
                    continue
                yield _json_loads(raw_line)


def _parse_datetime(value: Any) -> datetime | None:
    if value in (None, ""):
        return None
    text = str(value)
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    return normalize_utc_naive(datetime.fromisoformat(text))


def _parse_date(value: Any) -> date:
    if value in (None, ""):
        raise AppError(4002, "快照日期不能为空")
    return date.fromisoformat(str(value))
