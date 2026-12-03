from datetime import datetime, timezone

from app.db import SessionLocal
from app.models import PushSubscription, User
from app.services import reminders
from app.services.summarize import _mock_summary

from .conftest import AUDIO, register


def test_profile_and_avatar(client):
    h, _ = register(client, "p@example.com")
    me = client.get("/api/me", headers=h).json()
    assert me["avatar"] is None and me["timezone"] == "Europe/Budapest" and me["reminder_time"] == "21:00"
    avatar = {"skin": "#ffd34d", "hair": "bun", "hair_color": "#8a4b2a", "eyes": "smile", "accessory": "glasses"}
    r = client.patch("/api/me", json={"avatar": avatar, "reminder_time": "22:30"}, headers=h)
    assert r.status_code == 200 and r.json()["avatar"]["hair"] == "bun" and r.json()["reminder_time"] == "22:30"
    assert client.patch("/api/me", json={"reminder_time": "25:00"}, headers=h).status_code == 422
    assert client.patch("/api/me", json={"timezone": "Mars/Base"}, headers=h).status_code == 422
    assert client.patch("/api/me", json={"avatar": {"skin": "red"}}, headers=h).status_code == 422


def test_diary_flow(client):
    h, token = register(client, "d@example.com")
    r = client.post("/api/entries", files={"file": AUDIO}, data={"mood": "happy", "duration_ms": "4000"}, headers=h)
    assert r.status_code == 201, r.text
    entry = client.get(f"/api/entries/{r.json()['id']}", headers=h).json()
    assert entry["status"] == "done" and entry["transcript"] and entry["summary"]

    today = client.get("/api/today", headers=h).json()
    assert len(today["entries"]) == 1
    month = today["day"][:7]

    client.post("/api/entries", files={"file": AUDIO}, data={"mood": "tired"}, headers=h)
    cal = client.get("/api/calendar", params={"month": month}, headers=h).json()
    assert cal == [{"day": today["day"], "count": 2, "mood": "tired"}]

    # 补写过去某天
    r = client.post("/api/entries", files={"file": AUDIO}, data={"mood": "sad", "day": "2026-01-05"}, headers=h)
    assert r.status_code == 201
    assert len(client.get("/api/days/2026-01-05", headers=h).json()) == 1
    assert client.post("/api/entries", files={"file": AUDIO}, data={"day": "2999-01-01"}, headers=h).status_code == 422

    eid = entry["id"]
    r = client.patch(f"/api/entries/{eid}", json={"mood": "calm", "summary": "今天还不错。"}, headers=h)
    assert r.json()["mood"] == "calm" and r.json()["summary"] == "今天还不错。"
    assert client.get(f"/api/entries/{eid}/audio", params={"token": token}).status_code == 200
    assert client.delete(f"/api/entries/{eid}", headers=h).status_code == 204
    assert client.get(f"/api/entries/{eid}", headers=h).status_code == 404


def test_privacy_between_users(client):
    h1, _ = register(client, "u1@example.com")
    h2, t2 = register(client, "u2@example.com")
    eid = client.post("/api/entries", files={"file": AUDIO}, headers=h1).json()["id"]
    assert client.get(f"/api/entries/{eid}", headers=h2).status_code == 404
    assert client.get(f"/api/entries/{eid}/audio", params={"token": t2}).status_code == 404
    assert client.delete(f"/api/entries/{eid}", headers=h2).status_code == 404


def test_upload_validation(client):
    h, _ = register(client, "v@example.com")
    assert client.post("/api/entries", files={"file": ("x.txt", b"hi", "text/plain")}, headers=h).status_code == 415
    assert client.post("/api/entries", files={"file": ("x.webm", b"", "audio/webm")}, headers=h).status_code == 422
    assert client.post("/api/entries", files={"file": AUDIO}, data={"mood": "weird"}, headers=h).status_code == 422


def test_reminders(client):
    h, _ = register(client, "r@example.com", tz="Asia/Shanghai")
    client.patch("/api/me", json={"reminder_time": "21:00"}, headers=h)
    client.post("/api/push/subscribe", json={"endpoint": "https://push.example/abc", "keys": {"p256dh": "x", "auth": "y"}}, headers=h)
    sent = []
    fake = lambda db, user, payload: sent.append(user.email)

    # 上海 20:59 → 不提醒；21:05 → 提醒；同一天再跑 → 不重复
    assert reminders.run_reminders_once(datetime(2026, 12, 3, 12, 59, tzinfo=timezone.utc), fake) == 0 or "r@example.com" not in sent
    reminders.run_reminders_once(datetime(2026, 12, 3, 13, 5, tzinfo=timezone.utc), fake)
    assert sent.count("r@example.com") == 1
    reminders.run_reminders_once(datetime(2026, 12, 3, 14, 0, tzinfo=timezone.utc), fake)
    assert sent.count("r@example.com") == 1

    # 第二天已经写过日记 → 不提醒
    db = SessionLocal()
    user = db.query(User).filter_by(email="r@example.com").one()
    assert db.query(PushSubscription).filter_by(user_id=user.id).count() == 1
    db.close()
    client.post("/api/entries", files={"file": AUDIO}, data={"day": "2026-12-04"}, headers=h)
    reminders.run_reminders_once(datetime(2026, 12, 4, 13, 5, tzinfo=timezone.utc), fake)
    assert sent.count("r@example.com") == 1


def test_vapid_and_summary(client):
    key = client.get("/api/push/public-key").json()["public_key"]
    assert len(key) == 87  # 65 字节未压缩公钥的 base64url
    assert _mock_summary("今天去公园散步了。天气很好。" * 10).endswith("。")


def test_story_timeline_memories(client):
    h, _ = register(client, "s@example.com")
    client.post("/api/entries", files={"file": AUDIO}, data={"mood": "happy", "day": "2026-11-20"}, headers=h)
    client.post("/api/entries", files={"file": AUDIO}, data={"mood": "tired", "day": "2026-11-20"}, headers=h)
    client.post("/api/entries", files={"file": AUDIO}, data={"mood": "calm", "day": "2026-11-22"}, headers=h)

    s1 = client.get("/api/days/2026-11-20/story", headers=h).json()
    assert s1["ready"] and s1["mood"] == "tired"
    assert s1["text"].startswith("嗨，是我呀") and "有起有落" in s1["text"]
    # 缓存：内容不变，结果一样；改了文字就重新生成
    assert client.get("/api/days/2026-11-20/story", headers=h).json()["text"] == s1["text"]
    eid = client.get("/api/days/2026-11-20", headers=h).json()[0]["id"]
    client.patch(f"/api/entries/{eid}", json={"transcript": "我早上去爬山了，山顶风很大"}, headers=h)
    s2 = client.get("/api/days/2026-11-20/story", headers=h).json()
    assert "爬山" in s2["text"]
    assert client.get("/api/days/2026-11-21/story", headers=h).json()["text"] == ""

    tl = client.get("/api/timeline", headers=h).json()
    assert [d["day"] for d in tl] == ["2026-11-22", "2026-11-20"] and len(tl[1]["entries"]) == 2
    assert [d["day"] for d in client.get("/api/timeline", params={"before": "2026-11-22"}, headers=h).json()] == ["2026-11-20"]
    assert isinstance(client.get("/api/memories", headers=h).json(), list)
