"""管理员：免邮箱登录的 admin 账号 + 全站统计。

隐私原则不变：管理员只能看到汇总数字，看不到任何人的日记内容。
"""

import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import SessionLocal, get_db
from ..models import Entry, EntryStatus, User
from ..schemas import AdminStats, Avatar
from ..security import get_current_user, hash_password, verify_password

router = APIRouter(prefix="/api/admin", tags=["admin"])
log = logging.getLogger(__name__)


def ensure_admin() -> None:
    """启动时创建/同步管理员账号（用户名存在 email 字段里）。"""
    settings = get_settings()
    password = settings.effective_admin_password
    if not password:
        return
    if password == "admin123" and not settings.is_dev:
        log.warning("管理员还在用默认密码 admin123，正式部署请在 .env 里改 ADMIN_PASSWORD")
    username = settings.admin_username.strip().lower()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == username))
        if user is None:
            user = User(email=username, hashed_password=hash_password(password), display_name="管理员", is_admin=True,
                        avatar=Avatar().model_dump())  # 预设形象，登录后直接进首页
            db.add(user)
            log.info("已创建管理员账号：%s", username)
        else:
            user.is_admin = True
            if not verify_password(password, user.hashed_password):
                user.hashed_password = hash_password(password)
        db.commit()


def require_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "需要管理员权限")
    return user


@router.get("/stats", response_model=AdminStats)
def stats(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    since = datetime.now(timezone.utc) - timedelta(days=1)
    return AdminStats(
        users=db.scalar(select(func.count(User.id))) or 0,
        entries=db.scalar(select(func.count(Entry.id))) or 0,
        entries_today=db.scalar(select(func.count(Entry.id)).where(Entry.created_at >= since)) or 0,
        audio_mb=round((db.scalar(select(func.sum(Entry.size_bytes))) or 0) / 1024 / 1024, 2),
        failed_entries=db.scalar(select(func.count(Entry.id)).where(Entry.status == EntryStatus.failed)) or 0,
    )
