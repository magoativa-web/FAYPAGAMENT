import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, LogOut, Menu } from 'lucide-react'
import { Avatar, IconButton } from './ui'
import { ConfirmDialog } from './Modal'
import { useAuth } from '../context/AuthContext'
import { PAGE_TITLES } from '../data/navigation'
import { classNames } from '../lib/format'

export function Topbar({ onMenu }: { onMenu: () => void }): ReactNode {
  const { logout, userName, userEmail } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [profileOpen, setProfileOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)

  const pageTitle = PAGE_TITLES[location.pathname] ?? 'Dashboard'

  useEffect(() => {
    setProfileOpen(false)
  }, [location.pathname])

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
          <div className="dropdown-wrap" ref={profileRef}>
            <button
              type="button"
              className={classNames('profile-btn', profileOpen && 'is-active')}
              onClick={() => {
                setProfileOpen((value) => !value)
              }}
              aria-expanded={profileOpen}
            >
              <Avatar name={userName ?? 'Usuário'} size="sm" />
              <span className="profile-btn__text">
                <strong>{userName ?? 'Usuário'}</strong>
                <small>{userEmail ?? ''}</small>
              </span>
              <ChevronDown size={14} className="profile-btn__chevron" />
            </button>
            {profileOpen ? (
              <div className="dropdown dropdown--profile">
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
        message="Você vai sair do FayPagament. Seus dados permanecerão salvos neste dispositivo."
        confirmLabel="Sair da conta"
        icon={<LogOut size={18} />}
      />
    </>
  )
}
