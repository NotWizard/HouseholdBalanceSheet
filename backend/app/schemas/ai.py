from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ProviderPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    provider: Literal["deepseek", "openai", "gemini", "anthropic", "custom"]
    protocol: Literal["responses", "chat", "gemini", "anthropic"]
    base_url: str = Field(min_length=1, max_length=1000)
    model: str = Field(min_length=1, max_length=200)
    allow_local_http: bool = False
    is_default: bool = False

    @field_validator("name", "model", "base_url")
    @classmethod
    def trim(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("字段不能为空")
        return value.strip()


class SessionKeyPayload(BaseModel):
    api_key: str = Field(min_length=1, max_length=8192)
    secret_scope: str = Field(pattern=r"^[0-9a-f]{64}$")


class ProviderTestPayload(BaseModel):
    image: bool = False
