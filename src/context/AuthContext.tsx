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
  login: (identifier: string, password: string) => Promise<AuthResult>
  loginWithProvider: (provider: OAuthProvider) => Promise<AuthResult>
  register: (
    whatsapp: string,
    password: string,
    nome: string,
    email?: string,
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
    const login = async (identifier: string, password: string): Promise<AuthResult> => {
      if (!supabaseEnabled || !supabase) {
        return { error: 'Supabase não configurado. Verifique as variáveis de ambiente.' }
      }
      try {
        const digits = identifier.replace(/\D/g, '')
        const email = /^\d{10,11}$/.test(digits) ? `${digits}@contas.faypagament.site` : identifier.trim()
        const { error } = await supabase.auth.signInWithPassword({ email, password })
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
      whatsapp: string,
      password: string,
      nome: string,
      emailInput = '',
    ): Promise<AuthResult> => {
      if (!supabaseEnabled || !supabase) {
        return { error: 'Supabase não configurado. Verifique as variáveis de ambiente.' }
      }
      try {
        const digits = whatsapp.replace(/\D/g, '')
        const validDdds = new Set(['11','12','13','14','15','16','17','18','19','21','22','24','27','28','31','32','33','34','35','37','38','41','42','43','44','45','46','47','48','49','51','53','54','55','61','62','63','64','65','66','67','68','69','71','73','74','75','77','79','81','87','82','83','84','85','88','86','89','91','93','94','92','97','95','96','98','99'])
        if (!/^\d{10,11}$/.test(digits) || !validDdds.has(digits.slice(0, 2)) || /^(.)\1+$/.test(digits)) return { error: 'Informe um WhatsApp válido com DDD correto.' }
        if (nome.trim().split(/\s+/).filter(Boolean).length < 2) return { error: 'Informe seu nome e sobrenome.' }
        if (password.length < 8) return { error: 'A senha deve ter no mínimo 8 caracteres.' }
        const typedEmail = emailInput.trim().toLowerCase()
        const email = typedEmail || `${digits}@contas.faypagament.site`
        const { data, error } = await supabase.auth.signUp({
          phone: undefined,
          email,
          password,
          options: {
            data: { nome, whatsapp: digits, referral_code: new URLSearchParams(window.location.search).get('ref') },
          },
        })
        if (error) return { error: error.message }
        if (!data.session) {
          return { error: 'O Supabase ainda está exigindo confirmação de e-mail. É necessário desativar a confirmação de e-mail nas configurações de Auth para liberar o cadastro sem envio.' }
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
