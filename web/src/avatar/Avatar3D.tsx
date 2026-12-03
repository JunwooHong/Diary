/**
 * 3D Q版全身小人（QQ秀式）。全部用基础几何体拼出来，不需要外部模型文件。
 *
 * - 卡通渲染：MeshToonMaterial + 三阶色带
 * - 会眨眼、按心情换表情和姿势；mouthOpen(0~1) 控制说话时嘴巴张合
 * - 手指左右拖动可以转着看
 *
 * 以后换成精细模型（glTF / VRM）时，只要保留 Rig 这套“表情/姿势开关”接口即可。
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { AvatarProps } from './AvatarView'
import { DEFAULT_AVATAR, type AvatarConfig, type Mood } from './options'

const INK = '#2a211c'
const MOUTH = '#5b2a22'

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  return c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)))
}

let gradient: THREE.DataTexture | null = null
function toonGradient() {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat)
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter
    gradient.needsUpdate = true
  }
  return gradient
}

const toon = (color: THREE.ColorRepresentation, side: THREE.Side = THREE.FrontSide) =>
  new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), side })
const flat = (color: THREE.ColorRepresentation, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide })

function ball(r: number, mat: THREE.Material, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1]) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat)
  m.position.set(...pos)
  m.scale.set(...scale)
  return m
}

function capsule(r: number, len: number, mat: THREE.Material, pos: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 16), mat)
  m.position.set(...pos)
  return m
}

/** 横着的短棒（眼镜鼻梁、闭眼、平嘴）。 */
function hbar(r: number, len: number, mat: THREE.Material) {
  const m = capsule(r, len, mat)
  m.rotation.z = Math.PI / 2
  return m
}

/** 半圆弧（∩），用来画笑眼、嘴巴。 */
function arc(radius: number, tube: number, mat: THREE.Material) {
  return new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 24, Math.PI), mat)
}

/** 把五官贴在头部球面（半径 1）上，并让它朝外。必须在头部还在原点时调用。 */
function onFace(parent: THREE.Object3D, x: number, y: number, lift = 0.01) {
  const g = new THREE.Group()
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
  g.position.set(x, y, z).multiplyScalar(1 + lift)
  parent.add(g)
  g.lookAt(x * 3, y * 3, z * 3)
  return g
}

/** 头顶的头发“帽子”。tilt < 0 时向后倾，露出额头。 */
function hairCap(mat: THREE.Material, r: number, thetaLen: number, tilt: number) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, thetaLen), mat)
  m.rotation.x = tilt
  return m
}

/** 两侧和后脑的头发，前面留出脸。 */
function hairShell(mat: THREE.Material, thetaEnd: number, open = 1.0) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 40, 20, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0.15 * Math.PI, thetaEnd - 0.15 * Math.PI),
    mat,
  )
}

function bangs(head: THREE.Object3D, mat: THREE.Material, side = false) {
  const n = side ? [-0.5, -0.25, 0, 0.25] : [-0.56, -0.28, 0, 0.28, 0.56]
  n.forEach((phi, i) => {
    const y = 0.5
    const c = Math.sqrt(1 - y * y)
    const g = new THREE.Group()
    g.position.set(Math.sin(phi) * c, y, Math.cos(phi) * c).multiplyScalar(1.03)
    head.add(g)
    g.lookAt(g.position.clone().multiplyScalar(3))
    const big = side && i === 0
    const m = ball(0.32, mat, [0, -0.04, 0], big ? [1.5, 0.75, 0.42] : [1, 0.62, 0.42])
    if (side) m.rotation.z = 0.35
    g.add(m)
  })
}

interface Rig {
  root: THREE.Group
  head: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  eyes: { open: THREE.Object3D[]; happy: THREE.Object3D[]; line: THREE.Object3D[] }
  brows: THREE.Object3D[]
  mouth: { smile: THREE.Object3D; frown: THREE.Object3D; grin: THREE.Object3D; flat: THREE.Object3D; o: THREE.Object3D; open: THREE.Mesh }
  tear: THREE.Object3D
}

