export interface AvatarConfig {
  skin: string
  hair: string
  hair_color: string
  eyes: string
  brows: string
  accessory: string
  cheeks: boolean
  background: string
  /** 2d：平面头像；3d：QQ秀式的 3D Q版全身小人（下面几项只在 3D 时用到） */
  style?: '2d' | '3d'
  outfit?: string
  top_color?: string
  bottom_color?: string
  shoes_color?: string
}

export type Mood = 'happy' | 'calm' | 'sad' | 'angry' | 'tired'

export const MOODS: { key: Mood; label: string; emoji: string }[] = [
  { key: 'happy', label: '开心', emoji: '😄' },
  { key: 'calm', label: '平静', emoji: '🙂' },
  { key: 'sad', label: '难过', emoji: '😢' },
  { key: 'angry', label: '生气', emoji: '😠' },
  { key: 'tired', label: '累了', emoji: '😪' },
]
export const moodOf = (k: string) => MOODS.find((m) => m.key === k) ?? MOODS[1]

export const SKINS = [
  { value: '#ffd34d', label: '黄脸' },
  { value: '#fdf1e6', label: '白皙' },
  { value: '#f5c99b', label: '自然' },
  { value: '#e0ac69', label: '小麦' },
  { value: '#b07a4f', label: '健康' },
  { value: '#6e4429', label: '深色' },
  { value: '#3f2a1d', label: '黑' },
]

export const HAIRS = [
  { value: 'short', label: '短发' },
  { value: 'side', label: '侧分' },
  { value: 'curly', label: '卷发' },
  { value: 'bob', label: '波波头' },
  { value: 'long', label: '长发' },
  { value: 'bun', label: '丸子头' },
  { value: 'ponytail', label: '马尾' },
  { value: 'buzz', label: '寸头' },
  { value: 'none', label: '光头' },
]

export const HAIR_COLORS = ['#1f1a17', '#4a3020', '#8a4b2a', '#c98a3d', '#e8c46a', '#b8b3ad', '#c2457a', '#3a5fa8']

export const EYES = [
  { value: 'round', label: '圆眼' },
  { value: 'big', label: '大眼' },
  { value: 'smile', label: '笑眼' },
  { value: 'line', label: '眯眼' },
]

export const BROWS = [
  { value: 'soft', label: '柔和' },
  { value: 'thick', label: '浓眉' },
  { value: 'none', label: '无' },
]

export const ACCESSORIES = [
  { value: 'none', label: '无' },
  { value: 'glasses', label: '眼镜' },
  { value: 'sunglasses', label: '墨镜' },
  { value: 'bow', label: '蝴蝶结' },
  { value: 'beanie', label: '毛线帽' },
]

export const BACKGROUNDS = ['#ffe7c2', '#d9ecff', '#e3f4df', '#f6dcef', '#ece4ff', '#f1ece4']

export const OUTFITS = [
  { value: 'tee', label: 'T恤' },
  { value: 'hoodie', label: '卫衣' },
  { value: 'dress', label: '连衣裙' },
  { value: 'overalls', label: '背带裤' },
]
export const CLOTH_COLORS = ['#00687B', '#f2efe9', '#2b2d42', '#e2546f', '#f4b942', '#7bb662', '#8e7cc3', '#5d7fb8']
export const SHOES_COLORS = ['#f2efe9', '#2b2522', '#e2546f', '#5d7fb8', '#c98a3d']

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: '#f5c99b', hair: 'short', hair_color: '#1f1a17', eyes: 'round', brows: 'soft',
  accessory: 'none', cheeks: true, background: '#ffe7c2',
  style: '2d', outfit: 'tee', top_color: '#00687B', bottom_color: '#2b2d42', shoes_color: '#f2efe9',
}
