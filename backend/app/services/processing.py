"""日记处理流水线：语音转文字 → 生成第一人称小结。

V1 用 FastAPI BackgroundTasks 在同一进程内执行；量大后换成任务队列。
"""

import logging
from pathlib import Path

from ..config import get_settings
from ..db import SessionLocal
from ..models import Entry, EntryStatus
from .asr import get_asr
from .summarize import _mock_summary, summarize

log = logging.getLogger(__name__)


def process_entry(entry_id: int) -> None:
    settings = get_settings()
    db = SessionLocal()
    try:
        entry = db.get(Entry, entry_id)
        if entry is None:
            return
        entry.status = EntryStatus.processing
        db.commit()

        try:
            result = get_asr(settings).transcribe(Path(entry.audio_path), entry.mime_type)
        except Exception as exc:
            log.exception("ASR failed for entry %s", entry_id)
            entry.status, entry.error = EntryStatus.failed, f"语音转文字失败：{exc}"[:1000]
            db.commit()
            return

        entry.transcript = result.text
        if result.duration_ms:
            entry.duration_ms = result.duration_ms
        try:
            entry.summary = summarize(result.text, entry.mood, settings)
        except Exception:
            # 摘要失败不影响日记本身，退回截取原文
            log.exception("Summary failed for entry %s", entry_id)
            entry.summary = _mock_summary(result.text)
        entry.status, entry.error = EntryStatus.done, ""
        db.commit()
    finally:
        db.close()
