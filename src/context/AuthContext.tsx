import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseEnabled } from '../lib/supabase'

const AUTH_KEY = 'faypagament.auth'

interface AuthResult {
  error?: string
  needsConfirmation?: boolean
}

interface AuthContextValue {
  authed: boolean
  loading: boolean
  userId: string | null
  userEmail: string | null
  mode: 'supabase' | 'demo'
  login: (email: string, password: string) => Promise<AuthResult>
  register: (email: string, password: string) => Promise<AuthResult>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(supabaseEnabled)
  const [demoAuthed, setDemoAuthed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTH_KEY) !== 'out'
    } catch {
      return true
    }
  })

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setLoading(false)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const login = async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        try {
          localStorage.setItem(AUTH_KEY, 'in')
          localStorage.setItem('faypagament.user', email)
        } catch {
          // Sessão apenas em memória.
        }
        setDemoAuthed(true)
        return {}
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return error ? { error: error.message } : {}
    }

    const register = async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) return login(email, password)
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) return { error: error.message }
      return { needsConfirmation: !data.session }
    }

    const logout = async (): Promise<void> => {
      if (supabase) {
        await supabase.auth.signOut()
        return
      }
      try {
        localStorage.setItem(AUTH_KEY, 'out')
      } catch {
        // Sessão apenas em memória.
      }
      setDemoAuthed(false)
    }

    const authed = supabaseEnabled ? Boolean(session) : demoAuthed
    const userEmail = supabaseEnabled
      ? session?.user.email ?? null
      : (() => {
          try {
            return localStorage.getItem('faypagament.user')
          } catch {
            return null
          }
        })()

    return {
      authed,
      loading,
      userId: session?.user.id ?? null,
      userEmail,
      mode: supabaseEnabled ? 'supabase' : 'demo',
      login,
      register,
      logout,
    }
  }, [session, loading, demoAuthed])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return context
}
