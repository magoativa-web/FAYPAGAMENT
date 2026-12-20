import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useData } from '../store/DataContext'
import { supabase } from '../lib/supabase'

const API_URL = import.meta.env.VITE_WHATSAPP_API_URL?.trim().replace(/\/+$/, '')
const API_BASE = API_URL
  ? `${API_URL}/api/whatsapp`
  : import.meta.env.DEV
    ? '/api/whatsapp'
    : ''

interface GatewayStatus {
  connected: boolean
  connecting: boolean
  qr: string | null
  lastError: string | null
}

interface SendResult {
  ok: boolean
  id?: string | null
  error?: string
}

interface GatewayContextValue {
  status: GatewayStatus
  available: boolean
  checked: boolean
  qrPending: boolean
  refresh: () => Promise<void>
  start: () => Promise<void>
  logout: () => Promise<void>
  sendMessage: (to: string, message: string) => Promise<SendResult>
}

const EMPTY_STATUS: GatewayStatus = {
  connected: false,
  connecting: false,
  qr: null,
  lastError: null,
}

const GatewayContext = createContext<GatewayContextValue | null>(null)

async function authHeaders(): Promise<Record<string, string>> {
  if (!supabase) return {}
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    return token ? { Authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string }
    return data.error || fallback
  } catch {
    return fallback
  }
}

export function WhatsAppGatewayProvider({ children }: { children: ReactNode }): ReactNode {
  const { db, connectWhatsApp, disconnectWhatsApp } = useData()
  const [status, setStatus] = useState<GatewayStatus>(EMPTY_STATUS)
  const [available, setAvailable] = useState(false)
  const [checked, setChecked] = useState(false)
  const [awaitingQr, setAwaitingQr] = useState(false)
  const wasConnected = useRef(false)
  const refreshInFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (!API_BASE) {
      setAvailable(false)
      setChecked(true)
      return
    }
    if (refreshInFlight.current) return
    refreshInFlight.current = true
    const headers = await authHeaders()
    if (!headers.Authorization) {
      refreshInFlight.current = false
      setAvailable(false)
      setStatus(EMPTY_STATUS)
      setChecked(true)
      return
    }
    try {
      const response = await fetch(`${API_BASE}/status`, {
        headers: { Accept: 'application/json', ...headers },
      })
      if (!response.ok) throw new Error('API indisponível')
      const data = (await response.json()) as Partial<GatewayStatus>
      setStatus({
        connected: Boolean(data.connected),
        connecting: Boolean(data.connecting),
        qr: typeof data.qr === 'string' ? data.qr : null,
        lastError: typeof data.lastError === 'string' ? data.lastError : null,
      })
      setAvailable(true)
    } catch {
      setAvailable(false)
      setStatus({ ...EMPTY_STATUS, lastError: 'Não foi possível consultar o servidor do WhatsApp.' })
    } finally {
      refreshInFlight.current = false
      setChecked(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = API_BASE ? window.setInterval(() => void refresh(), 2500) : null
    return () => {
      if (timer) window.clearInterval(timer)
    }
  }, [refresh])

  useEffect(() => {
    if (!available) return
    if (status.connected && !wasConnected.current) {
      connectWhatsApp(db.settings.phone)
    }
    if (!status.connected && wasConnected.current) {
      disconnectWhatsApp()
    }
    wasConnected.current = status.connected
  }, [available, status.connected, db.settings.phone, connectWhatsApp, disconnectWhatsApp])

  const start = useCallback(async () => {
    setStatus((prev) => ({ ...prev, lastError: null }))
    if (!API_BASE) {
      setAvailable(false)
      setChecked(true)
      return
    }
    const headers = await authHeaders()
    if (!headers.Authorization) {
      setStatus((prev) => ({
        ...prev,
        lastError: 'Sessão expirada. Entre novamente para conectar o WhatsApp.',
      }))
      setChecked(true)
      return
    }
    setAwaitingQr(true)
    try {
      const response = await fetch(`${API_BASE}/start`, { method: 'POST', headers })
      setAvailable(true)
      if (!response.ok) {
        const message = await readError(response, 'Falha ao iniciar o WhatsApp.')
        setStatus((prev) => ({ ...prev, lastError: message }))
        setAwaitingQr(false)
        return
      }
      await refresh()
    } catch {
      setAvailable(false)
      setChecked(true)
      setAwaitingQr(false)
    }
  }, [refresh])

  useEffect(() => {
    if (status.qr || status.connected || status.lastError) setAwaitingQr(false)
  }, [status.qr, status.connected, status.lastError])

  useEffect(() => {
    if (!awaitingQr) return
    const timer = window.setTimeout(() => setAwaitingQr(false), 60000)
    return () => window.clearTimeout(timer)
  }, [awaitingQr])

  const logout = useCallback(async () => {
    if (!API_BASE) {
      setAvailable(false)
      setChecked(true)
      return
    }
    const headers = await authHeaders()
    if (!headers.Authorization) {
      setStatus((prev) => ({
        ...prev,
        lastError: 'Sessão expirada. Entre novamente para desconectar o WhatsApp.',
      }))
      setChecked(true)
      return
    }
    try {
      const response = await fetch(`${API_BASE}/logout`, { method: 'POST', headers })
      setAvailable(true)
      if (!response.ok) {
        const message = await readError(response, 'Falha ao desconectar o WhatsApp.')
        setStatus((prev) => ({ ...prev, lastError: message }))
        return
      }
      wasConnected.current = false
      disconnectWhatsApp()
      await refresh()
    } catch {
      setAvailable(false)
      setChecked(true)
    }
  }, [refresh, disconnectWhatsApp])

  const sendMessage = useCallback(async (to: string, message: string): Promise<SendResult> => {
    if (!API_BASE) {
      return { ok: false, error: 'WhatsApp indisponível sem servidor de backend.' }
    }
    const headers = await authHeaders()
    if (!headers.Authorization) {
      return { ok: false, error: 'Sessão expirada. Entre novamente para enviar mensagens.' }
    }
    try {
      const response = await fetch(`${API_BASE}/send`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, message }),
      })
      const data = (await response.json()) as SendResult & { error?: string }
      return {
        ok: Boolean(data.ok),
        id: data.id ?? null,
        error: data.error ?? (response.ok ? undefined : 'Falha ao enviar a mensagem.'),
      }
    } catch {
      return { ok: false, error: 'Não foi possível falar com o servidor do WhatsApp.' }
    }
  }, [])

  const value = useMemo<GatewayContextValue>(
    () => ({ status, available, checked, qrPending: awaitingQr, refresh, start, logout, sendMessage }),
    [status, available, checked, awaitingQr, refresh, start, logout, sendMessage],
  )

  return <GatewayContext.Provider value={value}>{children}</GatewayContext.Provider>
}

export function useWhatsAppGateway(): GatewayContextValue {
  const context = useContext(GatewayContext)
  if (!context) throw new Error('useWhatsAppGateway deve ser usado dentro de WhatsAppGatewayProvider')
  return context
}
