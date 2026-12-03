import { useCallback, useEffect, useState } from 'react'
import { api, formatDay, type Entry } from '../api'
import { useAuth } from '../auth'
import Avatar from '../avatar/Avatar'
import { MOODS, type Mood } from '../avatar/options'
import { useBlink } from '../avatar/useTalking'
import EntryCard from '../components/EntryCard'
import { useRecorder } from '../useRecorder'

function clock(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function greeting(name: string) {
  const h = new Date().getHours()
  const when = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'
  return `${when}，${name}`
}

export default function TodayPage() {
  const { user } = useAuth()
  const [day, setDay] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [mood, setMood] = useState<Mood | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const rec = useRecorder()
  const blink = useBlink()

  const load = useCallback(() => api.today().then((t) => { setDay(t.day); setEntries(t.entries) }).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])

  const pending = entries.some((e) => e.status === 'pending' || e.status === 'processing')
  useEffect(() => {
    if (!pending) return
    const id = setInterval(load, 3000)
    return () => clearInterval(id)
  }, [pending, load])

  async function save() {
    if (!rec.audio || !mood) return
    setSaving(true); setError('')
    try {
      const e = await api.createEntry(rec.audio.blob, rec.audio.filename, mood, rec.audio.durationMs)
      setEntries((prev) => [...prev, e])
      rec.reset(); setMood(null)
    } catch (e) { setError((e as Error).message + '。录音还在，可以再试一次。') } finally { setSaving(false) }
  }

  const faceMood: Mood = mood ?? (rec.state === 'recording' ? 'calm' : entries.at(-1)?.mood ?? 'happy')

  return (
    <div className="stack-lg">
      <div className="center-col">
        <p className="muted small">{day && formatDay(day)}</p>
        <Avatar config={user?.avatar} mood={faceMood} blink={blink} size={150} mouthOpen={rec.state === 'recording' ? 0.15 : 0} />
        <h1>{greeting(user?.display_name ?? '')}</h1>
        <p className="muted">{entries.length ? '还有什么想说的吗？' : '今天过得怎么样？跟我说说吧。'}</p>
      </div>

      <div className="recorder">
        {rec.state === 'idle' && (rec.supported ? (
          <>
            <button className="rec-button" onClick={rec.start} aria-label="开始录音"><span className="dot" /></button>
            <p className="muted small">说说发生了什么、心情怎么样，一两分钟就够</p>
          </>
        ) : <p className="notice">这个浏览器不能直接录音（需要通过 HTTPS 打开网页）。</p>)}
        {rec.state === 'recording' && (
          <>
            <button className="rec-button recording" onClick={rec.stop} aria-label="停止录音"><span className="square" /></button>
            <p className="timer">{clock(rec.elapsed)}</p>
            <p className="muted small">说完了点一下停止</p>
          </>
        )}
        {rec.state === 'stopped' && rec.audio && (
          <div className="card stack review">
            <audio controls src={rec.audio.url} />
            <p><strong>现在的心情是？</strong></p>
            <div className="mood-row">
              {MOODS.map((m) => (
                <button key={m.key} className={mood === m.key ? 'mood active' : 'mood'} onClick={() => setMood(m.key)}>
                  {m.emoji}<span>{m.label}</span>
                </button>
              ))}
            </div>
            <button className="primary" onClick={save} disabled={!mood || saving}>{saving ? '正在保存…' : mood ? '存进今天' : '先选一个心情'}</button>
            <button onClick={() => { rec.reset(); setMood(null) }} disabled={saving}>重新录</button>
          </div>
        )}
        {(rec.error || error) && <p className="error">{rec.error || error}</p>}
      </div>

      {entries.length > 0 && (
        <section className="stack">
          <h2>今天的记录</h2>
          {entries.map((e) => (
            <EntryCard key={e.id} entry={e}
              onChange={(u) => setEntries((p) => p.map((x) => (x.id === u.id ? u : x)))}
              onDelete={(id) => setEntries((p) => p.filter((x) => x.id !== id))} />
          ))}
        </section>
      )}
    </div>
  )
}
