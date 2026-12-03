import { useCallback, useEffect, useRef, useState } from 'react'

/** 眨眼：每 3~6 秒眨一次。 */
export function useBlink() {
  const [blink, setBlink] = useState(false)
  useEffect(() => {
    let t: number
    const loop = () => {
      t = window.setTimeout(() => {
        setBlink(true)
        window.setTimeout(() => setBlink(false), 140)
        loop()
      }, 3000 + Math.random() * 3000)
    }
    loop()
    return () => window.clearTimeout(t)
  }, [])
  return blink
}

/**
 * 根据 <audio> 的实际音量驱动嘴巴张合（原声回放）。
 * 返回 0~1 的张嘴程度。
 */
export function useAudioMouth(audio: HTMLAudioElement | null) {
  const [open, setOpen] = useState(0)
  const ctxRef = useRef<AudioContext | null>(null)
  const sources = useRef(new WeakMap<HTMLAudioElement, AnalyserNode>())

  useEffect(() => {
    if (!audio) return
    let raf = 0
    let analyser = sources.current.get(audio)
    const start = () => {
      try {
        ctxRef.current ??= new AudioContext()
        const ctx = ctxRef.current
        if (ctx.state === 'suspended') ctx.resume()
        if (!analyser) {
          const src = ctx.createMediaElementSource(audio)
          analyser = ctx.createAnalyser()
          analyser.fftSize = 512
          src.connect(analyser)
          analyser.connect(ctx.destination)
          sources.current.set(audio, analyser)
        }
      } catch {
        analyser = undefined
      }
      const buf = new Uint8Array(analyser?.fftSize ?? 512)
      const tick = () => {
        if (analyser) {
          analyser.getByteTimeDomainData(buf)
          let sum = 0
          for (const v of buf) sum += ((v - 128) / 128) ** 2
          const rms = Math.sqrt(sum / buf.length)
          setOpen(Math.min(1, Math.max(0, (rms - 0.02) * 6)))
        } else {
          setOpen(0.3 + 0.3 * Math.sin(performance.now() / 90)) // 分析不可用时退回假动作
        }
        raf = requestAnimationFrame(tick)
      }
      tick()
    }
    const stop = () => { cancelAnimationFrame(raf); setOpen(0) }
    audio.addEventListener('play', start)
    audio.addEventListener('pause', stop)
    audio.addEventListener('ended', stop)
    return () => {
      stop()
      audio.removeEventListener('play', start)
      audio.removeEventListener('pause', stop)
      audio.removeEventListener('ended', stop)
    }
  }, [audio])

  return open
}

/** 用浏览器语音合成“卡通的我”念小结，同时让嘴巴动起来。 */
export function useSpeech() {
  const [speaking, setSpeaking] = useState(false)
  const [open, setOpen] = useState(0)
  const timer = useRef<number | undefined>(undefined)

  const stop = useCallback(() => {
    window.speechSynthesis?.cancel()
    window.clearInterval(timer.current)
    setSpeaking(false)
    setOpen(0)
  }, [])

  const speak = useCallback((text: string, onEnd?: () => void) => {
    if (!('speechSynthesis' in window) || !text) { onEnd?.(); return }
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'zh-CN'
    u.rate = 0.95
    u.pitch = 1.15
    u.onstart = () => {
      setSpeaking(true)
      timer.current = window.setInterval(() => setOpen(Math.random() * 0.9 + 0.1), 110)
    }
    u.onend = u.onerror = () => { window.clearInterval(timer.current); setSpeaking(false); setOpen(0); onEnd?.() }
    window.speechSynthesis.speak(u)
  }, [])

  /** 逐句朗读，onSentence 通知当前读到第几句（用于气泡字幕）。 */
  const speakSentences = useCallback((sentences: string[], onSentence: (i: number) => void, onEnd: () => void) => {
    let cancelled = false
    const next = (i: number) => {
      if (cancelled) return
      if (i >= sentences.length) { onEnd(); return }
      onSentence(i)
      speak(sentences[i], () => next(i + 1))
    }
    next(0)
    return () => { cancelled = true }
  }, [speak])

  useEffect(() => stop, [stop])
  return { speaking, open, speak, speakSentences, stop, supported: typeof window !== 'undefined' && 'speechSynthesis' in window }
}
