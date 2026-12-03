import { api } from './api'

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null
  try { return await navigator.serviceWorker.register('/sw.js') } catch { return null }
}

export async function currentSubscription() {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** 请求通知权限并在服务器登记。返回错误信息，成功时返回空字符串。 */
export async function enablePush(): Promise<string> {
  if (!pushSupported()) return '这个浏览器不支持通知。iPhone 需要先用 Safari “添加到主屏幕”，再从主屏幕打开。'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return '没有获得通知权限，可以在浏览器设置里打开。'
  const reg = (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready)
  const { public_key } = await api.pushKey()
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(public_key) }))
  await api.pushSubscribe(sub.toJSON())
  return ''
}
