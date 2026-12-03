"""“卡通的我”讲述稿：把某一天的所有录音，整理成卡通形象用第一人称讲出来的一段话。

卡通形象就是用户自己，所以它说的“我”就是用户本人，像在跟现在的自己聊天：
“还记得那天吗？那天早上我……后来……那天我挺开心的。”

- mock：不调用外部服务，按时段把原话串起来（原话本身就是第一人称）。
- openai：调用兼容 /chat/completions 的服务，重新组织成口语化的讲述。
结果按“当天内容签名”缓存，日记有改动才重新生成。
"""

import hashlib
import json
from datetime import date, datetime
from zoneinfo import ZoneInfo

from ..config import Settings
from ..models import Entry
from .summarize import MOOD_WORDS, chat

PROMPT = """你是用户亲手捏出来的卡通形象，也就是“另一个他自己”。
现在用户点开了 {date} 这一天的日记，请你用第一人称“我”，把这一天讲给他听。

要求：
- “我”指的就是用户本人，像跟老朋友聊天一样自然、口语化，可以用“那天……”“后来……”“还记得吗”
- 按时间顺序讲清楚发生了什么，最后说说那天的心情
- 只能使用下面录音里出现过的内容，不要编造人名、地点和细节
- 150~350 字，不要标题、不要列表、不要表情符号

这一天的录音（按时间先后）：
{entries}"""


def _period(dt: datetime) -> str:
    h = dt.hour
    return "凌晨" if h < 6 else "早上" if h < 11 else "中午" if h < 14 else "下午" if h < 18 else "晚上"


def _local(e: Entry, tz: str) -> datetime:
    created = e.created_at if e.created_at.tzinfo else e.created_at.replace(tzinfo=ZoneInfo("UTC"))
    return created.astimezone(ZoneInfo(tz))


def signature(entries: list[Entry]) -> str:
    raw = json.dumps([[e.id, e.mood, e.transcript] for e in entries], ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()[:32]


def date_words(d: date) -> str:
    return f"{d.month}月{d.day}日"


def mock_story(day: date, entries: list[Entry], tz: str) -> str:
    parts = [f"嗨，是我呀。我来讲讲{date_words(day)}这一天吧。"]
    for i, e in enumerate(entries):
        text = e.transcript.strip().rstrip("。") + "。"
        lead = _period(_local(e, tz))
        parts.append(f"{'那天' if i == 0 else '后来，'}{lead}，{text}")
    moods = [MOOD_WORDS.get(e.mood, "平静") for e in entries]
    last = moods[-1]
    if len(set(moods)) > 1:
        parts.append(f"那天的心情有起有落，最后是{last}的。")
    else:
        parts.append(f"那天我的心情是{last}的。")
    return "".join(parts)


def build_story(day: date, entries: list[Entry], tz: str, settings: Settings) -> str:
    done = [e for e in entries if e.transcript.strip()]
    if not done:
        return ""
    if settings.llm_provider == "mock":
        return mock_story(day, done, tz)
    lines = [
        f"[{_local(e, tz).strftime('%H:%M')}，心情：{MOOD_WORDS.get(e.mood, e.mood)}] {e.transcript.strip()}" for e in done
    ]
    return chat(PROMPT.format(date=date_words(day), entries="\n".join(lines)[:12000]), settings, temperature=0.6)
