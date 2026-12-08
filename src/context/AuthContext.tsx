import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, supabaseEnabled, supabaseInitError } from '../lib/supabase'

interface AuthResult {
  error?: string
  needsConfirmation?: boolean
}

type OAuthProvider = 'google' | 'apple'

interface AuthContextValue {
  authed: boolean
  loading: boolean
  userId: string | null
  user: User | null
  session: Session | null
  mode: 'supabase' | 'demo'
  supabaseError: string | null
  isMaster: boolean
  userName: string | null
  userEmail: string | null
  planStatus: string
  trialEndsAt: string | null
  planExpiresAt: string | null
  referralCode: string | null
  login: (email: string, password: string) => Promise<AuthResult>
  loginWithProvider: (provider: OAuthProvider) => Promise<AuthResult>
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
  const [loading, setLoading] = useState(supabaseEnabled || !!supabaseInitError)
  const [isMaster, setIsMaster] = useState(false)
  const [userName, setUserName] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [planStatus, setPlanStatus] = useState('trial')
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null)
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(null)
  const [referralCode, setReferralCode] = useState<string | null>(null)
  let active = true

  async function loadProfile(userId: string): Promise<void> {
    if (!supabaseEnabled || !supabase) return
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('nome, email, is_master, plan_status, trial_ends_at, plan_expires_at, referral_code')
        .eq('id', userId)
        .single()
      if (!active) return
      if (error) {
        setIsMaster(false)
        setUserName(null)
        setUserEmail(null)
        setPlanStatus('trial')
        setTrialEndsAt(null)
        setPlanExpiresAt(null)
        setReferralCode(null)
        return
      }
      setIsMaster(Boolean(data?.is_master))
      setUserName(data?.nome ?? null)
      setUserEmail(data?.email ?? null)
      setPlanStatus(data?.is_master ? 'master' : data?.plan_status ?? 'trial')
      setTrialEndsAt(data?.trial_ends_at ?? null)
      setPlanExpiresAt(data?.plan_expires_at ?? null)
      setReferralCode(data?.referral_code ?? null)
    } catch {
      if (!active) return
      setIsMaster(false)
      setUserName(null)
      setUserEmail(null)
      setPlanStatus('trial')
      setTrialEndsAt(null)
      setPlanExpiresAt(null)
      setReferralCode(null)
    }
  }

  useEffect(() => {
    if (!supabaseEnabled) {
      setLoading(false)
      setIsMaster(false)
      setUserName(null)
      setUserEmail(null)
      return
    }
    if (!supabase) {
      setLoading(false)
      return
    }
    active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session) {
        loadProfile(data.session.user.id)
      }
      setLoading(false)
    }).catch(() => {
      if (!active) return
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return
        setSession(nextSession)
        if (nextSession) {
          loadProfile(nextSession.user.id)
        } else {
          setIsMaster(false)
          setUserName(null)
          setUserEmail(null)
        }
        setLoading(false)
      },
    )
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [supabaseEnabled, supabase])

  const value = useMemo<AuthContextValue>(() => {
    const login = async (email: string, password: string): Promise<AuthResult> => {
      if (!supabaseEnabled || !supabase) {
        return { error: 'Supabase não configurado. Verifique as variáveis de ambiente.' }
      }
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        return error ? { error: error.message } : {}
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Erro ao fazer login' }
      }
    }

    const loginWithProvider = async (provider: OAuthProvider): Promise<AuthResult> => {
      if (!supabaseEnabled || !supabase) {
        return { error: 'Supabase não configurado. Verifique as variáveis de ambiente.' }
      }
      try {
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: window.location.origin,
            queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
          },
        })
        return error ? { error: error.message } : {}
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Não foi possível entrar com essa opção.' }
      }
    }

    const register = async (
      email: string,
      password: string,
      nome: string,
      whatsapp: string,
    ): Promise<AuthResult> => {
      if (!supabaseEnabled || !supabase) {
        return { error: 'Supabase não configurado. Verifique as variáveis de ambiente.' }
      }
      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { nome, whatsapp, referral_code: new URLSearchParams(window.location.search).get('ref') },
            emailRedirectTo: window.location.origin,
          },
        })
        if (error) return { error: error.message }
        if (!data.session) {
          return { error: 'O cadastro foi recebido, mas o Supabase ainda está exigindo confirmação por e-mail. Desative a confirmação de e-mail nas configurações de Auth para liberar o acesso imediato.' }
        }
        return {}
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Erro ao cadastrar' }
      }
    }

    const resetPassword = async (email: string): Promise<AuthResult> => {
      if (!supabaseEnabled || !supabase) {
        return { error: 'Supabase não configurado. Verifique as variáveis de ambiente.' }
      }
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/redefinir-senha`,
        })
        return error ? { error: error.message } : {}
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Erro ao redefinir senha' }
      }
    }

    const updatePassword = async (password: string): Promise<AuthResult> => {
      if (!supabaseEnabled || !supabase) {
        return { error: 'Supabase não configurado. Verifique as variáveis de ambiente.' }
      }
      try {
        const { error } = await supabase.auth.updateUser({ password })
        return error ? { error: error.message } : {}
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Erro ao atualizar senha' }
      }
    }

    const logout = async (): Promise<void> => {
      if (supabaseEnabled && supabase) {
        await supabase.auth.signOut()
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
      supabaseError: supabaseInitError ?? null,
      isMaster,
      userName,
      userEmail,
      planStatus,
      trialEndsAt,
      planExpiresAt,
      referralCode,
      login,
      loginWithProvider,
      register,
      resetPassword,
      updatePassword,
      logout,
    }
  }, [session, loading, supabaseEnabled, supabaseInitError, isMaster, userName, userEmail, planStatus, trialEndsAt, planExpiresAt, referralCode])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return context
}
