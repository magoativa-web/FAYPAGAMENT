import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, LogOut, Menu, Moon, Settings, Sun } from 'lucide-react'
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
              label={whatsappLabel}
              className={`topbar__whatsapp topbar__whatsapp--${whatsappState}`}
              onClick={() => navigate('/whatsapp')}
            >
              <svg className="topbar__whatsapp-logo" viewBox="0 0 24 24" role="img" aria-label="WhatsApp">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475c-.883-.788-1.48-1.761-1.653-2.059c-.173-.297-.018-.458.13-.606c.134-.133.298-.347.446-.52s.198-.298.298-.497c.099-.198.05-.371-.025-.52s-.669-1.612-.916-2.207c-.242-.579-.487-.5-.669-.51c-.173-.008-.371-.01-.57-.01c-.198 0-.52.074-.792.372c-.272.297-1.04 1.016-1.04 2.479c0 1.462 1.065 2.875 1.213 3.074s2.096 3.2 5.077 4.487c.709.306 1.262.489 1.694.625c.712.227 1.36.195 1.871.118c.571-.085 1.758-.719 2.006-1.413s.248-1.289.173-1.413c-.074-.124-.272-.347-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214l-3.741.982l.998-3.648l-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884c2.64 0 5.122 1.03 6.988 2.898a9.82 9.82 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.82 11.82 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.9 11.9 0 0 1 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 0 0-3.48-8.413" />
              </svg>
            </IconButton>
            <IconButton
              label={isDark ? 'Ativar tema claro' : 'Ativar tema escuro'}
              onClick={() => void toggleTheme()}
              disabled={themeSaving}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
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
