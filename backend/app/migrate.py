"""启动时自动执行数据库迁移（Alembic）。

V1 / V1.1 的数据库是用 create_all 建的表，没有 alembic_version。
遇到这种老库，先标记为初始版本 0001（表结构与之一致），再升级到最新。
"""

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from .db import engine

BACKEND_DIR = Path(__file__).resolve().parents[1]
INITIAL_REVISION = "0001"
log = logging.getLogger(__name__)


def alembic_config() -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    cfg.attributes["configure_logger"] = False  # 不覆盖应用自己的日志配置
    return cfg


def run_migrations() -> None:
    cfg = alembic_config()
    with engine.begin() as conn:
        cfg.attributes["connection"] = conn
        tables = set(inspect(conn).get_table_names())
        if "users" in tables and "alembic_version" not in tables:
            log.info("检测到旧版数据库（create_all 建表），标记为迁移版本 %s", INITIAL_REVISION)
            command.stamp(cfg, INITIAL_REVISION)
        command.upgrade(cfg, "head")
