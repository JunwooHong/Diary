# 说说今天 · Voice Diary

每天一分钟的语音日记。到点手机提醒你：“今天过得怎么样？”你对着手机说说发生了什么、心情如何。
以后翻回某一天，**你自己捏的卡通形象**会把那天的事讲给你听。

> 当前版本：**V1.3**（3D 小人原型）。路线图和已知限制见 [docs/PROGRESS.md](docs/PROGRESS.md)。

## 功能（V1）

- **3D 小人（原型）**：QQ秀式的 Q 版全身小人，可换衣服、转着看，会随心情换表情和动作
- **卡通形象编辑器**：肤色（黄脸、白皙、自然、深色……）、9 种发型、发色、眼睛、眉毛、配饰、背景；会眨眼，会随心情换表情
- **今日录音**：大按钮一键录音 → 选心情（开心 / 平静 / 难过 / 生气 / 累了）→ 存进今天；一天可以录多条
- **自动整理**：后台语音转文字，并生成第一人称的小结
- **卡通的我讲给你听**：点开某一天，卡通形象用第一人称“我”把那天发生的事和心情讲一遍，
  一句一句朗读，气泡里同步显示，嘴巴跟着动；下面还能听当天的原声
- **时间线 + 日历 + 那年今日**：按日期浏览日记，看每月心情分布，首页回顾一周前/一个月前/一年前
- **每日提醒**：自定义提醒时间；当天已经记录过就不提醒（Web Push，需要 HTTPS）
- 可以修改文字、改心情、删除日记；每个人只能看到自己的日记
- **导出 / 注销**：一键打包下载全部日记（文字 + 原声）；注销账号会删除所有数据
- **管理员账号**：本地开发直接用 `admin` / `admin123` 登录（不用邮箱），设置页可看全站统计（只有数字，看不到日记内容）

## 项目结构

```
backend/            FastAPI
  app/api/          auth（含个人设置/头像）、entries（日记/日历）、push（推送订阅）
  app/services/     asr 语音识别、summarize 小结、processing 流水线、reminders 每日提醒
  tests/            pytest
web/                React + TypeScript + Vite（手机优先，可添加到主屏幕）
  src/avatar/       SVG 卡通形象、表情、口型与语音合成
  public/sw.js      Service Worker：接收提醒推送
docs/PROGRESS.md    进度与路线图
```

## 本地开发

```bash
cd backend                                     # 需要 Python 3.10+
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000    # 接口文档 http://localhost:8000/docs
pytest

cd web                                        # 另开一个终端
npm install
npm run dev                                   # http://localhost:5173
```

默认使用 SQLite，语音识别和小结都是 mock（不调用外部服务，显示示例文字）。
启动时会自动执行数据库迁移（Alembic）。改了 `app/models.py` 后运行 `alembic revision --autogenerate -m "说明"`。

## Docker（PostgreSQL）

```bash
cp .env.example .env    # 修改 SECRET_KEY 和 ADMIN_PASSWORD，按需配置 ASR / LLM
docker compose up --build
```

## 接入真实的语音识别和小结

在 `.env` 里设置 `ASR_PROVIDER=openai`、`LLM_PROVIDER=openai` 以及对应的 `*_API_BASE`、`*_API_KEY`、`*_MODEL`。
任何兼容 OpenAI 接口的服务都可以用。

## 在手机上使用

- 浏览器只允许在 **HTTPS 或 localhost** 下使用麦克风和推送通知。部署到有 HTTPS 的服务器，
  或者用 `cloudflared tunnel --url http://localhost:8000` 临时生成 HTTPS 地址。
- **iPhone**：用 Safari 打开 → 分享 →“添加到主屏幕”，从主屏幕打开后才能收到提醒（iOS 16.4+）。
- **Android**：Chrome 直接打开即可开启通知。
