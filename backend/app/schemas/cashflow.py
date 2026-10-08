from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class CashflowPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    member_id: int = Field(gt=0)
    category_id: int = Field(gt=0)
    direction: Literal["income", "expense"]
    name: str = Field(min_length=1, max_length=200)
    amount_original: Decimal = Field(gt=0, max_digits=20, decimal_places=6)
    currency: str = Field(pattern=r"^[A-Za-z]{3,10}$")
    frequency_unit: Literal["once", "day", "week", "month", "year"]
    interval: int = Field(default=1, ge=1, le=10000)
    effective_from: date | None = None
    effective_to: date | None = None
    one_off_date: date | None = None
    status: Literal["active", "paused", "ended"] = "active"
    note: str = Field(default="", max_length=2000)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("名称不能为空")
        return value.strip()

    @field_validator("currency")
    @classmethod
    def uppercase_currency(cls, value: str) -> str:
        return value.upper()

    @model_validator(mode="after")
    def validate_dates(self):
        if self.effective_from and self.effective_to and self.effective_to < self.effective_from:
            raise ValueError("结束日期不能早于开始日期")
        if self.frequency_unit == "once" and not self.one_off_date:
            raise ValueError("单次项目必须指定日期，不纳入长期均摊")
        return self


class CashflowCategoryPayload(BaseModel):
    direction: Literal["income", "expense"]
    name: str = Field(min_length=1, max_length=100)
    active: bool = True
