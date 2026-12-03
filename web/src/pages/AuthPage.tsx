import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import Avatar from '../avatar/Avatar'

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      if (mode === 'login') await login(email, password)
      else await register(email, password, name)
      navigate('/', { replace: true })
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <main className="container auth">
      <Avatar mood="happy" size={120} config={{ skin: '#ffd34d', hair: 'none', hair_color: '#1f1a17', eyes: 'round', brows: 'soft', accessory: 'none', cheeks: true, background: '#ffe7c2' }} />
      <h1>说说今天</h1>
      <p className="muted">每天一分钟，对着手机说说今天。<br />以后让卡通的自己，用“我”的口吻讲给你听。</p>
      <form onSubmit={submit} className="stack card">
        {mode === 'register' && <label>怎么称呼你<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} /></label>}
        {mode === 'login'
          ? <label>邮箱或用户名<input value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoCapitalize="none" /></label>
          : <label>邮箱<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>}
        <label>密码<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? '请稍候…' : mode === 'login' ? '登录' : '注册'}</button>
      </form>
      <p className="muted small">
        {mode === 'login' ? <>还没有账号？<Link to="/register">注册</Link></> : <>已有账号？<Link to="/login">登录</Link></>}
      </p>
    </main>
  )
}
