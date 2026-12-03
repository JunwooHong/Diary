import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, dayParts, type CalendarDay, type TimelineDay } from '../api'
import { moodOf } from '../avatar/options'
import AppBar from '../components/AppBar'

const pad = (n: number) => String(n).padStart(2, '0')
const WEEK = ['一', '二', '三', '四', '五', '六', '日']

function Timeline() {
  const [days, setDays] = useState<TimelineDay[] | null>(null)
  const [more, setMore] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (before?: string) => {
    try {
      const page = await api.timeline(before)
      setDays((prev) => [...(before ? prev ?? [] : []), ...page])
      setMore(page.length === 10)
    } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { load() }, [load])

  if (error) return <p className="error">{error}</p>
  if (!days) return <p className="muted center">正在加载…</p>
  if (!days.length) return <p className="muted center">还没有日记。回到“今天”，说说今天吧。</p>

  let lastMonth = ''
  return (
    <div className="timeline">
      {days.map((d) => {
        const p = dayParts(d.day)
        const header = p.month !== lastMonth ? <h2 className="month-label" key={`m${d.day}`}>{p.month}</h2> : null
        lastMonth = p.month
        const text = d.entries.map((e) => e.summary || e.transcript).filter(Boolean).join(' ')
        return (
          <div key={d.day}>
            {header}
            <Link to={`/day/${d.day}`} className="tl-row">
              <div className="tl-date"><strong>{p.day}</strong><span>{p.weekday}</span></div>
              <div className="tl-card">
                <div className="row">
                  <span className="mood-chip">{moodOf(d.mood).emoji} {moodOf(d.mood).label}</span>
                  <span className="muted small">{d.entries.length} 段录音</span>
                </div>
                <p className="tl-text">{text || '正在整理成文字…'}</p>
              </div>
            </Link>
          </div>
        )
      })}
      {more && <button className="ghost" onClick={() => load(days.at(-1)?.day)}>加载更早的日记</button>}
    </div>
  )
}

function Calendar() {
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 })
  const [days, setDays] = useState<CalendarDay[]>([])
  const month = `${ym.y}-${pad(ym.m)}`
  useEffect(() => { api.calendar(month).then(setDays).catch(() => setDays([])) }, [month])

  const byDay = new Map(days.map((d) => [d.day, d]))
  const offset = (new Date(ym.y, ym.m - 1, 1).getDay() + 6) % 7
  const count = new Date(ym.y, ym.m, 0).getDate()
  const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth() + 1
  const shift = (n: number) => setYm(({ y, m }) => { const t = new Date(y, m - 1 + n, 1); return { y: t.getFullYear(), m: t.getMonth() + 1 } })
  const moodCount = days.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.mood]: (acc[d.mood] ?? 0) + 1 }), {})

  return (
    <div className="stack">
      <div className="card">
        <div className="row">
          <button className="ghost" onClick={() => shift(-1)} aria-label="上个月">‹</button>
          <strong>{ym.y} 年 {ym.m} 月</strong>
          <button className="ghost" onClick={() => shift(1)} disabled={isCurrent} aria-label="下个月">›</button>
        </div>
        <div className="calendar">
          {WEEK.map((w) => <div key={w} className="cal-head">{w}</div>)}
          {Array.from({ length: offset }, (_, i) => <div key={`e${i}`} />)}
          {Array.from({ length: count }, (_, i) => {
            const iso = `${month}-${pad(i + 1)}`
            const d = byDay.get(iso)
            const cls = `cal-cell${iso === todayIso ? ' today' : ''}${d ? ' has' : ''}`
            const inner = <><span className="cal-num">{i + 1}</span><span className="cal-mood">{d ? moodOf(d.mood).emoji : ''}</span></>
            return d ? <Link key={iso} to={`/day/${iso}`} className={cls}>{inner}</Link> : <div key={iso} className={cls}>{inner}</div>
          })}
        </div>
      </div>
      <div className="card">
        <h3>这个月的心情</h3>
        {days.length === 0 ? <p className="muted small">这个月还没有记录。</p> : (
          <div className="mood-stats">
            {Object.entries(moodCount).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
              <div key={k} className="mood-stat">
                <span>{moodOf(k).emoji}</span>
                <div className="bar"><div style={{ width: `${(n / days.length) * 100}%` }} /></div>
                <span className="muted small">{n} 天</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function JournalPage() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'calendar' ? 'calendar' : 'timeline'
  return (
    <>
      <AppBar title="我的日记" />
      <main className="container stack-lg">
        <div className="segmented full">
          <button className={view === 'timeline' ? 'active' : ''} onClick={() => setParams({})}>时间线</button>
          <button className={view === 'calendar' ? 'active' : ''} onClick={() => setParams({ view: 'calendar' })}>日历</button>
        </div>
        {view === 'timeline' ? <Timeline /> : <Calendar />}
      </main>
    </>
  )
}
