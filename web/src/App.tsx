import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider, useAuth } from './auth'
import AuthPage from './pages/AuthPage'
import TodayPage from './pages/TodayPage'
import AvatarPage from './pages/AvatarPage'
import CalendarPage from './pages/CalendarPage'
import DayPage from './pages/DayPage'
import SettingsPage from './pages/SettingsPage'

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
      <NavLink to="/" end>🎙️<span>今天</span></NavLink>
      <NavLink to="/calendar">📅<span>回忆</span></NavLink>
      <NavLink to="/avatar">🧑‍🎨<span>形象</span></NavLink>
      <NavLink to="/settings">⚙️<span>设置</span></NavLink>
    </nav>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <main className="container">
          <Routes>
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/" element={<RequireAuth><TodayPage /></RequireAuth>} />
            <Route path="/avatar" element={<RequireAuth><AvatarPage /></RequireAuth>} />
            <Route path="/calendar" element={<RequireAuth><CalendarPage /></RequireAuth>} />
            <Route path="/day/:day" element={<RequireAuth><DayPage /></RequireAuth>} />
            <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <TabBar />
      </BrowserRouter>
    </AuthProvider>
  )
}