function buildRig(cfg: AvatarConfig): Rig {
  const c = { ...DEFAULT_AVATAR, ...cfg }
  const skin = toon(c.skin)
  const skinDark = toon(shade(c.skin, -0.08))
  const hairMat = toon(c.hair_color, THREE.DoubleSide)
  const top = toon(c.top_color!)
  const bottom = toon(c.bottom_color!)
  const shoes = toon(c.shoes_color!)
  const ink = flat(INK)
  const root = new THREE.Group()

  // ---------- 头 ----------
  const head = new THREE.Group()
  head.add(ball(1, skin, [0, 0, 0], [1, 0.96, 0.95]))
  head.add(ball(0.15, skinDark, [-0.93, -0.08, 0]), ball(0.15, skinDark, [0.93, -0.08, 0]))
  onFace(head, 0, -0.17, 0.005).add(ball(1, skinDark, [0, 0, 0], [0.07, 0.05, 0.04]))

  const eyes: Rig['eyes'] = { open: [], happy: [], line: [] }
  const eyeScale = c.eyes === 'big' ? 1.3 : 1
  for (const x of [-0.34, 0.34]) {
    const open = onFace(head, x, -0.02)
    open.add(ball(1, ink, [0, 0, 0], [0.11 * eyeScale, 0.15 * eyeScale, 0.05]))
    open.add(ball(0.04 * eyeScale, flat('#ffffff'), [0.035 * eyeScale, 0.055 * eyeScale, 0.05]))
    const happy = onFace(head, x, -0.02)
    happy.add(arc(0.1, 0.024, ink))
    const line = onFace(head, x, -0.04)
    const l = capsule(0.022, 0.17, ink)
    l.rotation.z = Math.PI / 2
    line.add(l)
    eyes.open.push(open); eyes.happy.push(happy); eyes.line.push(line)
  }

  const brows: THREE.Object3D[] = []
  if (c.brows !== 'none') {
    const browMat = flat(c.hair === 'none' ? '#5a4636' : shade(c.hair_color, -0.05))
    for (const x of [-0.34, 0.34]) {
      const g = onFace(head, x, 0.24)
      const b = capsule(c.brows === 'thick' ? 0.04 : 0.025, 0.16, browMat)
      b.rotation.z = Math.PI / 2
      const pivot = new THREE.Group()
      pivot.add(b)
      g.add(pivot)
      brows.push(pivot)
    }
  }

  if (c.cheeks) {
    const blush = flat('#ff8a8a', 0.45)
    onFace(head, -0.56, -0.24).add(ball(1, blush, [0, 0, 0], [0.13, 0.08, 0.02]))
    onFace(head, 0.56, -0.24).add(ball(1, blush, [0, 0, 0], [0.13, 0.08, 0.02]))
  }

  const mouthMat = flat(MOUTH)
  const mouthAt = () => onFace(head, 0, -0.4)
  const smile = mouthAt(); const s = arc(0.12, 0.024, mouthMat); s.rotation.z = Math.PI; smile.add(s)
  const frown = mouthAt(); frown.position.y -= 0.04; frown.add(arc(0.09, 0.024, mouthMat))
  const grin = mouthAt()
  grin.add(new THREE.Mesh(new THREE.CircleGeometry(0.14, 24, Math.PI, Math.PI), mouthMat))
  const flatM = mouthAt(); const f = capsule(0.024, 0.14, mouthMat); f.rotation.z = Math.PI / 2; flatM.add(f)
  const o = mouthAt(); o.add(ball(1, mouthMat, [0, 0, 0], [0.05, 0.045, 0.02]))
  const openG = mouthAt()
  const openM = ball(1, mouthMat, [0, 0, 0], [0.1, 0.05, 0.03])
  openG.add(openM)
  const tear = onFace(head, 0.42, -0.24, 0.03)
  tear.add(ball(1, flat('#7cc0f2'), [0, 0, 0], [0.04, 0.06, 0.03]))

  // 头发。短发类加一圈后脑勺头发（前面开口大，露出耳朵）
  if (['short', 'side', 'curly', 'bun', 'ponytail'].includes(c.hair)) head.add(hairShell(hairMat, Math.PI * 0.7, 1.8))
  switch (c.hair) {
    case 'short': head.add(hairCap(hairMat, 1.07, Math.PI * 0.5, -0.35)); bangs(head, hairMat); break
    case 'side': head.add(hairCap(hairMat, 1.07, Math.PI * 0.5, -0.35)); bangs(head, hairMat, true); break
    case 'curly': {
      head.add(hairCap(hairMat, 1.05, Math.PI * 0.5, -0.3))
      const n = 22
      for (let i = 0; i < n; i++) {
        const y = 0.3 + 0.7 * (i / n)
        const r = Math.sqrt(1 - y * y)
        const a = i * 2.4
        const p: [number, number, number] = [Math.cos(a) * r * 1.05, y * 1.05, Math.sin(a) * r * 1.05]
        if (p[2] > 0.7 && p[1] < 0.5) continue // 别挡住脸
        head.add(ball(0.3, hairMat, p))
      }
      break
    }
    case 'bob':
      head.add(hairCap(hairMat, 1.08, Math.PI * 0.5, -0.35), hairShell(hairMat, Math.PI * 0.66)); bangs(head, hairMat); break
    case 'long': {
      head.add(hairCap(hairMat, 1.08, Math.PI * 0.5, -0.35), hairShell(hairMat, Math.PI * 0.72)); bangs(head, hairMat)
      const back = capsule(0.7, 0.9, hairMat, [0, -1.05, -0.45]); back.scale.set(1.15, 1, 0.55); head.add(back)
      break
    }
    case 'bun':
      head.add(hairCap(hairMat, 1.07, Math.PI * 0.5, -0.35), ball(0.4, hairMat, [0, 1.12, -0.15])); bangs(head, hairMat); break
    case 'ponytail': {
      head.add(hairCap(hairMat, 1.07, Math.PI * 0.5, -0.35)); bangs(head, hairMat)
      head.add(ball(0.13, toon('#e2546f'), [0, 0.45, -1.02]))
      const tail = capsule(0.24, 0.7, hairMat, [0, -0.15, -1.2]); tail.rotation.x = 0.35; head.add(tail)
      break
    }
    case 'buzz': head.add(hairCap(hairMat, 1.02, Math.PI * 0.46, -0.42)); break
  }

  // 配饰
  switch (c.accessory) {
    case 'glasses': {
      const frame = flat(INK)
      for (const x of [-0.34, 0.34]) onFace(head, x, -0.02, 0.07).add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 32), frame))
      onFace(head, 0, 0.0, 0.08).add(hbar(0.018, 0.1, frame))
      break
    }
    case 'sunglasses': {
      const dark = toon('#1d1d1f')
      for (const x of [-0.34, 0.34]) onFace(head, x, -0.02, 0.06).add(ball(1, dark, [0, 0, 0], [0.22, 0.15, 0.05]))
      onFace(head, 0, 0.02, 0.07).add(hbar(0.025, 0.1, dark))
      break
    }
    case 'bow': {
      const pink = toon('#e2546f')
      const g = new THREE.Group(); g.position.set(0.62, 0.78, 0.35); g.rotation.z = -0.4
      g.add(ball(0.2, pink, [-0.17, 0, 0], [1, 0.7, 0.5]), ball(0.2, pink, [0.17, 0, 0], [1, 0.7, 0.5]), ball(0.08, pink, [0, 0, 0.04]))
      head.add(g)
      break
    }
    case 'beanie': {
      const knit = toon(c.hair_color === '#1f1a17' ? '#d9534f' : '#4a7bd0', THREE.DoubleSide)
      const cream = toon('#f2efe9')
      head.add(hairCap(knit, 1.13, Math.PI * 0.48, -0.25))
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.11, 12, 48), cream)
      rim.rotation.x = Math.PI / 2 - 0.25; rim.position.set(0, 0.32, -0.08)
      head.add(rim, ball(0.17, cream, [0, 1.15, -0.3]))
      break
    }
  }
  head.position.set(0, 2.28, 0)
  root.add(head)

  // ---------- 身体 ----------
  const outfit = c.outfit ?? 'tee'
  const legMat = outfit === 'dress' ? skin : bottom
  for (const x of [-0.2, 0.2]) {
    root.add(capsule(0.16, 0.3, legMat, [x, 0.4, 0]))
    root.add(ball(1, shoes, [x, 0.12, 0.06], [0.19, 0.12, 0.27]))
  }
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.25, 16), skin).translateY(1.45))

  const torso = capsule(0.48, 0.35, top, [0, 1.02, 0])
  torso.scale.set(1, 1, 0.82)
  root.add(torso)
  // 裤腰：盖住躯干下半截
  const waist = (mat: THREE.Material) => new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.43, 0.42, 24), mat).translateY(0.6)
  if (outfit === 'tee' || outfit === 'hoodie') root.add(waist(bottom))
  if (outfit === 'hoodie') {
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.16, 12, 32), top)
    hood.rotation.x = Math.PI / 2 - 0.5; hood.position.set(0, 1.45, -0.12)
    root.add(hood)
    const string = flat('#f2efe9')
    root.add(capsule(0.02, 0.2, string, [-0.1, 1.2, 0.41]), capsule(0.02, 0.2, string, [0.1, 1.2, 0.41]))
    root.add(ball(1, toon(shade(c.top_color!, -0.06)), [0, 0.88, 0.37], [0.28, 0.14, 0.05]))
  }
  if (outfit === 'dress') {
    root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 0.72, 32), top).translateY(0.72))
  }
  if (outfit === 'overalls') {
    root.add(waist(bottom))
    root.add(ball(1, bottom, [0, 1.0, 0.33], [0.3, 0.28, 0.1]))
    root.add(capsule(0.04, 0.38, bottom, [-0.24, 1.22, 0.3]), capsule(0.04, 0.38, bottom, [0.24, 1.22, 0.3]))
    root.add(ball(0.04, toon('#f4b942'), [-0.24, 1.08, 0.4]), ball(0.04, toon('#f4b942'), [0.24, 1.08, 0.4]))
  }

  const arm = (side: -1 | 1) => {
    const g = new THREE.Group()
    g.position.set(side * 0.5, 1.3, 0)
    g.add(capsule(0.13, 0.36, outfit === 'dress' ? skin : top, [0, -0.28, 0]))
    g.add(ball(0.14, skin, [0, -0.58, 0]))
    root.add(g)
    return g
  }
  const armL = arm(-1)
  const armR = arm(1)

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 32), flat('#000000', 0.12))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.005
  root.add(shadow)

  return { root, head, armL, armR, eyes, brows, mouth: { smile, frown, grin, flat: flatM, o, open: openM }, tear }
}

