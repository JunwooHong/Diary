import { useState } from 'react'
import { api, audioUrl, type Entry } from '../api'
import { MOODS, moodOf } from '../avatar/options'

const statusText = { pending: '排队中…', processing: '正在整理成文字…', done: '', failed: '处理失败' }

export default function EntryCard({ entry, onChange, onDelete }: {
  entry: Entry; onChange: (e: Entry) => void; onDelete: (id: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(entry.transcript)
  const [error, setError] = useState('')
  const time = new Date(entry.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })

  async function patch(data: Parameters<typeof api.updateEntry>[1]) {
    try { onChange(await api.updateEntry(entry.id, data)) } catch (e) { setError((e as Error).message) }
  }

  return (
    <article className="card entry">
      <header className="row">
        <span className="muted small">{time}</span>
        <select value={entry.mood} onChange={(e) => patch({ mood: e.target.value as Entry['mood'] })} aria-label="心情" className="mood-select">
          {MOODS.map((m) => <option key={m.key} value={m.key}>{m.emoji} {m.label}</option>)}
        </select>
      </header>
      <audio controls preload="none" src={audioUrl(entry.id)} />
      {entry.status !== 'done' ? (
        <p className={entry.status === 'failed' ? 'error small' : 'muted small'}>
          {statusText[entry.status]} {entry.status === 'failed' && <button className="link" onClick={() => api.retryEntry(entry.id).then(onChange)}>重试</button>}
        </p>
      ) : editing ? (
        <div className="stack">
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row gap">
            <button className="primary" onClick={async () => { await patch({ transcript: text }); setEditing(false) }}>保存</button>
            <button onClick={() => setEditing(false)}>取消</button>
          </div>
        </div>
      ) : (
        <>
          <p className="transcript">{entry.transcript}</p>
          <div className="row gap">
            <button className="link small" onClick={() => setEditing(true)}>改文字</button>
            <button className="link small danger" onClick={() => {
              if (window.confirm(`删除这条${moodOf(entry.mood).label}的日记？删除后无法恢复。`)) api.deleteEntry(entry.id).then(() => onDelete(entry.id))
            }}>删除</button>
          </div>
        </>
      )}
      {error && <p className="error small">{error}</p>}
    </article>
  )
}
