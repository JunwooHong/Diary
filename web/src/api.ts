import type { AvatarConfig, Mood } from './avatar/options'

export interface User {
  id: number; email: string; display_name: string; avatar: AvatarConfig | null
  timezone: string; reminder_enabled: boolean; reminder_time: string; is_admin: boolean
}
export interface AdminStats { users: number; entries: number; entries_today: number; audio_mb: number; failed_entries: number }
export interface Entry {
  id: number; day: string; mood: Mood; mime_type: string; duration_ms: number | null
  transcript: string; summary: string; status: 'pending' | 'processing' | 'done' | 'failed'; error: string; created_at: string
}
export interface CalendarDay { day: string; count: number; mood: Mood }
export interface Story { day: string; mood: Mood | null; text: string; ready: boolean }
export interface TimelineDay { day: string; mood: Mood; entries: Entry[] }
export interface Memory { label: string; day: string; mood: Mood; preview: string }

const TOKEN_KEY = 'diary_token'
export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
}
export function setToken(token: string | null) {
  try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY) } catch { /* 忽略 */ }
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let payload: BodyInit | undefined
  if (body instanceof FormData) payload = body
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }
  const res = await fetch(path, { method, headers, body: payload })
  if (res.status === 401 && token) { setToken(null); window.location.href = '/login' }
  if (!res.ok) {
    let msg = `请求失败（${res.status}）`
    try {
      const data = await res.json()
      if (typeof data.detail === 'string') msg = data.detail
      else if (Array.isArray(data.detail)) msg = '填写的内容格式不对，请检查'
    } catch { /* 非 JSON */ }
    throw new ApiError(res.status, msg)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export const localTimezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return undefined }
}

export const api = {
  register: (email: string, password: string, display_name: string) =>
    request<{ access_token: string }>('POST', '/api/auth/register', { email, password, display_name, timezone: localTimezone() }),
  login: (email: string, password: string) => request<{ access_token: string }>('POST', '/api/auth/login', { email, password }),
  me: () => request<User>('GET', '/api/me'),
  updateMe: (data: Partial<Omit<User, 'id' | 'email' | 'is_admin'>>) => request<User>('PATCH', '/api/me', data),
  deleteAccount: (password: string) => request<void>('DELETE', '/api/me', { password }),
  adminStats: () => request<AdminStats>('GET', '/api/admin/stats'),

  today: () => request<{ day: string; entries: Entry[] }>('GET', '/api/today'),
  day: (day: string) => request<Entry[]>('GET', `/api/days/${day}`),
  story: (day: string) => request<Story>('GET', `/api/days/${day}/story`),
  timeline: (before?: string) => request<TimelineDay[]>('GET', `/api/timeline${before ? `?before=${before}` : ''}`),
  memories: () => request<Memory[]>('GET', '/api/memories'),
  calendar: (month: string) => request<CalendarDay[]>('GET', `/api/calendar?month=${month}`),
  createEntry: (blob: Blob, filename: string, mood: Mood, durationMs?: number, day?: string) => {
    const fd = new FormData()
    fd.append('file', blob, filename)
    fd.append('mood', mood)
    if (durationMs) fd.append('duration_ms', String(Math.round(durationMs)))
    if (day) fd.append('day', day)
    return request<Entry>('POST', '/api/entries', fd)
  },
  updateEntry: (id: number, data: Partial<Pick<Entry, 'mood' | 'transcript' | 'summary'>>) =>
    request<Entry>('PATCH', `/api/entries/${id}`, data),
  deleteEntry: (id: number) => request<void>('DELETE', `/api/entries/${id}`),
  retryEntry: (id: number) => request<Entry>('POST', `/api/entries/${id}/retry`),

  pushKey: () => request<{ public_key: string }>('GET', '/api/push/public-key'),
  pushSubscribe: (sub: PushSubscriptionJSON) => request<void>('POST', '/api/push/subscribe', sub),
  pushTest: () => request<{ sent: number }>('POST', '/api/push/test'),
}

/** 下载全部日记（zip：文字 + 原声）。需要带登录信息，所以先取成 Blob 再触发下载。 */
export async function downloadExport() {
  const res = await fetch('/api/me/export', { headers: { Authorization: `Bearer ${getToken() ?? ''}` } })
  if (!res.ok) throw new ApiError(res.status, `导出失败（${res.status}）`)
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'diary-export.zip'
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const audioUrl = (id: number): string => {
  const demo = (globalThis as { __DIARY_DEMO__?: { audioUrl: (id: number) => string } }).__DIARY_DEMO__
  if (demo) return demo.audioUrl(id) // 在线体验版
  return `/api/entries/${id}/audio?token=${encodeURIComponent(getToken() ?? '')}`
}

export function dayParts(iso: string) {
  const d = new Date(iso + 'T00:00:00')
  return {
    day: d.getDate(),
    weekday: d.toLocaleDateString('zh-CN', { weekday: 'short' }),
    month: `${d.getFullYear()}年${d.getMonth() + 1}月`,
  }
}

export function formatDay(iso: string) {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })
}
