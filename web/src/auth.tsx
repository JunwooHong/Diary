import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, getToken, setToken, type User } from './api'

interface AuthState {
  user: User | null
  loading: boolean
  setUser: (u: User) => void
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, name: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(!!getToken())

  const loadMe = useCallback(async () => {
    try { setUser(await api.me()) } catch { setToken(null); setUser(null) } finally { setLoading(false) }
  }, [])
  useEffect(() => { if (getToken()) loadMe() }, [loadMe])

  const value: AuthState = {
    user, loading, setUser,
    login: async (email, password) => { setToken((await api.login(email, password)).access_token); await loadMe() },
    register: async (email, password, name) => { setToken((await api.register(email, password, name)).access_token); await loadMe() },
    logout: () => { setToken(null); setUser(null) },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return ctx
}
