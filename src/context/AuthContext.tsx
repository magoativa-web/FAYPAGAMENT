import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, supabaseEnabled } from '../lib/supabase'

interface AuthResult {
  error?: string
  needsConfirmation?: boolean
}

interface AuthContextValue {
  authed: boolean
  loading: boolean
  userId: string | null
  user: User | null
  session: Session | null
  mode: 'supabase' | 'demo'
  login: (email: string, password: string) => Promise<AuthResult>
  register: (
    email: string,
    password: string,
    nome: string,
    whatsapp: string,
  ) => Promise<AuthResult>
  resetPassword: (email: string) => Promise<AuthResult>
  updatePassword: (password: string) => Promise<AuthResult>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(supabaseEnabled)

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return
        setSession(nextSession)
        setLoading(false)
      },
    )
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const login = async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        return { error: 'Supabase não configurado.' }
      }
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      return error ? { error: error.message } : {}
    }

    const register = async (
      email: string,
      password: string,
      nome: string,
      whatsapp: string,
    ): Promise<AuthResult> => {
      if (!supabase) {
        return { error: 'Supabase não configurado.' }
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { nome, whatsapp },
          emailRedirectTo: window.location.origin,
        },
      })
      if (error) return { error: error.message }
      return { needsConfirmation: !data.session }
    }

    const resetPassword = async (email: string): Promise<AuthResult> => {
      if (!supabase) {
        return { error: 'Supabase não configurado.' }
      }
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      })
      return error ? { error: error.message } : {}
    }

    const updatePassword = async (password: string): Promise<AuthResult> => {
      if (!supabase) {
        return { error: 'Supabase não configurado.' }
      }
      const { error } = await supabase.auth.updateUser({ password })
      return error ? { error: error.message } : {}
    }

    const logout = async (): Promise<void> => {
      if (supabase) {
        await supabase.auth.signOut()
        return
      }
    }

    const authed = supabaseEnabled ? Boolean(session) : false

    return {
      authed,
      loading,
      userId: session?.user.id ?? null,
      user: session?.user ?? null,
      session,
      mode: supabaseEnabled ? 'supabase' : 'demo',
      login,
      register,
      resetPassword,
      updatePassword,
      logout,
    }
  }, [session, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return context
}
