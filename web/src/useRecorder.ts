import { useCallback, useEffect, useRef, useState } from 'react'

export type RecorderState = 'idle' | 'recording' | 'stopped'

export interface RecordedAudio { blob: Blob; url: string; durationMs: number; filename: string }

const CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

export function extFor(mime: string) {
  if (mime.includes('mp4')) return 'm4a'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mpeg')) return 'mp3'
  if (mime.includes('wav')) return 'wav'
  return 'webm'
}

/** 浏览器录音。注意：麦克风只在 HTTPS 或 localhost 下可用。 */
export function useRecorder() {
  const [state, setState] = useState<RecorderState>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [audio, setAudio] = useState<RecordedAudio | null>(null)
  const [error, setError] = useState('')
  const recorderRef = useRef<MediaRecorder | null>(null)
  const startRef = useRef(0)
  const timerRef = useRef<number | undefined>(undefined)

  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

  const reset = useCallback(() => {
    setAudio((a) => { if (a) URL.revokeObjectURL(a.url); return null })
    setElapsed(0)
    setState('idle')
    setError('')
  }, [])

  const start = useCallback(async () => {
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const mime = pickMime()
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const type = (rec.mimeType || mime || 'audio/webm').split(';')[0]
        const blob = new Blob(chunks, { type })
        setAudio({ blob, url: URL.createObjectURL(blob), durationMs: Date.now() - startRef.current, filename: `recording.${extFor(type)}` })
        setState('stopped')
      }
      recorderRef.current = rec
      startRef.current = Date.now()
      rec.start(1000)
      setState('recording')
      timerRef.current = window.setInterval(() => setElapsed(Date.now() - startRef.current), 500)
    } catch (e) {
      const name = (e as DOMException).name
      setError(name === 'NotAllowedError' ? '没有麦克风权限，请在浏览器设置里允许使用麦克风。' : '无法开始录音：' + (e as Error).message)
    }
  }, [])

  /** 不能录音时（或想用已有的录音），直接选一个音频文件。 */
  const loadFile = useCallback((file: File) => {
    setError('')
    if (!file.type.startsWith('audio/') && !file.type.startsWith('video/webm')) { setError('请选择音频文件'); return }
    const url = URL.createObjectURL(file)
    const done = (ms: number) => { setAudio({ blob: file, url, durationMs: ms, filename: file.name }); setState('stopped') }
    const probe = new Audio()
    probe.preload = 'metadata'
    probe.onloadedmetadata = () => done(Number.isFinite(probe.duration) ? probe.duration * 1000 : 0)
    probe.onerror = () => done(0)
    probe.src = url
  }, [])

  const stop = useCallback(() => {
    window.clearInterval(timerRef.current)
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [])

  useEffect(() => () => {
    window.clearInterval(timerRef.current)
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [])

  return { state, elapsed, audio, error, supported, start, stop, reset, loadFile, setAudio, setState }
}
