from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), env_file_encoding="utf-8", extra="ignore")

    app_name: str = "说说今天"
    database_url: str = "sqlite:///./data/app.db"
    data_dir: Path = Path("./data")
    upload_dir: Path = Path("./data/uploads")
    max_upload_mb: int = 50

    # 认证
    secret_key: str = "change-me-in-production"
    access_token_expire_minutes: int = 60 * 24 * 30

    # 语音转文字：mock（开发用）或 openai（兼容 OpenAI /audio/transcriptions 的服务）
    asr_provider: str = "mock"
    asr_api_base: str = "https://api.openai.com/v1"
    asr_api_key: str = ""
    asr_model: str = "whisper-1"
    asr_language: str = "zh"

    # 生成“卡通的我”讲述用的摘要：mock 或 openai（兼容 /chat/completions 的服务）
    llm_provider: str = "mock"
    llm_api_base: str = "https://api.openai.com/v1"
    llm_api_key: str = ""
    llm_model: str = "gpt-4o-mini"

    # Web Push 提醒。不填时首次启动会自动生成并保存到 data_dir/vapid.json
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@example.com"
    reminder_loop: bool = True

    cors_origins: str = "http://localhost:5173"

    # 管理员账号：用用户名登录，不需要邮箱。
    # ADMIN_PASSWORD 留空时：本地开发（SECRET_KEY 还是默认值）自动用 admin123；正式部署则不创建管理员。
    admin_username: str = "admin"
    admin_password: str = ""

    @property
    def is_dev(self) -> bool:
        return self.secret_key == "change-me-in-production"

    @property
    def effective_admin_password(self) -> str:
        return self.admin_password or ("admin123" if self.is_dev else "")


@lru_cache
def get_settings() -> Settings:
    return Settings()
