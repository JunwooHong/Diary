"""账号数据：一键导出全部日记、注销账号并删除所有数据。"""

import json
import os
import shutil
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from ..config import get_settings
from ..db import get_db
from ..models import DayStory, Entry, User
from ..schemas import DeleteAccountIn
from ..security import get_current_user, verify_password

router = APIRouter(prefix="/api/me", tags=["account"])

MOOD_LABEL = {"happy": "开心", "calm": "平静", "sad": "难过", "angry": "生气", "tired": "累了"}


def _audio_name(e: Entry) -> str:
    return f"audio/{e.day.isoformat()}_{e.id}{Path(e.audio_path).suffix or '.webm'}"


def _markdown(user: User, entries: list[Entry], stories: dict) -> str:
    lines = [f"# {user.display_name} 的语音日记", "", f"导出时间：{datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC", ""]
    current = None
    for e in entries:
        if e.day != current:
            current = e.day
            lines += ["", f"## {e.day.isoformat()}", ""]
            if story := stories.get(e.day):
                lines += [f"> {story}", ""]
        lines.append(f"### 心情：{MOOD_LABEL.get(e.mood, e.mood)}　录音：{_audio_name(e)}")
        if e.summary:
            lines += ["", f"**小结**：{e.summary}"]
        lines += ["", e.transcript or "（没有文字）", ""]
    return "\n".join(lines) + "\n"


@router.get("/export")
def export_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """打包下载本人全部日记：diary.md（方便阅读）、diary.json（完整数据）、audio/（原声）。"""
    entries = db.scalars(select(Entry).where(Entry.user_id == user.id).order_by(Entry.day, Entry.created_at)).all()
    stories = {s.day: s.text for s in db.scalars(select(DayStory).where(DayStory.user_id == user.id))}
    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": {
            "email": user.email, "display_name": user.display_name, "timezone": user.timezone,
            "avatar": user.avatar, "reminder_enabled": user.reminder_enabled, "reminder_time": user.reminder_time,
        },
        "entries": [
            {
                "id": e.id, "day": e.day.isoformat(), "mood": e.mood, "transcript": e.transcript, "summary": e.summary,
                "duration_ms": e.duration_ms, "mime_type": e.mime_type, "created_at": e.created_at.isoformat(),
                "audio": _audio_name(e) if Path(e.audio_path).exists() else None,
            }
            for e in entries
        ],
        "stories": [{"day": d.isoformat(), "text": t} for d, t in sorted(stories.items())],
    }

    fd, tmp = tempfile.mkstemp(suffix=".zip")
    os.close(fd)
    try:
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("diary.md", _markdown(user, entries, stories))
            zf.writestr("diary.json", json.dumps(data, ensure_ascii=False, indent=2))
            for e in entries:
                if Path(e.audio_path).exists():
                    # 音频本身已压缩，存储即可
                    zf.write(e.audio_path, _audio_name(e), compress_type=zipfile.ZIP_STORED)
    except Exception:
        os.unlink(tmp)
        raise
    filename = f"diary-export-{datetime.now(timezone.utc):%Y%m%d}.zip"
    return FileResponse(tmp, media_type="application/zip", filename=filename, background=BackgroundTask(os.unlink, tmp))


@router.delete("", status_code=204)
def delete_account(body: DeleteAccountIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """注销账号：需要再次输入密码。删除账号、全部日记、讲述稿、推送订阅和录音文件，无法恢复。"""
    if not verify_password(body.password, user.hashed_password):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "密码不正确")
    audio_paths = [Path(p) for p in db.scalars(select(Entry.audio_path).where(Entry.user_id == user.id))]
    db.delete(user)
    db.commit()
    for p in audio_paths:
        p.unlink(missing_ok=True)
    user_dir = get_settings().upload_dir / str(user.id)
    if user_dir.is_dir():
        shutil.rmtree(user_dir, ignore_errors=True)
