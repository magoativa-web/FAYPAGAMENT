import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import {
  ChevronRight,
  LogOut,
  Megaphone,
  Moon,
  QrCode,
  Sun,
  X,
} from 'lucide-react'
import { Logo } from './Logo'
import { ConfirmDialog } from './Modal'
import { IconButton } from './ui'
import { useData } from '../store/DataContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from './Toast'
import { MAIN_NAV, MANAGEMENT_NAV, PARTNER_NAV } from '../data/navigation'
import { classNames } from '../lib/format'
import { installmentStatus } from '../lib/loan'

export function Sidebar({
  open,
  onNavigate,
}: {
  open: boolean
  onNavigate?: () => void
}): ReactNode {
  const { db, syncState, updateSettings } = useData()
  const { logout, isMaster } = useAuth()
  const { push } = useToast()
  const [confirmLogout, setConfirmLogout] = useState(false)

  const unread = db.notifications.filter((item) => !item.read).length
  const overdue = db.installments.filter(
    (item) => installmentStatus(item) === 'atrasada' && item.contractId !== 'ct-10',
  ).length
  const theme = db.settings.theme

  const navClass = ({ isActive }: { isActive: boolean }) =>
    classNames('nav-item', isActive && 'nav-item--active')

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    updateSettings({ theme: next })
    push(next === 'dark' ? 'Tema escuro ativado.' : 'Tema claro ativado.', 'info')
  }

  return (
    <>
      <div className={classNames('sidebar-overlay', open && 'sidebar-overlay--visible')} onClick={onNavigate} />
      <aside className={classNames('sidebar', open && 'sidebar--open')} aria-label="Menu principal">
        <div className="sidebar__glow" />
        <div className="sidebar__brand">
          <Logo />
          <IconButton label="Fechar menu" className="sidebar__close" onClick={onNavigate}>
            <X size={18} />
          </IconButton>
        </div>

        <nav className="sidebar__nav">
          <span className="nav-group-label">Principal</span>
          {MAIN_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={navClass}
                onClick={onNavigate}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.to === '/parcelas' && overdue > 0 ? (
                  <span className="nav-badge nav-badge--warn">{overdue}</span>
                ) : null}
              </NavLink>
            )
          })}

          <span className="nav-group-label">Central de gestão</span>
          {MANAGEMENT_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink key={item.to} to={item.to} className={navClass} onClick={onNavigate}>
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.to === '/notificacoes' && unread > 0 ? (
                  <span className="nav-badge">{unread}</span>
                ) : null}
                {item.to === '/whatsapp' ? (
                  <span
                    className={classNames(
                      'nav-status-dot',
                      db.whatsapp.connected ? 'nav-status-dot--on' : 'nav-status-dot--off',
                    )}
                  />
                ) : null}
              </NavLink>
            )
          })}

          <span className="nav-group-label">Parceiros</span>
          {PARTNER_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink key={item.to} to={item.to} className={navClass} onClick={onNavigate}>
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <footer className="sidebar__footer">
          <NavLink
            to="/whatsapp"
            className={({ isActive }) =>
              classNames('sidebar-wa-link', isActive && 'sidebar-wa-link--active')
            }
            onClick={onNavigate}
          >
            <span className="sidebar-wa">
              <span className={classNames('pulse-dot', db.whatsapp.connected && 'pulse-dot--on')} />
              <span className="sidebar-wa__label">
                <strong>WhatsApp</strong>
                <small>
                  {db.whatsapp.connected ? `Conectado · ${db.whatsapp.number}` : 'Conectar dispositivo'}
                </small>
              </span>
              {db.whatsapp.connected ? <span className="sidebar-wa__check">✓</span> : <QrCode size={16} />}
            </span>
          </NavLink>

          <NavLink
            to="/cobrancas"
            className={({ isActive }) =>
              classNames('sidebar-collection', isActive && 'sidebar-collection--active')
            }
            onClick={onNavigate}
          >
            <span className="sidebar-collection__icon">
              <Megaphone size={18} />
            </span>
            <span className="sidebar-collection__text">
              <strong>Cobranças</strong>
              <small>{overdue > 0 ? `${overdue} em atraso` : 'Tudo em dia'}</small>
            </span>
            <ChevronRight size={16} />
          </NavLink>

          <div className="sidebar__actions">
            <button type="button" className="sidebar-action" onClick={() => setConfirmLogout(true)}>
              <LogOut size={17} />
              <span>Sair</span>
            </button>
            <button type="button" className="sidebar-action" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              <span>{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
            </button>
          </div>
          <div className="sidebar__meta">
            <span className={classNames('sync-dot', `sync-dot--${syncState}`)} />
            <span>
              {syncState === 'synced'
                ? 'Supabase conectado'
                : syncState === 'loading'
                  ? 'Sincronizando...'
                  : syncState === 'error'
                    ? 'Modo local'
                    : 'Armazenamento local'}
            </span>
            {isMaster ? (
              <span className="admin-badge">Administrador</span>
            ) : null}
            <span className="sidebar__meta-sep">•</span>
            <span>FAYPAGAMENT 1.0</span>
          </div>
        </footer>
      </aside>

      <ConfirmDialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={logout}
        title="Encerrar sessão"
        message="Você vai sair do FayPagament. Seus dados permanecerão salvos neste dispositivo."
        confirmLabel="Sair da conta"
        icon={<LogOut size={18} />}
      />
    </>
  )
}
