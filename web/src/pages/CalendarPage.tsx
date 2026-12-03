import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type CalendarDay } from '../api'
import { moodOf } from '../avatar/options'

const pad = (n: number) => String(n).padStart(2, '0')
const WEEK = ['一', '二', '三', '四', '五', '六', '日']

export default function CalendarPage() {
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 })
  const [days, setDays] = useState<CalendarDay[]>([])
  const [error, setError] = useState('')
  const month = `${ym.y}-${pad(ym.m)}`

  useEffect(() => { api.calendar(month).then(setDays).catch((e) => setError(e.message)) }, [month])

  const byDay = new Map(days.map((d) => [d.day, d]))
  const first = new Date(ym.y, ym.m - 1, 1)
  const offset = (first.getDay() + 6) % 7 // 周一开头
  const count = new Date(ym.y, ym.m, 0).getDate()
  const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const shift = (d: number) => setYm(({ y, m }) => {
    const t = new Date(y, m - 1 + d, 1)
    return { y: t.getFullYear(), m: t.getMonth() + 1 }
  })
  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth() + 1

  return (
    <div className="stack-lg">
      <div className="row">
        <button onClick={() => shift(-1)} aria-label="上个月">‹</button>
        <h1>{ym.y} 年 {ym.m} 月</h1>
        <button onClick={() => shift(1)} disabled={isCurrent} aria-label="下个月">›</button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="calendar">
        {WEEK.map((w) => <div key={w} className="cal-head">{w}</div>)}
        {Array.from({ length: offset }, (_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const iso = `${month}-${pad(i + 1)}`
          const d = byDay.get(iso)
          const cls = `cal-cell${iso === todayIso ? ' today' : ''}${d ? ' has' : ''}`
          const inner = (<><span className="cal-num">{i + 1}</span><span className="cal-mood">{d ? moodOf(d.mood).emoji : ''}</span></>)
          return d ? <Link key={iso} to={`/day/${iso}`} className={cls}>{inner}</Link> : <div key={iso} className={cls}>{inner}</div>
        })}
      </div>
      <p className="muted small center-text">这个月记录了 {days.length} 天。点有表情的日子，让卡通的你讲给你听。</p>
    </div>
  )
}