function dispose(obj: THREE.Object3D) {
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose()
      ;(Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose())
    }
  })
}

function applyPose(rig: Rig, mood: Mood, open: number, blink: boolean, eyeStyle: string, t: number) {
  // 眼睛
  const mode = blink ? 'line' : mood === 'happy' || eyeStyle === 'smile' ? 'happy' : mood === 'tired' || eyeStyle === 'line' ? 'line' : 'open'
  rig.eyes.open.forEach((e) => (e.visible = mode === 'open'))
  rig.eyes.happy.forEach((e) => (e.visible = mode === 'happy'))
  rig.eyes.line.forEach((e) => (e.visible = mode === 'line'))
  // 眉毛
  const tilt = mood === 'angry' ? 0.4 : mood === 'sad' ? -0.35 : 0
  const lift = mood === 'happy' ? 0.04 : mood === 'tired' ? -0.03 : 0
  rig.brows.forEach((b, i) => {
    b.rotation.z = i === 0 ? -tilt : tilt
    b.position.y = lift
  })
  // 嘴巴
  const m = rig.mouth
  const talking = open > 0.08
  m.open.parent!.visible = talking
  m.open.scale.y = 0.03 + open * 0.12
  m.grin.visible = !talking && mood === 'happy'
  m.frown.visible = !talking && mood === 'sad'
  m.flat.visible = !talking && mood === 'angry'
  m.o.visible = !talking && mood === 'tired'
  m.smile.visible = !talking && mood === 'calm'
  rig.tear.visible = mood === 'sad' && !blink

  // 姿势
  const speed = mood === 'tired' ? 1.2 : mood === 'happy' ? 3 : 2
  const bounce = mood === 'happy' ? Math.abs(Math.sin(t * speed)) * 0.08 : Math.sin(t * speed) * 0.02
  rig.root.position.y = bounce
  rig.head.rotation.x = (mood === 'sad' ? 0.2 : mood === 'tired' ? 0.14 : -0.03) + open * 0.08 * Math.sin(t * 9)
  rig.head.rotation.z = Math.sin(t * 1.3) * 0.05 + (mood === 'angry' ? Math.sin(t * 14) * 0.02 : 0)
  const armOut = mood === 'happy' ? 0.55 + Math.sin(t * 6) * 0.25 : mood === 'angry' ? 0.15 : mood === 'tired' ? 0.08 : 0.2
  rig.armL.rotation.z = -(armOut + Math.sin(t * speed) * 0.04)
  rig.armR.rotation.z = mood === 'happy' ? 2.4 + Math.sin(t * 7) * 0.35 : armOut + Math.sin(t * speed) * 0.04 // 开心时挥手
}

