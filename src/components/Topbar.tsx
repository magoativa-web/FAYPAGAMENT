import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  CheckCheck,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Sun,
} from 'lucide-react'
import { Avatar, Button, IconButton } from './ui'
import { CommandPalette } from './CommandPalette'
import { ConfirmDialog } from './Modal'
import { NotificationIcon } from './NotificationIcon'
import { useData } from '../store/DataContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from './Toast'
import { PAGE_TITLES } from '../data/navigation'
import { formatTime } from '../lib/dates'
import { firstName, classNames } from '../lib/format'

function whenLabel(value: string): string {
  const date = new Date(value)
  const now = new Date()
  if (date.toDateString() === now.toDateString()) return formatTime(value)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem'
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(date).replace('.', '')
}

export function Topbar({ onMenu }: { onMenu: () => void }): ReactNode {
  const { db, updateSettings, markNotificationRead, markAllNotificationsRead } = useData()
  const { logout, userName, userEmail } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)

  const unread = db.notifications.filter((item) => !item.read).length
  const notifications = [...db.notifications]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)
  const pageTitle = PAGE_TITLES[location.pathname] ?? 'Dashboard'

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) setNotifOpen(false)
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    setNotifOpen(false)
    setProfileOpen(false)
  }, [location.pathname])

  const toggleTheme = () => {
    const next = db.settings.theme === 'dark' ? 'light' : 'dark'
    updateSettings({ theme: next })
    push(next === 'dark' ? 'Tema escuro ativado.' : 'Tema claro ativado.', 'info')
    setProfileOpen(false)
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar__left">
          <IconButton label="Abrir menu" className="topbar__menu" onClick={onMenu}>
            <Menu size={20} />
          </IconButton>
          <div className="crumb">
            <span className="crumb__shield">
              <ShieldCheck size={26} strokeWidth={2} />
            </span>
            <span className="crumb__panel">Painel de gestão</span>
            <span className="crumb__sep">/</span>
            <span className="crumb__page">{pageTitle}</span>
          </div>
        </div>

        <div className="topbar__right">
          <button type="button" className="topbar-search" onClick={() => setSearchOpen(true)}>
            <Search size={16} />
            <span>Buscar na operação</span>
            <kbd className="kbd">⌘ K</kbd>
          </button>

          <Button
            variant="secondary"
            size="sm"
            icon={<Plus size={15} />}
            className="topbar__cta"
            onClick={() => navigate('/contratos?novo=1')}
          >
            Novo contrato
          </Button>

          <div className="dropdown-wrap" ref={notifRef}>
            <IconButton
              label="Notificações"
              className={classNames('topbar__bell', notifOpen && 'is-active')}
              onClick={() => {
                setNotifOpen((value) => !value)
                setProfileOpen(false)
              }}
              aria-expanded={notifOpen}
            >
              <Bell size={19} />
              {unread > 0 ? <span className="notif-dot" /> : null}
            </IconButton>
            {notifOpen ? (
              <div className="dropdown dropdown--notifications">
                <div className="dropdown__head">
                  <div>
                    <strong>Notificações</strong>
                    <span>{unread > 0 ? `${unread} não lidas` : 'Tudo em dia'}</span>
                  </div>
                  {unread > 0 ? (
                    <button type="button" className="dropdown__link" onClick={markAllNotificationsRead}>
                      <CheckCheck size={14} /> Marcar lidas
                    </button>
                  ) : null}
                </div>
                <div className="notification-list">
                  {notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={classNames('notification-row', !item.read && 'notification-row--unread')}
                      onClick={() => {
                        markNotificationRead(item.id)
                        if (item.href) navigate(item.href)
                        setNotifOpen(false)
                      }}
                    >
                      <NotificationIcon type={item.type} size="sm" />
                      <span className="notification-row__content">
                        <strong>{item.title}</strong>
                        <span>{item.message}</span>
                        <small>{whenLabel(item.date)}</small>
                      </span>
                      {!item.read ? <span className="notification-row__dot" /> : null}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="dropdown__footer"
                  onClick={() => {
                    setNotifOpen(false)
                    navigate('/notificacoes')
                  }}
                >
                  Ver todas as notificações
                </button>
              </div>
            ) : null}
          </div>

          <div className="dropdown-wrap" ref={profileRef}>
            <button
              type="button"
              className={classNames('profile-btn', profileOpen && 'is-active')}
              onClick={() => {
                setProfileOpen((value) => !value)
                setNotifOpen(false)
              }}
              aria-expanded={profileOpen}
            >
              <Avatar name={userName ?? db.settings.ownerName} size="sm" />
              <span className="profile-btn__text">
                <strong>{firstName(userName ?? db.settings.ownerName)}</strong>
                <small>{db.settings.companyName}</small>
              </span>
              <ChevronDown size={14} className="profile-btn__chevron" />
            </button>
            {profileOpen ? (
              <div className="dropdown dropdown--profile">
                <div className="dropdown__profile-head">
                  <Avatar name={userName ?? db.settings.ownerName} size="md" />
                  <div>
                    <strong>{userName ?? db.settings.ownerName}</strong>
                    <span>{userEmail ?? db.settings.email}</span>
                  </div>
                </div>
                <div className="dropdown__menu">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/configuracoes')
                    }}
                  >
                    <Settings size={16} /> Configurações
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/revenda')
                    }}
                  >
                    <Store size={16} /> Minha revenda
                  </button>
                  <button type="button" onClick={toggleTheme}>
                    {db.settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                    {db.settings.theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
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

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={logout}
        title="Encerrar sessão"
        message="Você vai sair do FayPagament. Seus dados permanecem salvos neste dispositivo."
        confirmLabel="Sair da conta"
        icon={<LogOut size={18} />}
      />
    </>
  )
}
