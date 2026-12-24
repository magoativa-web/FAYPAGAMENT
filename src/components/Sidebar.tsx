import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import {
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react'
import { Logo } from './Logo'
import { IconButton } from './ui'
import { useData } from '../store/DataContext'
import { useAuth } from '../context/AuthContext'
import { MAIN_NAV, WHATSAPP_NAV, MESSAGES_NAV, AUTOMATIONS_NAV, PLAN_NAV, REFERRAL_NAV, BACKUP_NAV, MASTER_NAV, CONFIG_NAV } from '../data/navigation'
import { classNames } from '../lib/format'
import { installmentStatus } from '../lib/loan'

export function Sidebar({
  open,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  open: boolean
  onNavigate?: () => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}): ReactNode {
  const { db } = useData()
  const { isMaster } = useAuth()

  const overdue = db.installments.filter(
    (item) => installmentStatus(item) === 'atrasada',
  ).length

  const navClass = ({ isActive }: { isActive: boolean }) =>
    classNames('nav-item', isActive && 'nav-item--active')

  return (
    <>
      <div className={classNames('sidebar-overlay', open && 'sidebar-overlay--visible')} onClick={onNavigate} />
      <aside className={classNames('sidebar', open && 'sidebar--open', collapsed && 'sidebar--collapsed')} aria-label="Menu principal">
        <div className="sidebar__glow" />
        <div className="sidebar__brand">
          <Logo compact={collapsed} />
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

          {WHATSAPP_NAV && (
            <NavLink
              key={WHATSAPP_NAV.to}
              to={WHATSAPP_NAV.to}
              className={navClass}
              onClick={onNavigate}
            >
              <WHATSAPP_NAV.icon size={18} strokeWidth={1.9} />
              <span>{WHATSAPP_NAV.label}</span>
            </NavLink>
          )}

          {[MESSAGES_NAV, AUTOMATIONS_NAV].map((item) => (
            <NavLink key={item.to} to={item.to} className={navClass} onClick={onNavigate}>
              <item.icon size={18} strokeWidth={1.9} />
              <span>{item.label}</span>
            </NavLink>
          ))}

          <NavLink
            key={PLAN_NAV.to}
            to={PLAN_NAV.to}
            className={navClass}
            onClick={onNavigate}
          >
            <PLAN_NAV.icon size={18} strokeWidth={1.9} />
            <span>{PLAN_NAV.label}</span>
          </NavLink>

          <NavLink
            key={REFERRAL_NAV.to}
            to={REFERRAL_NAV.to}
            className={({ isActive }) => classNames(navClass({ isActive }), 'nav-item--referral')}
            onClick={onNavigate}
            title={REFERRAL_NAV.label}
          >
            <REFERRAL_NAV.icon size={18} strokeWidth={2} />
            <span>{REFERRAL_NAV.label}</span>
          </NavLink>

          <NavLink key={BACKUP_NAV.to} to={BACKUP_NAV.to} className={navClass} title={BACKUP_NAV.label} onClick={onNavigate}>
            <BACKUP_NAV.icon size={18} strokeWidth={1.9} />
            <span>{BACKUP_NAV.label}</span>
          </NavLink>

          {isMaster ? <NavLink key={MASTER_NAV.to} to={MASTER_NAV.to} className={navClass} title={MASTER_NAV.label} onClick={onNavigate}><MASTER_NAV.icon size={18} strokeWidth={1.9} /><span>{MASTER_NAV.label}</span></NavLink> : null}

          <NavLink
            key={CONFIG_NAV.to}
            to={CONFIG_NAV.to}
            className={navClass}
            onClick={onNavigate}
          >
            <CONFIG_NAV.icon size={18} strokeWidth={1.9} />
            <span>{CONFIG_NAV.label}</span>
          </NavLink>
        </nav>

        <footer className="sidebar__footer">
          <div className="sidebar__actions">
            <button
              type="button"
              className="sidebar-action sidebar-collapse-action"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
              title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            >
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              <span>{collapsed ? 'Expandir menu' : 'Recolher menu'}</span>
            </button>
          </div>
          <div className="sidebar__meta">
            <span className={classNames('sync-dot', `sync-dot--${db.settings.theme === 'dark' ? 'dark' : 'light'}`)} />
            <span className="sidebar__meta-sep">•</span>
            <span>FAYPAGAMENT 1.0</span>
          </div>
        </footer>
      </aside>

    </>
  )
}
