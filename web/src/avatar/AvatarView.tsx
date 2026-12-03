import { lazy, Suspense } from 'react'
import Avatar from './Avatar'
import type { AvatarConfig, Mood } from './options'

// three.js 体积较大，只有选了 3D 形象才加载
const Avatar3D = lazy(() => import('./Avatar3D'))

export interface AvatarProps {
  config?: AvatarConfig | null; mood?: Mood; mouthOpen?: number; size?: number; blink?: boolean; className?: string
}

/** 按形象设置显示 2D 头像或 3D 小人。3D 加载完成前先显示 2D。 */
export default function AvatarView(props: AvatarProps) {
  if (props.config?.style !== '3d' || !webglOk()) return <Avatar {...props} />
  return (
    <Suspense fallback={<Avatar {...props} />}>
      <Avatar3D {...props} />
    </Suspense>
  )
}

let _webgl: boolean | undefined
function webglOk() {
  if (_webgl === undefined) {
    try { _webgl = !!document.createElement('canvas').getContext('webgl2') } catch { _webgl = false }
  }
  return _webgl
}
