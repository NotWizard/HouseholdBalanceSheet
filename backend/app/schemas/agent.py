"""External Agent inputs. No commit, confirmation flags, SQL, paths or raw HTTP."""
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Money = Annotated[str, StringConstraints(pattern=r"^-?\d{1,14}(?:\.\d{1,6})?$", max_length=22)]
PositiveId = Annotated[int, Field(strict=True, gt=0)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class Empty(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CreateConnection(Empty):
    name: Short
    scope: Literal["read", "draft"]


class UpdateConnectionScope(Empty):
    scope: Literal["read", "draft"]


class MemberQuery(Empty):
    member_id: PositiveId | None = None


class HoldingsQuery(MemberQuery):
    type: Literal["asset", "liability"] | None = None
    keyword: Short | None = None
    limit: int = Field(100, ge=1, le=500, strict=True)
    offset: int = Field(0, ge=0, strict=True)


class CashflowQuery(MemberQuery):
    grain: Literal["month", "week"] = "month"
    as_of: date | None = None


class Evidence(Empty):
    name: Short
    member_id: PositiveId
    currency: str = Field(pattern=r"^[A-Za-z]{3,10}$")
    amount_original: Money
    evidence_text: str = Field(min_length=1, max_length=1000)
    existing_id: PositiveId | None = None
    account_label: Short | None = None
    observed_at: date | None = None
    assumptions: str | None = Field(default=None, max_length=1000)

    @field_validator("evidence_text")
    @classmethod
    def evidence_not_blank(cls, v):
        if not v.strip():
            raise ValueError("请注明来源")
        return v.strip()


class AssetEvidence(Evidence):
    type: Literal["asset", "liability"]
    category_l3_id: PositiveId
    measurement_kind: Literal["position", "cash", "account_total", "estimate", "unknown"] = "unknown"
    units: Money | None = None
    unit_price: Money | None = None
    security_id: Short | None = None


class CashflowEvidence(Evidence):
    direction: Literal["income", "expense"]
    category_id: PositiveId
    frequency_unit: Literal["once", "day", "week", "month", "year"]
    interval: int | None = Field(default=None, ge=1, le=10000, strict=True)
    effective_from: date | None = None
    effective_to: date | None = None
    one_off_date: date | None = None
    status: Literal["active", "paused"] | None = None
    note: str | None = Field(default=None, max_length=1000)


class DraftInput(Empty):
    request_id: str = Field(min_length=8, max_length=100, pattern=r"^[a-zA-Z0-9._:-]+$")
    domain: Literal["assets", "cashflow"]
    records: list[AssetEvidence | CashflowEvidence] = Field(min_length=1, max_length=500)
    aggregation: Literal["individual", "security", "category"] = "individual"

    @model_validator(mode="after")
    def validate_domain(self):
        if any((self.domain == "assets") != isinstance(r, AssetEvidence) for r in self.records):
            raise ValueError("记录类型与草稿领域不匹配")
        if self.domain == "cashflow" and self.aggregation != "individual":
            raise ValueError("收支计划不按证券分类汇总")
        return self


class DraftLookup(Empty):
    batch_id: str = Field(pattern=r"^[0-9a-f-]{36}$")
