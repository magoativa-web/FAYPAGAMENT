import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, LogOut, Menu, MessageCircle, Moon, Phone, Settings, Sun } from 'lucide-react'
import { Avatar, IconButton } from './ui'
import { ConfirmDialog } from './Modal'
import { useData } from '../store/DataContext'
import { useWhatsAppGateway } from '../context/WhatsAppGatewayContext'
import { useToast } from './Toast'
import { useAuth } from '../context/AuthContext'
import { PAGE_TITLES } from '../data/navigation'
import { classNames } from '../lib/format'

export function Topbar({ onMenu }: { onMenu: () => void }): ReactNode {
  const { db, saveSettings } = useData()
  const gateway = useWhatsAppGateway()
  const { push } = useToast()
  const { logout, userName, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [profileOpen, setProfileOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [themeSaving, setThemeSaving] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)
  const themeLock = useRef(false)

  const pageTitle = PAGE_TITLES[location.pathname] ?? 'Dashboard'
  const displayName = userName?.trim() || String(user?.user_metadata?.nome ?? '').trim() || db.settings.ownerName?.trim() || 'Conta'
  const isDark = db.settings.theme === 'dark'
  const unread = db.notifications.filter((item) => !item.read).length
  const whatsappState = !gateway.checked || gateway.status.connecting
    ? 'unstable'
    : gateway.available && gateway.status.connected && !gateway.status.lastError
      ? 'connected'
      : 'disconnected'
  const whatsappLabel = whatsappState === 'connected'
    ? 'WhatsApp conectado'
    : whatsappState === 'unstable'
      ? 'WhatsApp instável ou verificando conexão'
      : gateway.status.lastError || 'WhatsApp desconectado ou com erro'

  useEffect(() => {
    setProfileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!profileOpen) return

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileRef.current?.contains(event.target)) {
        setProfileOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [profileOpen])

  const toggleTheme = async () => {
    if (themeLock.current) return
    themeLock.current = true
    setThemeSaving(true)
    try {
      await saveSettings({ theme: isDark ? 'light' : 'dark' })
    } catch {
      push('Não foi possível sincronizar o tema. A preferência ficou aplicada neste dispositivo.', 'info')
    } finally {
      themeLock.current = false
      setThemeSaving(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar__left">
          <IconButton label="Abrir menu" className="topbar__menu" onClick={onMenu}>
            <Menu size={20} />
          </IconButton>
          <div className="crumb">
            <span className="crumb__page">{pageTitle}</span>
          </div>
        </div>

        <div className="topbar__right">
          <div className="topbar__tools">
            <IconButton
              label={isDark ? 'Ativar tema claro' : 'Ativar tema escuro'}
              onClick={() => void toggleTheme()}
              disabled={themeSaving}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </IconButton>
            <IconButton
              label={whatsappLabel}
              className={`topbar__whatsapp topbar__whatsapp--${whatsappState}`}
              onClick={() => navigate('/whatsapp')}
            >
              <span className="topbar__whatsapp-icon"><MessageCircle size={19} /><Phone size={9} /></span>
              <span className="topbar__whatsapp-dot" aria-hidden="true" />
            </IconButton>
            <IconButton
              label={unread > 0 ? `Notificações (${unread} não lidas)` : 'Notificações'}
              className="topbar__bell"
              onClick={() => navigate('/notificacoes')}
            >
              <Bell size={18} />
              {unread > 0 ? <span className="notif-dot" /> : null}
            </IconButton>
          </div>

          <div className="dropdown-wrap" ref={profileRef}>
            <button
              type="button"
              className={classNames('profile-btn', profileOpen && 'is-active')}
              onClick={() => {
                setProfileOpen((value) => !value)
              }}
              aria-expanded={profileOpen}
            >
              <Avatar name={displayName} image={db.settings.profileImage} size="sm" />
              <span className="profile-btn__text">
                <strong>{displayName}</strong>
              </span>
              <ChevronDown size={14} className="profile-btn__chevron" />
            </button>
            {profileOpen ? (
              <div className="dropdown dropdown--profile">
                <div className="dropdown__menu">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      void toggleTheme()
                    }}
                  >
                    {isDark ? <Sun size={16} /> : <Moon size={16} />}
                    {isDark ? 'Tema claro' : 'Tema escuro'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/notificacoes')
                    }}
                  >
                    <Bell size={16} /> Notificações
                    {unread > 0 ? <span className="nav-badge nav-badge--warn">{unread}</span> : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/configuracoes')
                    }}
                  >
                    <Settings size={16} /> Configurações
                  </button>
                </div>
                <div className="dropdown__menu dropdown__menu--border">
                  <button
                    type="button"
                    className="dropdown__danger"
                    onClick={() => {
                      setProfileOpen(false)
                      setLogoutOpen(true)
                    }}
                  >
                    <LogOut size={16} /> Sair da conta
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
        title="Encerrar sessão"
        message="Você vai sair do FayPagament. Seus dados permanecerão salvos."
        confirmLabel="Sair da conta"
        icon={<LogOut size={18} />}
      />
    </>
  )
}
