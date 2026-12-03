import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, audioUrl, formatDay, type Entry } from '../api'
import { useAuth } from '../auth'
import Avatar from '../avatar/Avatar'
import { moodOf } from '../avatar/options'
import { useAudioMouth, useBlink, useSpeech } from '../avatar/useTalking'
import EntryCard from '../components/EntryCard'

type Mode = 'voice' | 'cartoon'

export default function DayPage() {
  const { day = '' } = useParams()
  const { user } = useAuth()
  const [entries, setEntries] = useState<Entry[]>([])
  const [error, setError] = useState('')
  const [mode, setMode] = useState<Mode>('voice')
  const [playing, setPlaying] = useState<number | null>(null) // 正在讲第几条
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null)
  const playingRef = useRef<number | null>(null)
  const blink = useBlink()
  const voiceMouth = useAudioMouth(audioEl)
  const tts = useSpeech()

  useEffect(() => { api.day(day).then(setEntries).catch((e) => setError(e.message)) }, [day])

  const ready = entries.filter((e) => e.status === 'done')
  const current = playing !== null ? ready[playing] : null
  const mood = current?.mood ?? entries.at(-1)?.mood ?? 'calm'

  function stop() {
    playingRef.current = null
    setPlaying(null)
    audioEl?.pause()
    tts.stop()
  }

  function playAt(i: number) {
    if (i >= ready.length) { stop(); return }
    playingRef.current = i
    setPlaying(i)
    const e = ready[i]
    if (mode === 'cartoon') {
      const intro = i === 0 ? `这一天，我的心情是${moodOf(e.mood).label}。` : ''
      tts.speak(intro + (e.summary || e.transcript), () => { if (playingRef.current === i) playAt(i + 1) })
    } else if (audioEl) {
      audioEl.src = audioUrl(e.id)
      audioEl.onended = () => { if (playingRef.current === i) playAt(i + 1) }
      audioEl.play().catch((err) => { setError('无法播放：' + err.message); stop() })
    }
  }

  const mouth = mode === 'cartoon' ? tts.open : voiceMouth
  const subtitle = current ? (mode === 'cartoon' ? current.summary || current.transcript : current.transcript) : ''

  return (
    <div className="stack-lg">
      <Link to="/calendar" className="muted small">← 回到日历</Link>
      <div className="center-col">
        <h1>{formatDay(day)}</h1>
        <div className="stage">
          <Avatar config={user?.avatar} mood={mood} mouthOpen={mouth} blink={blink} size={210} className={playing !== null ? 'avatar-big talking' : 'avatar-big'} />
          {subtitle && <p className="bubble">{subtitle}</p>}
        </div>

        {ready.length > 0 ? (
          <>
            <div className="segmented">
              <button className={mode === 'voice' ? 'active' : ''} onClick={() => { stop(); setMode('voice') }}>我的原声</button>
              <button className={mode === 'cartoon' ? 'active' : ''} onClick={() => { stop(); setMode('cartoon') }} disabled={!tts.supported}>卡通配音</button>
            </div>
            {playing === null
              ? <button className="primary big-button" onClick={() => playAt(0)}>▶ 讲给我听</button>
              : <button className="big-button" onClick={stop}>■ 停下</button>}
            <p className="muted small">{mode === 'voice' ? '播放你当天的原声，卡通的你会跟着说话' : '卡通的你用第一人称把那天概括一遍'}</p>
          </>
        ) : <p className="muted">{entries.length ? '这一天的录音还在整理中…' : '这一天没有记录。'}</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {/* 隐藏的播放器，用来驱动口型 */}
      <audio ref={setAudioEl} hidden />

      <section className="stack">
        <h2>这一天的 {entries.length} 条记录</h2>
        {entries.map((e) => (
          <EntryCard key={e.id} entry={e}
            onChange={(u) => setEntries((p) => p.map((x) => (x.id === u.id ? u : x)))}
            onDelete={(id) => setEntries((p) => p.filter((x) => x.id !== id))} />
        ))}
      </section>
    </div>
  )
}
