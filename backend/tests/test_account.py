import io
import json
import zipfile
from pathlib import Path

from sqlalchemy import create_engine, inspect, text

from app.db import SessionLocal
from app.models import DayStory, Entry, PushSubscription

from .conftest import AUDIO, register


def test_export_all(client):
    h, _ = register(client, "export@example.com")
    client.post("/api/entries", files={"file": AUDIO}, data={"mood": "happy", "day": "2026-02-01"}, headers=h)
    client.post("/api/entries", files={"file": AUDIO}, data={"mood": "sad", "day": "2026-02-01"}, headers=h)
    client.post("/api/entries", files={"file": AUDIO}, data={"mood": "calm", "day": "2026-02-03"}, headers=h)
    assert client.get("/api/days/2026-02-01/story", headers=h).json()["text"]

    r = client.get("/api/me/export", headers=h)
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    assert "attachment" in r.headers["content-disposition"]
    zf = zipfile.ZipFile(io.BytesIO(r.content))
    names = zf.namelist()
    assert "diary.md" in names and "diary.json" in names
    assert len([n for n in names if n.startswith("audio/")]) == 3
    data = json.loads(zf.read("diary.json"))
    assert data["profile"]["email"] == "export@example.com"
    assert [e["day"] for e in data["entries"]] == ["2026-02-01", "2026-02-01", "2026-02-03"]
    assert data["stories"][0]["day"] == "2026-02-01"
    md = zf.read("diary.md").decode()
    assert "## 2026-02-01" in md and "开心" in md
    assert zf.read(data["entries"][0]["audio"]) == AUDIO[1]

    assert client.get("/api/me/export").status_code == 401


def test_delete_account(client):
    h, _ = register(client, "bye@example.com")
    other, _ = register(client, "stay@example.com")
    eid = client.post("/api/entries", files={"file": AUDIO}, data={"day": "2026-03-01"}, headers=h).json()["id"]
    keep = client.post("/api/entries", files={"file": AUDIO}, headers=other).json()["id"]
    client.get("/api/days/2026-03-01/story", headers=h)
    client.post("/api/push/subscribe", json={"endpoint": "https://push.example/bye", "keys": {"p256dh": "k", "auth": "a"}}, headers=h)
    with SessionLocal() as db:
        audio = Path(db.get(Entry, eid).audio_path)
        uid = db.get(Entry, eid).user_id
    assert audio.exists()

    assert client.request("DELETE", "/api/me", json={"password": "wrong-pass"}, headers=h).status_code == 403
    assert client.request("DELETE", "/api/me", json={"password": "password123"}, headers=h).status_code == 204

    assert not audio.exists()
    assert client.get("/api/me", headers=h).status_code == 401
    assert client.post("/api/auth/login", json={"email": "bye@example.com", "password": "password123"}).status_code == 401
    with SessionLocal() as db:
        assert db.get(Entry, eid) is None
        assert db.query(DayStory).filter_by(user_id=uid).count() == 0
        assert db.query(PushSubscription).filter_by(user_id=uid).count() == 0
    # 别人的日记不受影响
    assert client.get(f"/api/entries/{keep}", headers=other).status_code == 200
    # 同一邮箱可以重新注册
    register(client, "bye@example.com")


def test_migrations_upgrade_legacy_db(tmp_path, monkeypatch):
    """旧版用 create_all 建的库：自动标记为 0001 并升级；全新空库：直接建表。"""
    from app import migrate
    HEAD = "0002"

    from alembic import command

    # 模拟 V1.1 的库：只有初始表结构，没有 alembic_version
    legacy = create_engine(f"sqlite:///{tmp_path}/legacy.db")
    cfg = migrate.alembic_config()
    with legacy.begin() as c:
        cfg.attributes["connection"] = c
        command.upgrade(cfg, migrate.INITIAL_REVISION)
        c.execute(text("DROP TABLE alembic_version"))
    with legacy.begin() as c:
        c.execute(text("INSERT INTO users (email, hashed_password, display_name, timezone, reminder_enabled, reminder_time, created_at) "
                       "VALUES ('old@example.com', 'x', '老用户', 'Asia/Shanghai', 1, '21:00', '2026-01-01')"))
    fresh = create_engine(f"sqlite:///{tmp_path}/fresh.db")

    for eng in (legacy, fresh):
        monkeypatch.setattr(migrate, "engine", eng)
        migrate.run_migrations()
        migrate.run_migrations()  # 重复执行也没问题
        insp = inspect(eng)
        assert {"users", "entries", "day_stories", "push_subscriptions", "alembic_version"} <= set(insp.get_table_names())
        with eng.connect() as c:
            assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == HEAD
    with legacy.connect() as c:
        assert c.execute(text("SELECT email, is_admin FROM users")).one() == ("old@example.com", 0)


def test_admin_login_and_stats(client):
    # 本地开发默认管理员：admin / admin123，不需要邮箱
    r = client.post("/api/auth/login", json={"email": "admin", "password": "admin123"})
    assert r.status_code == 200, r.text
    ha = {"Authorization": f"Bearer {r.json()['access_token']}"}
    me = client.get("/api/me", headers=ha).json()
    assert me["is_admin"] is True and me["email"] == "admin"
    stats = client.get("/api/admin/stats", headers=ha).json()
    assert stats["users"] >= 1 and "entries" in stats

    assert client.post("/api/auth/login", json={"email": "admin", "password": "wrong"}).status_code == 401
    h, _ = register(client, "normal@example.com")
    assert client.get("/api/me", headers=h).json()["is_admin"] is False
    assert client.get("/api/admin/stats", headers=h).status_code == 403
    # 普通注册不能抢注 admin 这个用户名
    assert client.post("/api/auth/register", json={"email": "admin", "password": "password123", "display_name": "x"}).status_code == 422
