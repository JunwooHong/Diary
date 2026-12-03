import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, formatDay, type Entry, type Memory } from '../api'
import { useAuth } from '../auth'
import Avatar from '../avatar/AvatarView'
import { MOODS, moodOf, type Mood } from '../avatar/options'
import AppBar from '../components/AppBar'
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
  const [memories, setMemories] = useState<Memory[]>([])
  const rec = useRecorder()
  const blink = useBlink()

  const load = useCallback(() => api.today().then((t) => { setDay(t.day); setEntries(t.entries) }).catch((e) => setError(e.message)), [])
  useEffect(() => { load(); api.memories().then(setMemories).catch(() => {}) }, [load])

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
    <>
      <AppBar title="说说今天" />
      <section className="hero">
        <div className="hero-inner">
          <Avatar config={user?.avatar} mood={faceMood} blink={blink} size={140} mouthOpen={rec.state === 'recording' ? 0.15 : 0} className="avatar-big" />
          <p className="hero-date">{day && formatDay(day)}</p>
          <h2 className="hero-title">{greeting(user?.display_name ?? '')}</h2>
          <p className="hero-sub">{entries.length ? '还有什么想说的吗？' : '今天过得怎么样？跟我说说吧。'}</p>
        </div>
      </section>
      <main className="container stack-lg">
      <div className="card recorder">
        {rec.state === 'idle' && (rec.supported ? (
          <>
            <button className="rec-button" onClick={rec.start} aria-label="开始录音"><span className="dot" /></button>
            <p className="muted small">说说发生了什么、心情怎么样，一两分钟就够</p>
          </>
        ) : <p className="notice">这里不能直接录音（需要通过 HTTPS 打开网页）。可以选一段手机里的录音：</p>)}
        {rec.state === 'idle' && (
          <label className="file-pick">
            选一段录音文件
            <input type="file" accept="audio/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) rec.loadFile(f); e.target.value = '' }} />
          </label>
        )}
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

      {memories.length > 0 && (
        <section className="stack">
          <h2 className="section-title">那年今日</h2>
          {memories.map((m) => (
            <Link key={m.day} to={`/day/${m.day}`} className="card memory">
              <div className="row"><strong>{m.label}</strong><span>{moodOf(m.mood).emoji}</span></div>
              <p className="muted small">{m.preview || '点开听听那天的我怎么说'}</p>
            </Link>
          ))}
        </section>
      )}

      {entries.length > 0 && (
        <section className="stack">
          <h2 className="section-title">今天的记录</h2>
          {entries.map((e) => (
            <EntryCard key={e.id} entry={e}
              onChange={(u) => setEntries((p) => p.map((x) => (x.id === u.id ? u : x)))}
              onDelete={(id) => setEntries((p) => p.filter((x) => x.id !== id))} />
          ))}
        </section>
      )}
      </main>
    </>
  )
}
