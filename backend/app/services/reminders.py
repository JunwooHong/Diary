"""每日提醒：到了用户设定的时间、今天还没记录时，发一条 Web Push 通知。

网页推送需要 HTTPS；iPhone 上需要先“添加到主屏幕”（iOS 16.4+）。
"""

import asyncio
import base64
import json
import logging
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from cryptography.hazmat.primitives import serialization
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from ..config import Settings, get_settings
from ..db import SessionLocal
from ..models import Entry, PushSubscription, User

log = logging.getLogger(__name__)


# ---------- VAPID 密钥 ----------
_vapid_cache: tuple[str, str] | None = None


def vapid_keys(settings: Settings | None = None) -> tuple[str, str]:
    """返回 (公钥 base64url, 私钥：PEM 文件路径或原始字符串)。"""
    global _vapid_cache
    settings = settings or get_settings()
    if settings.vapid_public_key and settings.vapid_private_key:
        return settings.vapid_public_key, settings.vapid_private_key
    if _vapid_cache:
        return _vapid_cache
    from py_vapid import Vapid01

    pem = settings.data_dir / "vapid_private.pem"
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    if pem.exists():
        v = Vapid01.from_file(str(pem))
    else:
        v = Vapid01()
        v.generate_keys()
        v.save_key(str(pem))
    raw = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    _vapid_cache = (base64.urlsafe_b64encode(raw).rstrip(b"=").decode(), str(pem))
    return _vapid_cache


# ---------- 判断谁该被提醒 ----------
def local_today(user: User, now_utc: datetime) -> date:
    return now_utc.astimezone(ZoneInfo(user.timezone)).date()


def due_users(db: Session, now_utc: datetime) -> list[User]:
    candidates = db.scalars(
        select(User).where(
            User.reminder_enabled.is_(True),
            exists().where(PushSubscription.user_id == User.id),
        )
    ).all()
    due = []
    for u in candidates:
        local = now_utc.astimezone(ZoneInfo(u.timezone))
        today = local.date()
        if u.last_reminded_on == today or local.strftime("%H:%M") < u.reminder_time:
            continue
        wrote_today = db.scalar(select(exists().where(Entry.user_id == u.id, Entry.day == today)))
        if not wrote_today:
            due.append(u)
    return due


def send_push(db: Session, user: User, payload: dict) -> int:
    from pywebpush import WebPushException, webpush

    public, private = vapid_keys()
    sent = 0
    for sub in list(user.push_subscriptions):
        try:
            webpush(
                subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                data=json.dumps(payload, ensure_ascii=False),
                vapid_private_key=private,
                vapid_claims={"sub": get_settings().vapid_subject},
                ttl=6 * 3600,
            )
            sent += 1
        except WebPushException as exc:
            status = getattr(exc.response, "status_code", None)
            if status in (404, 410):  # 订阅已失效（用户取消或卸载）
                db.delete(sub)
            else:
                log.warning("push failed for user %s: %s", user.id, exc)
    return sent


REMINDER = {"title": "说说今天", "body": "今天过得怎么样？花一分钟，跟我说说吧。", "url": "/"}


def run_reminders_once(now_utc: datetime | None = None, sender=send_push) -> int:
    now_utc = now_utc or datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        count = 0
        for user in due_users(db, now_utc):
            sender(db, user, REMINDER)
            user.last_reminded_on = local_today(user, now_utc)  # 无论成功与否，今天只尝试一次
            count += 1
        db.commit()
        return count
    finally:
        db.close()


async def reminder_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(run_reminders_once)
        except Exception:
            log.exception("reminder loop error")
        await asyncio.sleep(60)
