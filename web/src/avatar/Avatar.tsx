import type { AvatarConfig, Mood } from './options'
import { DEFAULT_AVATAR } from './options'

/** 用 SVG 画出的卡通头像。mood 改变表情，mouthOpen(0~1) 控制说话时嘴巴张合。 */

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt)))
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')}`
}

function HairBack({ style, color }: { style: string; color: string }) {
  switch (style) {
    case 'long':
      return <path d="M52 92 Q50 40 100 36 Q150 40 148 92 L152 168 Q100 180 48 168 Z" fill={color} />
    case 'bob':
      return <path d="M54 96 Q52 42 100 38 Q148 42 146 96 L148 132 Q100 140 52 132 Z" fill={color} />
    case 'ponytail':
      return <path d="M138 70 Q176 84 162 140 Q156 118 142 104 Z" fill={color} />
    default:
      return null
  }
}

function HairFront({ style, color }: { style: string; color: string }) {
  const dark = shade(color, -25)
  switch (style) {
    case 'short':
      return <path d="M56 88 Q54 42 100 40 Q146 42 144 88 Q136 66 118 62 Q96 70 72 64 Q60 72 56 88 Z" fill={color} />
    case 'side':
      return <path d="M56 90 Q52 40 104 40 Q148 44 144 90 Q140 70 130 62 Q100 58 80 74 Q66 80 56 90 Z" fill={color} />
    case 'curly':
      return (
        <g fill={color}>
          {[[64, 70], [78, 54], [96, 46], [116, 48], [134, 58], [142, 76], [58, 88], [146, 92]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={15} />
          ))}
        </g>
      )
    case 'bob':
    case 'long':
      return <path d="M56 92 Q56 42 100 40 Q144 42 144 92 Q132 70 112 62 Q90 76 66 74 Q58 82 56 92 Z" fill={color} />
    case 'bun':
      return (
        <g fill={color}>
          <circle cx={100} cy={30} r={20} />
          <circle cx={100} cy={30} r={20} fill={dark} opacity={0.25} />
          <path d="M56 88 Q56 44 100 42 Q144 44 144 88 Q130 64 100 62 Q70 64 56 88 Z" />
        </g>
      )
    case 'ponytail':
      return <path d="M56 90 Q56 42 100 40 Q144 42 144 90 Q128 62 100 62 Q72 62 56 90 Z" fill={color} />
    case 'buzz':
      return <path d="M58 84 Q58 46 100 44 Q142 46 142 84 Q120 66 100 66 Q80 66 58 84 Z" fill={color} opacity={0.85} />
    default:
      return null
  }
}

function Eyes({ style, mood, blink }: { style: string; mood: Mood; blink: boolean }) {
  const ink = '#2a211c'
  const L = 82, R = 118, Y = 98
  if (blink) return <g stroke={ink} strokeWidth={3} strokeLinecap="round"><path d={`M${L - 6} ${Y} h12`} /><path d={`M${R - 6} ${Y} h12`} /></g>
  if (mood === 'happy' || style === 'smile') {
    return (
      <g stroke={ink} strokeWidth={3.5} fill="none" strokeLinecap="round">
        <path d={`M${L - 7} ${Y + 2} Q${L} ${Y - 7} ${L + 7} ${Y + 2}`} />
        <path d={`M${R - 7} ${Y + 2} Q${R} ${Y - 7} ${R + 7} ${Y + 2}`} />
      </g>
    )
  }
  if (mood === 'tired' || style === 'line') {
    return (
      <g>
        {[L, R].map((x) => (
          <g key={x}>
            <path d={`M${x - 7} ${Y} Q${x} ${Y + 6} ${x + 7} ${Y}`} fill={ink} />
            <path d={`M${x - 8} ${Y} h16`} stroke={ink} strokeWidth={2.5} strokeLinecap="round" />
          </g>
        ))}
      </g>
    )
  }
  const r = style === 'big' ? 7.5 : 5.5
  return (
    <g>
      {[L, R].map((x) => (
        <g key={x}>
          <circle cx={x} cy={Y} r={r} fill={ink} />
          <circle cx={x + r / 3} cy={Y - r / 3} r={r / 3} fill="#fff" />
          {mood === 'sad' && <path d={`M${x + 4} ${Y + r + 2} q2 6 0 8`} fill="#7cc0f2" stroke="#7cc0f2" strokeWidth={2} opacity={x === R ? 1 : 0} />}
        </g>
      ))}
    </g>
  )
}

function Brows({ style, mood, color }: { style: string; mood: Mood; color: string }) {
  if (style === 'none') return null
  const w = style === 'thick' ? 5 : 3
  const tilt = mood === 'angry' ? 6 : mood === 'sad' ? -6 : 0
  const lift = mood === 'happy' ? -3 : 0
  return (
    <g stroke={shade(color, -10)} strokeWidth={w} strokeLinecap="round" fill="none">
      <path d={`M72 ${84 + lift - tilt / 2} Q82 ${80 + lift} 92 ${84 + lift + tilt / 2}`} />
      <path d={`M108 ${84 + lift + tilt / 2} Q118 ${80 + lift} 128 ${84 + lift - tilt / 2}`} />
    </g>
  )
}

