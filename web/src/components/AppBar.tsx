import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BackIcon } from './Icons'

/** 顶部青绿色标题栏。 */
export default function AppBar({ title, back, right }: { title: ReactNode; back?: string; right?: ReactNode }) {
  return (
    <header className="appbar">
      {back ? <Link to={back} className="appbar-btn" aria-label="返回"><BackIcon /></Link> : <span className="appbar-btn" />}
      <h1>{title}</h1>
      <span className="appbar-btn">{right}</span>
    </header>
  )
}
