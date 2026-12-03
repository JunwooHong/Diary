import re
from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .models import Mood


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- 认证 ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=100)
    timezone: str | None = None


class LoginIn(BaseModel):
    email: str = Field(min_length=1, max_length=255)  # 邮箱，或管理员用户名
    password: str = Field(max_length=128)


class DeleteAccountIn(BaseModel):
    password: str = Field(max_length=128)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---------- 卡通头像 ----------
class Avatar(BaseModel):
    """头像由前端按这些选项用 SVG 画出来。具体可选值见 web/src/avatar/options.ts。"""

    model_config = ConfigDict(extra="ignore")

    skin: str = Field(default="#f5c99b", pattern=r"^#[0-9a-fA-F]{6}$")
    hair: str = Field(default="short", max_length=20)
    hair_color: str = Field(default="#2b2522", pattern=r"^#[0-9a-fA-F]{6}$")
    eyes: str = Field(default="round", max_length=20)
    brows: str = Field(default="soft", max_length=20)
    accessory: str = Field(default="none", max_length=20)
    cheeks: bool = True
    background: str = Field(default="#ffe7c2", pattern=r"^#[0-9a-fA-F]{6}$")
    # 3D 小人（V1.3）
    style: Literal["2d", "3d"] = "2d"
    outfit: str = Field(default="tee", max_length=20)
    top_color: str = Field(default="#00687B", pattern=r"^#[0-9a-fA-F]{6}$")
    bottom_color: str = Field(default="#2b2d42", pattern=r"^#[0-9a-fA-F]{6}$")
    shoes_color: str = Field(default="#f2efe9", pattern=r"^#[0-9a-fA-F]{6}$")


def _check_tz(v: str | None) -> str | None:
    if v is None:
        return v
    try:
        ZoneInfo(v)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("无效的时区")
    return v


class UserOut(ORM):
    id: int
    email: str
    display_name: str
    avatar: Avatar | None
    timezone: str
    reminder_enabled: bool
    reminder_time: str
    is_admin: bool = False


class AdminStats(BaseModel):
    users: int
    entries: int
    entries_today: int
    audio_mb: float
    failed_entries: int


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=100)
    avatar: Avatar | None = None
    timezone: str | None = None
    reminder_enabled: bool | None = None
    reminder_time: str | None = None

    _tz = field_validator("timezone")(_check_tz)

    @field_validator("reminder_time")
    @classmethod
    def _hhmm(cls, v: str | None) -> str | None:
        if v is not None and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v):
            raise ValueError("时间格式应为 HH:MM")
        return v


# ---------- 日记 ----------
class EntryOut(ORM):
    id: int
    day: date
    mood: Mood
    mime_type: str
    duration_ms: int | None
    transcript: str
    summary: str
    status: str
    error: str
    created_at: datetime


class EntryUpdate(BaseModel):
    mood: Mood | None = None
    transcript: str | None = Field(default=None, max_length=20000)
    summary: str | None = Field(default=None, max_length=2000)


class CalendarDay(BaseModel):
    day: date
    count: int
    mood: Mood  # 当天最后一条的心情


class TodayOut(BaseModel):
    day: date
    entries: list[EntryOut]


class StoryOut(BaseModel):
    day: date
    mood: Mood | None
    text: str
    ready: bool  # 当天还有录音在处理时为 False


class TimelineDay(BaseModel):
    day: date
    mood: Mood
    entries: list[EntryOut]


class MemoryOut(BaseModel):
    label: str  # 例如 “一周前”
    day: date
    mood: Mood
    preview: str


# ---------- 推送 ----------
class PushKeys(BaseModel):
    p256dh: str = Field(max_length=255)
    auth: str = Field(max_length=255)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(max_length=2000)
    keys: PushKeys
