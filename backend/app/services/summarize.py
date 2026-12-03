"""把转写文字变成“卡通的我”讲述用的第一人称小结。

- mock：不调用外部服务，截取原文前几句。
- openai：调用兼容 OpenAI `/chat/completions` 的服务。
原则：只概括原话里有的内容，不编造。
"""

import re

import httpx

from ..config import Settings

MOOD_WORDS = {"happy": "开心", "calm": "平静", "sad": "难过", "angry": "生气", "tired": "累"}

PROMPT = """下面是一个人今天对着语音日记 App 说的话，他选的心情是“{mood}”。
请用第一人称、口语化、温暖的语气写 2~3 句话的小结，像他在给未来的自己讲今天发生了什么、心情怎么样。
只能概括原话里有的内容，不要编造细节，不要加标题和表情符号。

原话：
{text}"""


def _mock_summary(text: str, limit: int = 80) -> str:
    text = text.strip()
    if len(text) <= limit:
        return text
    sentences = re.split(r"(?<=[。！？!?])", text)
    out = ""
    for s in sentences:
        if len(out) + len(s) > limit:
            break
        out += s
    return out or text[:limit] + "…"


def summarize(text: str, mood: str, settings: Settings) -> str:
    if not text.strip():
        return ""
    if settings.llm_provider == "mock":
        return _mock_summary(text)
    if settings.llm_provider != "openai":
        raise RuntimeError(f"未知的 LLM_PROVIDER: {settings.llm_provider}")
    return chat(PROMPT.format(mood=MOOD_WORDS.get(mood, mood), text=text[:8000]), settings)


def chat(prompt: str, settings: Settings, temperature: float = 0.4) -> str:
    """调用兼容 OpenAI /chat/completions 的服务。"""
    if not settings.llm_api_key:
        raise RuntimeError("LLM_API_KEY 未配置")
    resp = httpx.post(
        f"{settings.llm_api_base.rstrip('/')}/chat/completions",
        headers={"Authorization": f"Bearer {settings.llm_api_key}"},
        json={"model": settings.llm_model, "messages": [{"role": "user", "content": prompt}], "temperature": temperature},
        timeout=120,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"].strip()
