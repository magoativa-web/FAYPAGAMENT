import { useEffect, useState } from 'react'
import { Bell, BellRing, Smartphone } from 'lucide-react'
import { Card, CardHeading } from './ui'
import { useAuth } from '../context/AuthContext'
import { requestBrowserNotifications } from '../lib/browserNotifications'
import { useToast } from './Toast'

const TYPES = [
  { id: 'new_charges', label: 'Novas cobranças', description: 'Quando uma nova cobrança for criada.' },
  { id: 'due_soon', label: 'Próximos vencimentos', description: 'Lembretes de parcelas que vão vencer.' },
  { id: 'overdue', label: 'Cobranças vencidas', description: 'Avisos de parcelas em atraso.' },
  { id: 'payments', label: 'Pagamentos confirmados', description: 'Quando um recebimento for registrado.' },
  { id: 'new_clients', label: 'Novos clientes', description: 'Quando um cliente for cadastrado.' },
  { id: 'message_errors', label: 'Falhas nas mensagens', description: 'Quando uma mensagem automática falhar.' },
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
  const active = preferences.enabled && permission === 'granted'

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        setPreferences({ ...DEFAULTS, ...parsed, types: { ...DEFAULTS.types, ...parsed.types } })
      }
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
        push('Permissão de notificações ativada neste dispositivo.', 'success')
      } else if (result === 'denied') {
        push('Permissão bloqueada. Libere as notificações nas configurações do navegador.', 'danger')
      } else {
        push('Este navegador não oferece suporte a notificações.', 'danger')
      }
    } catch {
      push('Não foi possível ativar as notificações neste dispositivo.', 'danger')
    } finally { setBusy(false) }
  }

  return (
    <Card className="settings-card-gap notification-settings-card">
      <CardHeading
        title="Notificações no celular"
        subtitle="Escolha os avisos que deseja receber neste dispositivo."
        action={<span className={`notification-status ${active ? 'is-active' : ''}`}><span />{active ? 'Ativadas' : 'Desativadas'}</span>}
      />
      <div className="notification-preferences">
        <div className={`notification-hero ${active ? 'notification-hero--active' : ''}`}>
          <div className="notification-hero__symbol"><Smartphone size={23} /></div>
          <div className="notification-hero__copy">
            <strong>{active ? 'Seu dispositivo está autorizado' : 'Ative os avisos do FAYPAGAMENT'}</strong>
            <p>{active ? 'A permissão do navegador está liberada neste dispositivo.' : 'Receba alertas importantes sem precisar abrir o sistema.'}</p>
          </div>
          {active ? (
            <button className="notification-action notification-action--off" type="button" onClick={() => save({ ...preferences, enabled: false })}><Bell size={16} /> Desativar</button>
          ) : (
            <button className="notification-action" type="button" disabled={busy || permission === 'unsupported'} onClick={() => void enable()}>
              <BellRing size={16} /> {busy ? 'Ativando...' : 'Ativar notificações'}
            </button>
          )}
        </div>
        {permission === 'denied' ? <p className="notification-permission-error">A permissão está bloqueada. Abra as configurações do site no navegador e permita notificações.</p> : null}
        {permission === 'unsupported' ? <p className="notification-permission-error">Este navegador não oferece suporte a notificações.</p> : null}

        <div className="notification-section-heading">
          <div><strong>Tipos de aviso</strong><span>Personalize o que aparece nas notificações.</span></div>
          <small>{TYPES.filter((item) => preferences.types[item.id] ?? true).length} de {TYPES.length} selecionados</small>
        </div>
        <div className="notification-preferences__list">
          {TYPES.map((item) => (
            <label className={`notification-preferences__item ${!active ? 'is-disabled' : ''}`} key={item.id}>
              <span><strong>{item.label}</strong><small>{item.description}</small></span>
              <input
                type="checkbox"
                role="switch"
                checked={preferences.types[item.id] ?? true}
                disabled={!active}
                onChange={(event) => save({ ...preferences, types: { ...preferences.types, [item.id]: event.target.checked } })}
              />
            </label>
          ))}
        </div>
        <p className="notification-footnote">As preferências ficam salvas neste dispositivo. O envio automático em segundo plano ainda exige a configuração do serviço push no servidor.</p>
      </div>
    </Card>
  )
}
