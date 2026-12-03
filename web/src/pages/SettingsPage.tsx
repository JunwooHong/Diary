import { useEffect, useState } from 'react'
import { api } from '../api'
import AppBar from '../components/AppBar'
import { useAuth } from '../auth'
import { currentSubscription, enablePush, pushSupported } from '../push'

export default function SettingsPage() {
  const { user, setUser, logout } = useAuth()
  const [name, setName] = useState(user?.display_name ?? '')
  const [time, setTime] = useState(user?.reminder_time ?? '21:00')
  const [enabled, setEnabled] = useState(user?.reminder_enabled ?? true)
  const [pushOn, setPushOn] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => { currentSubscription().then((s) => setPushOn(!!s)) }, [])

  async function save() {
    setMsg(''); setError('')
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      setUser(await api.updateMe({ display_name: name, reminder_time: time, reminder_enabled: enabled, timezone: tz }))
      setMsg('已保存')
    } catch (e) { setError((e as Error).message) }
  }

  async function turnOnPush() {
    setMsg(''); setError('')
    try {
      const err = await enablePush()
      if (err) setError(err)
      else { setPushOn(true); setMsg('这台设备已开启通知') }
    } catch (e) { setError('开启失败：' + (e as Error).message) }
  }

  async function testPush() {
    setMsg(''); setError('')
    try {
      const { sent } = await api.pushTest()
      setMsg(sent ? '测试通知已发出，留意一下手机' : '还没有可用的设备，请先开启通知')
    } catch (e) { setError((e as Error).message) }
  }

  return (
    <>
      <AppBar title="设置" />
      <main className="container stack-lg">
      <section className="card stack">
        <label>怎么称呼你<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></label>
        <label className="check"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />每天提醒我记录</label>
        <label>提醒时间<input type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={!enabled} /></label>
        <p className="muted small">时区：{user?.timezone}。如果当天已经记录过，就不会再提醒。</p>
        <button className="primary" onClick={save}>保存</button>
      </section>

      <section className="card stack">
        <h3>这台设备的通知</h3>
        {pushOn ? <p className="success">已开启</p> : (
          <>
            <p className="muted small">要收到每日提醒，需要允许这台设备接收通知。{!pushSupported() && ' 当前浏览器不支持。'}</p>
            <button onClick={turnOnPush}>开启通知</button>
          </>
        )}
        {pushOn && <button onClick={testPush}>发一条测试通知</button>}
      </section>

      {msg && <p className="success">{msg}</p>}
      {error && <p className="error">{error}</p>}
      <button onClick={logout}>退出登录</button>
      </main>
    </>
  )
}
