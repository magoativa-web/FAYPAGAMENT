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

const API_URL = import.meta.env.VITE_WHATSAPP_API_URL?.trim()

interface GatewayStatus {
  connected: boolean
  connecting: boolean
  qr: string | null
  phone: string | null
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
  refresh: () => Promise<void>
  start: () => Promise<void>
  logout: () => Promise<void>
  sendMessage: (to: string, message: string) => Promise<SendResult>
}

const EMPTY_STATUS: GatewayStatus = {
  connected: false,
  connecting: false,
  qr: null,
  phone: null,
  lastError: null,
}

const GatewayContext = createContext<GatewayContextValue | null>(null)

export function WhatsAppGatewayProvider({ children }: { children: ReactNode }): ReactNode {
  const { db, connectWhatsApp, disconnectWhatsApp } = useData()
  const [status, setStatus] = useState<GatewayStatus>(EMPTY_STATUS)
  const [available, setAvailable] = useState(false)
  const [checked, setChecked] = useState(false)
  const wasConnected = useRef(false)

  const refresh = useCallback(async () => {
    if (!API_URL) {
      setAvailable(false)
      setChecked(true)
      return
    }
    try {
      const response = await fetch(`${API_URL}/whatsapp/status`)
      if (!response.ok) throw new Error('API indisponível')
      const data = (await response.json()) as Partial<GatewayStatus>
      setStatus({
        connected: Boolean(data.connected),
        connecting: Boolean(data.connecting),
        qr: typeof data.qr === 'string' ? data.qr : null,
        phone: typeof data.phone === 'string' ? data.phone : null,
        lastError: typeof data.lastError === 'string' ? data.lastError : null,
      })
      setAvailable(true)
    } catch {
      setAvailable(false)
      setStatus(EMPTY_STATUS)
    } finally {
      setChecked(true)
    }
  }, [API_URL])

  useEffect(() => {
    void refresh()
    const timer = API_URL ? window.setInterval(() => void refresh(), 2500) : null
    return () => {
      if (timer) window.clearInterval(timer)
    }
  }, [refresh, API_URL])

  useEffect(() => {
    if (!available) return
    if (status.connected && !wasConnected.current) {
      connectWhatsApp(status.phone || db.settings.phone)
    }
    if (!status.connected && wasConnected.current) {
      disconnectWhatsApp()
    }
    wasConnected.current = status.connected
  }, [available, status.connected, status.phone, db.settings.phone, connectWhatsApp, disconnectWhatsApp])

  const start = useCallback(async () => {
    if (!API_URL) {
      setAvailable(false)
      setChecked(true)
      return
    }
    try {
      await fetch(`${API_URL}/whatsapp/start`, { method: 'POST' })
      await refresh()
    } catch {
      setAvailable(false)
      setChecked(true)
    }
  }, [refresh, API_URL])

  const logout = useCallback(async () => {
    if (!API_URL) {
      setAvailable(false)
      setChecked(true)
      return
    }
    try {
      await fetch(`${API_URL}/whatsapp/logout`, { method: 'POST' })
      await refresh()
    } catch {
      setAvailable(false)
    } finally {
      setChecked(true)
    }
    wasConnected.current = false
    disconnectWhatsApp()
  }, [refresh, disconnectWhatsApp, API_URL])

  const sendMessage = useCallback(async (to: string, message: string): Promise<SendResult> => {
    if (!API_URL) {
      return { ok: false, error: 'WhatsApp indisponível sem servidor de backend.' }
    }
    try {
      const response = await fetch(`${API_URL}/whatsapp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
  }, [API_URL])

  const value = useMemo<GatewayContextValue>(
    () => ({ status, available, checked, refresh, start, logout, sendMessage }),
    [status, available, checked, refresh, start, logout, sendMessage],
  )

  return <GatewayContext.Provider value={value}>{children}</GatewayContext.Provider>
}

export function useWhatsAppGateway(): GatewayContextValue {
  const context = useContext(GatewayContext)
  if (!context) throw new Error('useWhatsAppGateway deve ser usado dentro de WhatsAppGatewayProvider')
  return context
}
