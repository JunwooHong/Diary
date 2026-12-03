/**
 * 在线体验版：在浏览器里模拟后端（拦截 fetch('/api/...')），不需要服务器。
 * 数据存在本机浏览器（localStorage，不可用时只在内存里），预置几天示例日记。
 * 用法：npm run build:demo（见 vite.config.ts / .env.demo）
 */
import type { AvatarConfig } from '../avatar/options'

interface DemoEntry {
  id: number; day: string; mood: string; mime_type: string; duration_ms: number | null
  transcript: string; summary: string; status: 'done'; error: string; created_at: string
}
interface DemoState {
  user: { id: number; email: string; display_name: string; avatar: AvatarConfig | null; timezone: string; reminder_enabled: boolean; reminder_time: string; is_admin: boolean }
  entries: DemoEntry[]
  nextId: number
}

const KEY = 'diary_demo_state_v1'
const MOOD_WORDS: Record<string, string> = { happy: '开心', calm: '平静', sad: '难过', angry: '生气', tired: '累' }
const audios = new Map<number, string>() // entry id → blob URL

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }
const at = (day: string, h: number, m = 0) => new Date(`${day}T${pad(h)}:${pad(m)}:00`).toISOString()

const SAMPLES: [number, number, string, string][] = [
  [1, 21, 'happy', '今天下午和朋友去了多瑙河边散步，天气特别好，夕阳把整座桥都照成了金色。晚上一起吃了匈牙利炖牛肉，聊了很久以后想去哪里旅行。'],
  [1, 9, 'calm', '早上起得有点晚，喝了一杯咖啡，把这周要交的作业列了一个清单，感觉心里踏实多了。'],
  [2, 22, 'tired', '今天一整天都在图书馆写代码，有一个 bug 找了三个小时，最后发现是少写了一个等号。好累，但是解决的那一刻还挺爽的。'],
  [4, 20, 'sad', '今天给家里打了视频电话，妈妈说家里下雪了。突然有点想家，想吃妈妈做的饭。'],
  [7, 19, 'happy', '今天考试考完了！感觉发挥得还不错。晚上去吃了火锅奖励自己。'],
  [30, 21, 'angry', '今天公交车晚点了二十分钟，害得我差点迟到。不过老师也来晚了，算是虚惊一场。'],
]

function seed(): DemoState {
  const entries: DemoEntry[] = SAMPLES.map(([ago, h, mood, text], i) => ({
    id: i + 1, day: daysAgo(ago), mood, mime_type: 'audio/wav', duration_ms: 20000 + i * 5000,
    transcript: text, summary: summary(text), status: 'done', error: '', created_at: at(daysAgo(ago), h),
  }))
  return {
    user: {
      id: 1, email: 'demo', display_name: '体验用户', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      reminder_enabled: true, reminder_time: '21:00', is_admin: false,
      avatar: {
        skin: '#f5c99b', hair: 'short', hair_color: '#1f1a17', eyes: 'round', brows: 'soft', accessory: 'none',
        cheeks: true, background: '#d9ecff', style: '3d', outfit: 'hoodie', top_color: '#00687B', bottom_color: '#2b2d42', shoes_color: '#f2efe9',
      },
    },
    entries,
    nextId: entries.length + 1,
  }
}

function load(): DemoState {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s) } catch { /* 不可用 */ }
  return seed()
}
let state = load()
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* 只存在内存里 */ } }

function summary(text: string, limit = 80) {
  if (text.length <= limit) return text
  let out = ''
  for (const s of text.split(/(?<=[。！？!?])/)) { if (out.length + s.length > limit) break; out += s }
  return out || text.slice(0, limit) + '…'
}

const period = (h: number) => (h < 6 ? '凌晨' : h < 11 ? '早上' : h < 14 ? '中午' : h < 18 ? '下午' : '晚上')
function story(day: string, entries: DemoEntry[]) {
  const [, m, d] = day.split('-').map(Number)
  const parts = [`嗨，是我呀。我来讲讲${m}月${d}日这一天吧。`]
  entries.forEach((e, i) => {
    const text = e.transcript.trim().replace(/。$/, '') + '。'
    parts.push(`${i === 0 ? '那天' : '后来，'}${period(new Date(e.created_at).getHours())}，${text}`)
  })
  const moods = entries.map((e) => MOOD_WORDS[e.mood] ?? '平静')
  parts.push(new Set(moods).size > 1 ? `那天的心情有起有落，最后是${moods.at(-1)}的。` : `那天我的心情是${moods[0]}的。`)
  return parts.join('')
}

/** 示例录音：一小段柔和的“叮咚”（WAV）。 */
function chime(seconds = 1.6) {
  const rate = 16000, n = Math.floor(rate * seconds)
  const buf = new DataView(new ArrayBuffer(44 + n * 2))
  const str = (o: number, s: string) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); buf.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); buf.setUint32(16, 16, true)
  buf.setUint16(20, 1, true); buf.setUint16(22, 1, true); buf.setUint32(24, rate, true); buf.setUint32(28, rate * 2, true)
  buf.setUint16(32, 2, true); buf.setUint16(34, 16, true); str(36, 'data'); buf.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const t = i / rate, f = t < seconds / 2 ? 784 : 659
    const env = Math.exp(-3 * (t % (seconds / 2)))
    buf.setInt16(44 + i * 2, Math.sin(2 * Math.PI * f * t) * env * 9000, true)
  }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}

