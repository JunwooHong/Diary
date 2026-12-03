import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..models import DayStory, Entry, EntryStatus, Mood, User
from ..schemas import CalendarDay, EntryOut, EntryUpdate, MemoryOut, StoryOut, TimelineDay, TodayOut
from ..security import get_current_user, user_from_query_token
from ..services.processing import process_entry
from ..services.reminders import local_today
from ..services.story import build_story, signature

router = APIRouter(prefix="/api", tags=["entries"])

ALLOWED_EXT = {
    "audio/webm": ".webm", "video/webm": ".webm", "audio/ogg": ".ogg",
    "audio/mp4": ".m4a", "audio/x-m4a": ".m4a", "audio/aac": ".aac",
    "audio/mpeg": ".mp3", "audio/wav": ".wav", "audio/x-wav": ".wav",
}


def _today(user: User) -> date:
    return local_today(user, datetime.now(timezone.utc))


def _owned(db: Session, user: User, entry_id: int) -> Entry:
    entry = db.get(Entry, entry_id)
    if entry is None or entry.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "找不到这条日记")
    return entry


@router.get("/today", response_model=TodayOut)
def today(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    d = _today(user)
    return TodayOut(day=d, entries=day_entries(d.isoformat(), user, db))


@router.post("/entries", response_model=EntryOut, status_code=201)
async def create_entry(
    background: BackgroundTasks,
    file: UploadFile = File(...),
    mood: Mood = Form(default=Mood.calm),
    day: date | None = Form(default=None),
    duration_ms: int | None = Form(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today_local = _today(user)
    day = day or today_local
    if day > today_local:
        raise HTTPException(422, "不能给未来的日子写日记")

    mime = (file.content_type or "").split(";")[0].strip().lower()
    if mime not in ALLOWED_EXT:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, f"不支持的音频格式：{mime or '未知'}")

    settings = get_settings()
    target_dir = settings.upload_dir / str(user.id)
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / f"{uuid.uuid4().hex}{ALLOWED_EXT[mime]}"
    limit, size = settings.max_upload_mb * 1024 * 1024, 0
    with target.open("wb") as out:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                out.close()
                target.unlink(missing_ok=True)
                raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"录音超过 {settings.max_upload_mb} MB")
            out.write(chunk)
    if size == 0:
        target.unlink(missing_ok=True)
        raise HTTPException(422, "录音是空的")

    entry = Entry(
        user_id=user.id, day=day, mood=mood, audio_path=str(target), mime_type=mime,
        size_bytes=size, duration_ms=duration_ms,
    )
    db.add(entry)
    db.commit()
    background.add_task(process_entry, entry.id)
    return entry


@router.get("/days/{day}", response_model=list[EntryOut])
def day_entries(day: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    d = _parse_day(day)
    return db.scalars(
        select(Entry).where(Entry.user_id == user.id, Entry.day == d).order_by(Entry.created_at)
    ).all()


def _parse_day(day: str) -> date:
    try:
        return date.fromisoformat(day)
    except ValueError:
        raise HTTPException(422, "日期格式应为 YYYY-MM-DD")


@router.get("/days/{day}/story", response_model=StoryOut)
def day_story(day: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """卡通形象用第一人称讲述这一天。结果会缓存，日记内容变了才重新生成。"""
    d = _parse_day(day)
    entries = db.scalars(select(Entry).where(Entry.user_id == user.id, Entry.day == d).order_by(Entry.created_at)).all()
    done = [e for e in entries if e.status == EntryStatus.done]
    ready = len(done) == len(entries)
    mood = Mood(entries[-1].mood) if entries else None
    if not done:
        return StoryOut(day=d, mood=mood, text="", ready=ready)

    sig = signature(done)
    cached = db.scalar(select(DayStory).where(DayStory.user_id == user.id, DayStory.day == d))
    if cached and cached.signature == sig:
        return StoryOut(day=d, mood=mood, text=cached.text, ready=ready)
    try:
        text = build_story(d, done, user.timezone, get_settings())
    except Exception as exc:
        raise HTTPException(502, f"讲述稿生成失败：{exc}")
    if cached is None:
        cached = DayStory(user_id=user.id, day=d, signature=sig, text=text)
        db.add(cached)
    else:
        cached.signature, cached.text = sig, text
    db.commit()
    return StoryOut(day=d, mood=mood, text=text, ready=ready)


@router.get("/timeline", response_model=list[TimelineDay])
def timeline(
    before: str | None = Query(default=None, description="只返回这一天之前的，用于翻页"),
    limit: int = Query(default=10, ge=1, le=60),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = select(Entry.day).where(Entry.user_id == user.id)
    if before:
        q = q.where(Entry.day < _parse_day(before))
    days = db.scalars(q.distinct().order_by(Entry.day.desc()).limit(limit)).all()
    if not days:
        return []
    rows = db.scalars(
        select(Entry).where(Entry.user_id == user.id, Entry.day.in_(days)).order_by(Entry.created_at)
    ).all()
    grouped: dict[date, list[Entry]] = {d: [] for d in days}
    for e in rows:
        grouped[e.day].append(e)
    return [TimelineDay(day=d, mood=grouped[d][-1].mood, entries=grouped[d]) for d in days]


@router.get("/memories", response_model=list[MemoryOut])
def memories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """“那年今日”：一周前、一个月前、一年前的今天写了什么。"""
    today = _today(user)
    out = []
    for label, d in (("一周前", today - timedelta(days=7)), ("一个月前", today - timedelta(days=30)), ("一年前", today - timedelta(days=365))):
        entries = db.scalars(select(Entry).where(Entry.user_id == user.id, Entry.day == d).order_by(Entry.created_at)).all()
        if entries:
            text = next((e.summary or e.transcript for e in entries if e.transcript), "")
            out.append(MemoryOut(label=label, day=d, mood=entries[-1].mood, preview=text[:80]))
    return out


@router.get("/calendar", response_model=list[CalendarDay])
def calendar(
    month: str = Query(..., pattern=r"^\d{4}-\d{2}$", description="YYYY-MM"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = date.fromisoformat(f"{month}-01")
    end = (start + timedelta(days=32)).replace(day=1)
    rows = db.scalars(
        select(Entry)
        .where(Entry.user_id == user.id, Entry.day >= start, Entry.day < end)
        .order_by(Entry.day, Entry.created_at)
    ).all()
    days: dict[date, CalendarDay] = {}
    for e in rows:
        cur = days.get(e.day)
        days[e.day] = CalendarDay(day=e.day, count=(cur.count if cur else 0) + 1, mood=e.mood)
    return list(days.values())


@router.get("/entries/{entry_id}", response_model=EntryOut)
def get_entry(entry_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _owned(db, user, entry_id)


@router.patch("/entries/{entry_id}", response_model=EntryOut)
def update_entry(entry_id: int, body: EntryUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    entry = _owned(db, user, entry_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(entry, k, v)
    db.commit()
    return entry


@router.post("/entries/{entry_id}/retry", response_model=EntryOut)
def retry_entry(
    entry_id: int, background: BackgroundTasks, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    entry = _owned(db, user, entry_id)
    entry.status, entry.error = EntryStatus.pending, ""
    db.commit()
    background.add_task(process_entry, entry.id)
    return entry


@router.delete("/entries/{entry_id}", status_code=204)
def delete_entry(entry_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    entry = _owned(db, user, entry_id)
    Path(entry.audio_path).unlink(missing_ok=True)
    db.delete(entry)
    db.commit()


@router.get("/entries/{entry_id}/audio")
def entry_audio(entry_id: int, token: str = Query(...), db: Session = Depends(get_db)):
    user = user_from_query_token(token, db)
    entry = _owned(db, user, entry_id)
    path = Path(entry.audio_path)
    if not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "录音文件丢失")
    return FileResponse(path, media_type=entry.mime_type, headers={"Cache-Control": "private, max-age=3600"})
