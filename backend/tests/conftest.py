import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ.update(
    DATABASE_URL=f"sqlite:///{_tmp}/test.db", DATA_DIR=_tmp, UPLOAD_DIR=f"{_tmp}/uploads",
    ASR_PROVIDER="mock", LLM_PROVIDER="mock", REMINDER_LOOP="false",
)

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session")
def client():
    return TestClient(app)


def register(client, email, tz="Europe/Budapest"):
    r = client.post("/api/auth/register", json={"email": email, "password": "password123", "display_name": "小明", "timezone": tz})
    assert r.status_code == 201, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, token


AUDIO = ("a.webm", b"\x1a\x45\xdf\xa3" + b"0" * 3000, "audio/webm;codecs=opus")