export default function Avatar3D({ config, mood = 'calm', mouthOpen = 0, size = 160, blink = false, className }: AvatarProps) {
  const cfg = { ...DEFAULT_AVATAR, ...(config ?? {}) }
  const mountRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const rigRef = useRef<Rig | null>(null)
  const live = useRef({ mood, mouthOpen, blink, eyes: cfg.eyes })
  useEffect(() => { live.current = { mood, mouthOpen, blink, eyes: cfg.eyes } }) // 动画循环每帧读取最新值

  // 场景只建一次
  useEffect(() => {
    const mount = mountRef.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(size, size)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc4, 1.8))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(3, 5, 6)
    scene.add(sun)
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50)
    camera.position.set(0, 1.95, 10.2)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(0, 1.72, 0)
    controls.enableZoom = false
    controls.enablePan = false
    controls.enableDamping = true
    controls.update()
    controls.minPolarAngle = controls.maxPolarAngle = controls.getPolarAngle() // 只能左右转

    const clock = new THREE.Clock()
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (document.hidden || !rigRef.current) return
      const l = live.current
      applyPose(rigRef.current, l.mood, l.mouthOpen, l.blink, l.eyes, clock.getElapsedTime())
      controls.update()
      renderer.render(scene, camera)
    }
    loop()

    return () => {
      cancelAnimationFrame(raf)
      controls.dispose()
      if (rigRef.current) { dispose(rigRef.current.root); rigRef.current = null }
      renderer.dispose()
      renderer.forceContextLoss()
      mount.removeChild(renderer.domElement)
      sceneRef.current = null
    }
  }, [size])

  // 形象设置变了就重新拼一个
  const key = JSON.stringify(cfg)
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const rig = buildRig(JSON.parse(key))
    if (rigRef.current) { scene.remove(rigRef.current.root); dispose(rigRef.current.root) }
    scene.add(rig.root)
    rigRef.current = rig
  }, [key, size])

  return (
    <div
      ref={mountRef}
      className={className}
      role="img"
      aria-label="我的 3D 卡通形象，可以左右拖动转着看"
      style={{ width: size, height: size, borderRadius: size * 0.22, background: cfg.background, overflow: 'hidden', cursor: 'grab' }}
    />
  )
}
