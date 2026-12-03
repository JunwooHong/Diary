import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .api import account, admin, auth, entries, push
from .config import get_settings
from .migrate import run_migrations
from .api.admin import ensure_admin
from .services.reminders import reminder_loop

logging.basicConfig(level=logging.INFO)
settings = get_settings()

# 用 Alembic 建表/升级表结构；改模型后在 backend 目录运行 alembic revision --autogenerate -m "说明"
run_migrations()
ensure_admin()
settings.upload_dir.mkdir(parents=True, exist_ok=True)
if settings.secret_key == "change-me-in-production":
    logging.warning("SECRET_KEY 还是默认值，上线前一定要修改")


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(reminder_loop()) if settings.reminder_loop else None
    yield
    if task:
        task.cancel()


app = FastAPI(title=settings.app_name, version="1.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
for r in (auth.router, account.router, admin.router, entries.router, push.router):
    app.include_router(r)


@app.get("/api/health")
def health():
    return {"status": "ok", "asr": settings.asr_provider, "llm": settings.llm_provider}


# 生产环境下由后端直接托管前端构建产物（web/dist）
WEB_DIST = Path(__file__).resolve().parents[2] / "web" / "dist"
if WEB_DIST.exists():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not Found")
        candidate = WEB_DIST / full_path
        if full_path and candidate.is_file() and WEB_DIST in candidate.resolve().parents:
            return FileResponse(candidate)
        return FileResponse(WEB_DIST / "index.html")
