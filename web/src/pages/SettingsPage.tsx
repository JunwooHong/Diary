import { useEffect, useState } from 'react'
import { api, downloadExport, type AdminStats } from '../api'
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

  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmPw, setConfirmPw] = useState('')
  const [stats, setStats] = useState<AdminStats | null>(null)

  useEffect(() => { currentSubscription().then((s) => setPushOn(!!s)) }, [])
  useEffect(() => { if (user?.is_admin) api.adminStats().then(setStats).catch(() => {}) }, [user?.is_admin])

  async function exportAll() {
    setMsg(''); setError(''); setExporting(true)
    try { await downloadExport(); setMsg('已开始下载') }
    catch (e) { setError((e as Error).message) }
    finally { setExporting(false) }
  }

  async function deleteAccount() {
    setMsg(''); setError('')
    if (!window.confirm('确定注销吗？所有日记和录音都会被永久删除，无法恢复。')) return
    try { await api.deleteAccount(confirmPw); logout() }
    catch (e) { setError((e as Error).message) }
  }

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

      {stats && (
        <section className="card stack">
          <h3>管理员 · 全站统计</h3>
          <p className="small">
            用户 {stats.users} 人 · 日记 {stats.entries} 条（近 24 小时 {stats.entries_today} 条）<br />
            录音占用 {stats.audio_mb} MB · 处理失败 {stats.failed_entries} 条
          </p>
          <p className="muted small">管理员只能看到汇总数字，看不到任何人的日记内容。</p>
        </section>
      )}

      <section className="card stack">
        <h3>我的数据</h3>
        <p className="muted small">打包下载全部日记：文字（Markdown + JSON）和每一条原声录音。</p>
        <button onClick={exportAll} disabled={exporting}>{exporting ? '正在打包…' : '导出全部日记'}</button>
        {!deleting ? <button className="link danger" onClick={() => setDeleting(true)}>注销账号</button> : (
          <>
            <p className="error small">注销后账号、所有日记、讲述和录音都会被永久删除。建议先导出。</p>
            <label>输入密码确认<input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="current-password" /></label>
            <button className="danger" onClick={deleteAccount} disabled={!confirmPw}>永久注销</button>
            <button className="ghost" onClick={() => { setDeleting(false); setConfirmPw('') }}>取消</button>
          </>
        )}
      </section>

      {msg && <p className="success">{msg}</p>}
      {error && <p className="error">{error}</p>}
      <button onClick={logout}>退出登录</button>
      </main>
    </>
  )
}