function Mouth({ mood, open }: { mood: Mood; open: number }) {
  const ink = '#5b2a22'
  if (open > 0.08) {
    const h = 3 + open * 14
    const w = mood === 'happy' ? 13 : 10
    return (
      <g>
        <ellipse cx={100} cy={126} rx={w} ry={h / 2 + 1} fill={ink} />
        <ellipse cx={100} cy={126 + h / 4} rx={w * 0.6} ry={h / 5} fill="#e7737a" />
      </g>
    )
  }
  switch (mood) {
    case 'happy':
      return <path d="M86 120 Q100 136 114 120 Z" fill={ink} />
    case 'sad':
      return <path d="M88 130 Q100 120 112 130" stroke={ink} strokeWidth={3.5} fill="none" strokeLinecap="round" />
    case 'angry':
      return <path d="M88 128 Q100 122 112 128" stroke={ink} strokeWidth={4} fill="none" strokeLinecap="round" />
    case 'tired':
      return <ellipse cx={100} cy={126} rx={5} ry={3.5} fill={ink} />
    default:
      return <path d="M88 122 Q100 131 112 122" stroke={ink} strokeWidth={3.5} fill="none" strokeLinecap="round" />
  }
}

function Accessory({ kind, hairColor }: { kind: string; hairColor: string }) {
  switch (kind) {
    case 'glasses':
      return (
        <g stroke="#2a211c" strokeWidth={3} fill="rgba(255,255,255,0.25)">
          <circle cx={82} cy={98} r={13} /><circle cx={118} cy={98} r={13} /><path d="M95 97 h10" fill="none" />
        </g>
      )
    case 'sunglasses':
      return (
        <g fill="#1d1d1f" stroke="#1d1d1f" strokeWidth={3}>
          <rect x={67} y={89} width={30} height={18} rx={7} /><rect x={103} y={89} width={30} height={18} rx={7} />
          <path d="M97 96 h6" />
        </g>
      )
    case 'bow':
      return (
        <g transform="translate(132 52) rotate(20)" fill="#e2546f">
          <path d="M0 0 L-16 -10 L-16 10 Z" /><path d="M0 0 L16 -10 L16 10 Z" /><circle r={4} fill="#c23c58" />
        </g>
      )
    case 'beanie':
      return (
        <g>
          <path d="M54 80 Q54 32 100 30 Q146 32 146 80 Z" fill={shade(hairColor === '#1f1a17' ? '#d9534f' : '#4a7bd0', 0)} />
          <rect x={50} y={72} width={100} height={14} rx={7} fill="#f2efe9" />
          <circle cx={100} cy={28} r={9} fill="#f2efe9" />
        </g>
      )
    default:
      return null
  }
}

export default function Avatar({
  config, mood = 'calm', mouthOpen = 0, size = 160, blink = false, className,
}: {
  config?: AvatarConfig | null; mood?: Mood; mouthOpen?: number; size?: number; blink?: boolean; className?: string
}) {
  const c = { ...DEFAULT_AVATAR, ...(config ?? {}) }
  const skinShade = shade(c.skin, -22)
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className={className} role="img" aria-label="我的卡通形象">
      <circle cx={100} cy={100} r={100} fill={c.background} />
      <HairBack style={c.hair} color={c.hair_color} />
      {/* 脖子与衣服 */}
      <rect x={86} y={140} width={28} height={24} fill={skinShade} />
      <path d="M40 200 Q44 158 100 156 Q156 158 160 200 Z" fill="#5d7fb8" />
      {/* 耳朵与脸 */}
      <ellipse cx={55} cy={104} rx={9} ry={12} fill={skinShade} />
      <ellipse cx={145} cy={104} rx={9} ry={12} fill={skinShade} />
      <ellipse cx={100} cy={100} rx={45} ry={50} fill={c.skin} />
      <HairFront style={c.hair} color={c.hair_color} />
      {c.cheeks && (
        <g fill="#ff8a8a" opacity={c.skin === '#3f2a1d' || c.skin === '#6e4429' ? 0.35 : 0.3}>
          <ellipse cx={72} cy={116} rx={8} ry={5} /><ellipse cx={128} cy={116} rx={8} ry={5} />
        </g>
      )}
      <Brows style={c.brows} mood={mood} color={c.hair === 'none' ? '#5a4636' : c.hair_color} />
      <Eyes style={c.eyes} mood={mood} blink={blink} />
      <Mouth mood={mood} open={mouthOpen} />
      <Accessory kind={c.accessory} hairColor={c.hair_color} />
    </svg>
  )
}
