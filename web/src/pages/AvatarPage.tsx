import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import AppBar from '../components/AppBar'
import { useAuth } from '../auth'
import Avatar from '../avatar/AvatarView'
import {
  ACCESSORIES, BACKGROUNDS, BROWS, CLOTH_COLORS, DEFAULT_AVATAR, EYES, HAIRS, HAIR_COLORS, MOODS, OUTFITS, SHOES_COLORS, SKINS,
  type AvatarConfig, type Mood,
} from '../avatar/options'
import { useBlink } from '../avatar/useTalking'

function Chips<T extends string>({ items, value, onChange }: { items: { value: T; label: string }[]; value: string; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {items.map((i) => (
        <button key={i.value} type="button" className={value === i.value ? 'chip active' : 'chip'} onClick={() => onChange(i.value)}>{i.label}</button>
      ))}
    </div>
  )
}

function Swatches({ colors, value, onChange, labels }: { colors: string[]; value: string; onChange: (v: string) => void; labels?: string[] }) {
  return (
    <div className="swatches">
      {colors.map((c, i) => (
        <button key={c} type="button" className={value === c ? 'swatch active' : 'swatch'} style={{ background: c }}
          onClick={() => onChange(c)} aria-label={labels?.[i] ?? c} title={labels?.[i]} />
      ))}
    </div>
  )
}

export default function AvatarPage() {
  const { user, setUser } = useAuth()
  const navigate = useNavigate()
  const first = useSearchParams()[0].get('first') === '1'
  const [cfg, setCfg] = useState<AvatarConfig>({ ...DEFAULT_AVATAR, ...(user?.avatar ?? {}) })
  const [mood, setMood] = useState<Mood>('happy')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const blink = useBlink()
  const set = <K extends keyof AvatarConfig>(k: K, v: AvatarConfig[K]) => setCfg((c) => ({ ...c, [k]: v }))

  async function save() {
    setSaving(true); setError('')
    try {
      setUser(await api.updateMe({ avatar: cfg }))
      navigate('/')
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }

  function randomize() {
    const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
    setCfg((old) => ({
      ...old,
      outfit: pick(OUTFITS).value, top_color: pick(CLOTH_COLORS), bottom_color: pick(CLOTH_COLORS), shoes_color: pick(SHOES_COLORS),
      skin: pick(SKINS).value, hair: pick(HAIRS).value, hair_color: pick(HAIR_COLORS), eyes: pick(EYES).value,
      brows: pick(BROWS).value, accessory: pick(ACCESSORIES).value, cheeks: Math.random() > 0.3, background: pick(BACKGROUNDS),
    }))
  }

  return (
    <>
      <AppBar title={first ? '捏一个卡通的你' : '我的形象'} />
      <main className="container stack-lg">
      <div className="center-col">
        <p className="muted">以后翻看日记时，就由它用“我”的口吻，把那天的事讲给你听。</p>
        <div className="segmented">
          <button className={cfg.style !== '3d' ? 'active' : ''} onClick={() => set('style', '2d')}>平面头像</button>
          <button className={cfg.style === '3d' ? 'active' : ''} onClick={() => set('style', '3d')}>3D 小人</button>
        </div>
        <Avatar config={cfg} mood={mood} blink={blink} size={200} className="avatar-big" />
        <div className="mood-row">
          {MOODS.map((m) => (
            <button key={m.key} className={mood === m.key ? 'mood active' : 'mood'} onClick={() => setMood(m.key)} title={m.label}>{m.emoji}</button>
          ))}
        </div>
        <p className="muted small">点上面的表情，预览不同心情{cfg.style === '3d' && '；左右拖动可以转着看'}</p>
      </div>

      <section className="card stack">
        <h3>肤色</h3>
        <Swatches colors={SKINS.map((s) => s.value)} labels={SKINS.map((s) => s.label)} value={cfg.skin} onChange={(v) => set('skin', v)} />
        <h3>发型</h3>
        <Chips items={HAIRS} value={cfg.hair} onChange={(v) => set('hair', v)} />
        {cfg.hair !== 'none' && (<><h3>发色</h3><Swatches colors={HAIR_COLORS} value={cfg.hair_color} onChange={(v) => set('hair_color', v)} /></>)}
        <h3>眼睛</h3>
        <Chips items={EYES} value={cfg.eyes} onChange={(v) => set('eyes', v)} />
        <h3>眉毛</h3>
        <Chips items={BROWS} value={cfg.brows} onChange={(v) => set('brows', v)} />
        <h3>配饰</h3>
        <Chips items={ACCESSORIES} value={cfg.accessory} onChange={(v) => set('accessory', v)} />
        {cfg.style === '3d' && (
          <>
            <h3>衣服</h3>
            <Chips items={OUTFITS} value={cfg.outfit ?? 'tee'} onChange={(v) => set('outfit', v)} />
            <h3>{cfg.outfit === 'dress' ? '裙子颜色' : '上衣颜色'}</h3>
            <Swatches colors={CLOTH_COLORS} value={cfg.top_color ?? ''} onChange={(v) => set('top_color', v)} />
            {cfg.outfit !== 'dress' && (<><h3>裤子颜色</h3><Swatches colors={CLOTH_COLORS} value={cfg.bottom_color ?? ''} onChange={(v) => set('bottom_color', v)} /></>)}
            <h3>鞋子</h3>
            <Swatches colors={SHOES_COLORS} value={cfg.shoes_color ?? ''} onChange={(v) => set('shoes_color', v)} />
          </>
        )}
        <label className="check"><input type="checkbox" checked={cfg.cheeks} onChange={(e) => set('cheeks', e.target.checked)} />腮红</label>
        <h3>背景</h3>
        <Swatches colors={BACKGROUNDS} value={cfg.background} onChange={(v) => set('background', v)} />
      </section>

      {error && <p className="error">{error}</p>}
      <div className="row gap">
        <button onClick={randomize}>🎲 随机</button>
        <button className="primary grow" onClick={save} disabled={saving}>{saving ? '正在保存…' : first ? '就是它了，开始记录' : '保存'}</button>
      </div>
      </main>
    </>
  )
}
