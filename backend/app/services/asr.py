"""语音转文字(ASR)。

- mock：开发和测试用，不调用任何外部服务。
- openai：调用兼容 OpenAI `/audio/transcriptions` 接口的服务
  （OpenAI Whisper，以及许多国内外提供兼容接口的平台）。
  返回带时间戳的分段，便于以后精确播放原声。

以后接入 FunASR 等本地模型，只需新增一个实现 `transcribe` 的类。
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

import httpx

from ..config import Settings


@dataclass
class TranscriptPiece:
    text: str
    start_ms: int
    end_ms: int | None


@dataclass
class TranscriptResult:
    text: str
    pieces: list[TranscriptPiece]
    duration_ms: int | None


class ASRProvider(Protocol):
    def transcribe(self, audio_path: Path, mime_type: str) -> TranscriptResult: ...


class MockASR:
    def transcribe(self, audio_path: Path, mime_type: str) -> TranscriptResult:
        size_kb = audio_path.stat().st_size // 1024
        text = f"（这是开发模式下的示例文字。录音大小约 {size_kb} KB。配置真实的语音识别服务后，这里会显示你说的话。）"
        return TranscriptResult(text=text, pieces=[TranscriptPiece(text, 0, None)], duration_ms=None)


class OpenAICompatibleASR:
    def __init__(self, settings: Settings):
        if not settings.asr_api_key:
            raise RuntimeError("ASR_API_KEY 未配置")
        self.settings = settings

    def transcribe(self, audio_path: Path, mime_type: str) -> TranscriptResult:
        s = self.settings
        with audio_path.open("rb") as f:
            resp = httpx.post(
                f"{s.asr_api_base.rstrip('/')}/audio/transcriptions",
                headers={"Authorization": f"Bearer {s.asr_api_key}"},
                files={"file": (audio_path.name, f, mime_type)},
                data={"model": s.asr_model, "language": s.asr_language, "response_format": "verbose_json"},
                timeout=300,
            )
        resp.raise_for_status()
        data = resp.json()
        pieces = [
            TranscriptPiece(seg["text"].strip(), int(seg["start"] * 1000), int(seg["end"] * 1000))
            for seg in data.get("segments") or []
            if seg.get("text", "").strip()
        ]
        text = (data.get("text") or "").strip()
        if not pieces and text:
            pieces = [TranscriptPiece(text, 0, None)]
        duration = data.get("duration")
        return TranscriptResult(text=text, pieces=pieces, duration_ms=int(duration * 1000) if duration else None)


def get_asr(settings: Settings) -> ASRProvider:
    match settings.asr_provider:
        case "mock":
            return MockASR()
        case "openai":
            return OpenAICompatibleASR(settings)
        case other:
            raise RuntimeError(f"未知的 ASR_PROVIDER: {other}")