const json = (data: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, detail: string) => json({ detail }, status)
const today = () => iso(new Date())
const byDay = (day: string) => state.entries.filter((e) => e.day === day).sort((a, b) => a.created_at.localeCompare(b.created_at))

async function handle(method: string, url: URL, body: BodyInit | null | undefined): Promise<Response> {
  const p = url.pathname
  const data = typeof body === 'string' ? JSON.parse(body) : null
  let m: RegExpMatchArray | null

  if (p === '/api/auth/login' || p === '/api/auth/register') return json({ access_token: 'demo', token_type: 'bearer' }, p.endsWith('register') ? 201 : 200)
  if (p === '/api/me' && method === 'GET') return json(state.user)
  if (p === '/api/me' && method === 'PATCH') { Object.assign(state.user, data); persist(); return json(state.user) }
  if (p === '/api/me' && method === 'DELETE') { state = seed(); persist(); return json(null, 204) }
  if (p === '/api/me/export') return fail(501, '在线体验版不能下载文件，正式版里可以导出')
  if (p.startsWith('/api/push') || p.startsWith('/api/admin')) return fail(501, '在线体验版不支持通知提醒，部署到服务器后可用')

  if (p === '/api/today') return json({ day: today(), entries: byDay(today()) })
  if ((m = p.match(/^\/api\/days\/(\d{4}-\d{2}-\d{2})\/story$/))) {
    const es = byDay(m[1])
    return json({ day: m[1], mood: es.at(-1)?.mood ?? null, text: es.length ? story(m[1], es) : '', ready: true })
  }
  if ((m = p.match(/^\/api\/days\/(\d{4}-\d{2}-\d{2})$/))) return json(byDay(m[1]))
  if (p === '/api/timeline') {
    const before = url.searchParams.get('before')
    const days = [...new Set(state.entries.map((e) => e.day))].filter((d) => !before || d < before).sort().reverse().slice(0, 10)
    return json(days.map((d) => { const es = byDay(d); return { day: d, mood: es.at(-1)!.mood, entries: es } }))
  }
  if (p === '/api/memories') {
    return json([['一周前', 7], ['一个月前', 30], ['一年前', 365]].flatMap(([label, n]) => {
      const es = byDay(daysAgo(n as number))
      return es.length ? [{ label, day: es[0].day, mood: es.at(-1)!.mood, preview: (es[0].summary || es[0].transcript).slice(0, 80) }] : []
    }))
  }
  if (p === '/api/calendar') {
    const month = url.searchParams.get('month') ?? ''
    const days = [...new Set(state.entries.filter((e) => e.day.startsWith(month)).map((e) => e.day))].sort()
    return json(days.map((d) => { const es = byDay(d); return { day: d, count: es.length, mood: es.at(-1)!.mood } }))
  }
  if (p === '/api/entries' && method === 'POST') {
    const fd = body as FormData
    const file = fd.get('file') as File
    const day = (fd.get('day') as string) || today()
    if (day > today()) return fail(422, '不能给未来的日子写日记')
    const secs = Math.round(Number(fd.get('duration_ms') || 0) / 1000)
    const transcript = `（在线体验版不做语音识别，这里是示例文字）我刚刚录了一段${secs ? secs + '秒的' : ''}语音日记。正式版会把我说的话自动转成文字，再整理成小结。`
    const e: DemoEntry = {
      id: state.nextId++, day, mood: (fd.get('mood') as string) || 'calm', mime_type: file.type || 'audio/webm',
      duration_ms: secs ? secs * 1000 : null, transcript, summary: summary(transcript), status: 'done', error: '', created_at: new Date().toISOString(),
    }
    audios.set(e.id, URL.createObjectURL(file))
    state.entries.push(e); persist()
    return json(e, 201)
  }
  if ((m = p.match(/^\/api\/entries\/(\d+)(\/retry)?$/))) {
    const e = state.entries.find((x) => x.id === Number(m![1]))
    if (!e) return fail(404, '找不到这条日记')
    if (method === 'DELETE') { state.entries = state.entries.filter((x) => x !== e); persist(); return json(null, 204) }
    if (method === 'PATCH') { Object.assign(e, data); persist() }
    return json(e)
  }
  return fail(404, 'Not Found')
}

export function installDemo() {
  const realFetch = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href)
    if (!url.pathname.startsWith('/api/')) return realFetch(input, init)
    await new Promise((r) => setTimeout(r, 120)) // 模拟一点网络延迟
    return handle((init?.method ?? 'GET').toUpperCase(), url, init?.body)
  }
  ;(globalThis as { __DIARY_DEMO__?: unknown }).__DIARY_DEMO__ = {
    audioUrl: (id: number) => {
      if (!audios.has(id)) audios.set(id, chime())
      return audios.get(id)!
    },
  }
  try { if (!localStorage.getItem('diary_token')) localStorage.setItem('diary_token', 'demo') } catch { /* 进登录页，随便填即可 */ }
}
