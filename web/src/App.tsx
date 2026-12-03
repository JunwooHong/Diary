import { BrowserRouter, MemoryRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider, useAuth } from './auth'
import AuthPage from './pages/AuthPage'
import TodayPage from './pages/TodayPage'
import AvatarPage from './pages/AvatarPage'
import JournalPage from './pages/JournalPage'
import DayPage from './pages/DayPage'
import SettingsPage from './pages/SettingsPage'
import { BookIcon, FaceIcon, GearIcon, MicIcon } from './components/Icons'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="center muted">正在加载…</div>
  if (!user) return <Navigate to="/login" replace />
  // 第一次登录先去捏一个自己的卡通形象
  if (!user.avatar && location.pathname !== '/avatar') return <Navigate to="/avatar?first=1" replace />
  return <>{children}</>
}

function TabBar() {
  const { user } = useAuth()
  if (!user?.avatar) return null
  return (
    <nav className="tabbar">
      <NavLink to="/" end><MicIcon /><span>今天</span></NavLink>
      <NavLink to="/journal"><BookIcon /><span>日记</span></NavLink>
      <NavLink to="/avatar"><FaceIcon /><span>形象</span></NavLink>
      <NavLink to="/settings"><GearIcon /><span>设置</span></NavLink>
    </nav>
  )
}

// 在线体验版运行在别人的页面框架里，路由放在内存中
const DEMO = import.meta.env.VITE_DEMO === '1'
const Router = DEMO ? MemoryRouter : BrowserRouter

export default function App() {
  return (
    <AuthProvider>
      <Router>
        {DEMO && <div className="demo-banner">在线体验版 · 数据只存在这台设备的浏览器里，语音识别用示例文字</div>}
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/" element={<RequireAuth><TodayPage /></RequireAuth>} />
          <Route path="/avatar" element={<RequireAuth><AvatarPage /></RequireAuth>} />
          <Route path="/journal" element={<RequireAuth><JournalPage /></RequireAuth>} />
          <Route path="/calendar" element={<Navigate to="/journal?view=calendar" replace />} />
          <Route path="/day/:day" element={<RequireAuth><DayPage /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <TabBar />
      </Router>
    </AuthProvider>
  )
}
