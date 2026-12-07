import { useEffect, useState } from 'react'
import { Bell, BellRing, Smartphone } from 'lucide-react'
import { Badge, Button, Card, CardHeading } from './ui'
import { useAuth } from '../context/AuthContext'
import { requestBrowserNotifications } from '../lib/browserNotifications'
import { useToast } from './Toast'

const TYPES = [
  { id: 'new_charges', label: 'Novas cobranças', description: 'Quando uma nova cobrança for criada.' },
  { id: 'due_soon', label: 'Cobranças próximas do vencimento', description: 'Lembretes de parcelas que vão vencer.' },
  { id: 'overdue', label: 'Cobranças vencidas', description: 'Avisos de parcelas em atraso.' },
  { id: 'payments', label: 'Pagamentos confirmados', description: 'Quando um recebimento for registrado.' },
  { id: 'new_clients', label: 'Novos clientes', description: 'Quando um cliente for cadastrado.' },
  { id: 'message_errors', label: 'Falhas nas mensagens', description: 'Quando uma mensagem automática não puder ser enviada.' },
] as const

type Preferences = { enabled: boolean; types: Record<string, boolean> }
const DEFAULTS: Preferences = { enabled: false, types: Object.fromEntries(TYPES.map((item) => [item.id, true])) }

export function NotificationPreferences() {
  const { userId } = useAuth()
  const { push } = useToast()
  const storageKey = `faypagament:notification-preferences:${userId || 'guest'}`
  const [preferences, setPreferences] = useState<Preferences>(DEFAULTS)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) setPreferences({ ...DEFAULTS, ...JSON.parse(saved), types: { ...DEFAULTS.types, ...JSON.parse(saved).types } })
    } catch { setPreferences(DEFAULTS) }
    setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  }, [storageKey])

  const save = (next: Preferences) => {
    setPreferences(next)
    localStorage.setItem(storageKey, JSON.stringify(next))
  }

  const enable = async () => {
    setBusy(true)
    try {
      const result = await requestBrowserNotifications()
      setPermission(result)
      if (result === 'granted') {
        save({ ...preferences, enabled: true })
        push('Permissão de notificações ativada neste celular.', 'success')
      } else if (result === 'denied') {
        push('Permissão negada. Altere nas configurações do navegador/celular.', 'danger')
      } else {
        push('Este navegador não oferece suporte a notificações.', 'danger')
      }
    } catch {
      push('Não foi possível ativar as notificações neste dispositivo.', 'danger')
    } finally { setBusy(false) }
  }

  return (
    <Card className="settings-card-gap">
      <CardHeading title="Notificações no celular" subtitle="Escolha quais avisos deseja receber na tela de bloqueio do celular." action={<Badge tone={preferences.enabled && permission === 'granted' ? 'emerald' : 'neutral'} dot>{preferences.enabled && permission === 'granted' ? 'Ativadas' : 'Desativadas'}</Badge>} />
      <div className="notification-preferences">
        <div className="notification-preferences__intro">
          <span className="notification-preferences__icon"><Smartphone size={20} /></span>
          <div><strong>Receber notificações neste celular</strong><p>Ative a permissão do navegador para este dispositivo. Não enviaremos avisos para computadores.</p></div>
        </div>
        {!preferences.enabled || permission !== 'granted' ? (
          <Button type="button" variant="primary" icon={<BellRing size={16} />} loading={busy} onClick={() => void enable()}>Ativar notificações</Button>
        ) : (
          <Button type="button" variant="secondary" icon={<Bell size={16} />} onClick={() => save({ ...preferences, enabled: false })}>Desativar neste celular</Button>
        )}
        {permission === 'denied' ? <p className="field__error">A permissão está bloqueada no navegador. Libere as notificações nas configurações do site no celular.</p> : null}
        <div className="notification-preferences__list">
          <strong>Quero receber avisos sobre:</strong>
          {TYPES.map((item) => (
            <label className="notification-preferences__item" key={item.id}>
              <span><strong>{item.label}</strong><small>{item.description}</small></span>
              <input type="checkbox" checked={preferences.types[item.id] ?? true} disabled={!preferences.enabled} onChange={(event) => save({ ...preferences, types: { ...preferences.types, [item.id]: event.target.checked } })} />
            </label>
          ))}
        </div>
        <p className="field__hint">As preferências ficam salvas neste dispositivo. O envio automático em segundo plano exige a configuração do serviço push do servidor.</p>
      </div>
    </Card>
  )
}
