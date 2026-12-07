import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { PAGE_TITLES } from '../data/navigation'

export function AppLayout(): ReactNode {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('faypagament:sidebar-collapsed') === 'true')

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((current) => {
      const next = !current
      localStorage.setItem('faypagament:sidebar-collapsed', String(next))
      return next
    })
  }
  const shellRef = useRef<HTMLDivElement>(null)
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    setSidebarOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!sidebarOpen) return
    const closeOnOutsideTap = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('.sidebar') || target.closest('.topbar__menu')) return
      setSidebarOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideTap, true)
    return () => document.removeEventListener('pointerdown', closeOnOutsideTap, true)
  }, [sidebarOpen])

  useEffect(() => {
    const title = PAGE_TITLES[location.pathname] ?? 'Dashboard'
    document.title = `${title} | FayPagament`
  }, [location.pathname])

  return (
    <div className={`app-shell${sidebarCollapsed ? " app-shell--sidebar-collapsed" : ""}`} ref={shellRef}>
      <Sidebar open={sidebarOpen} onNavigate={() => setSidebarOpen(false)} collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebarCollapsed} />
      <div className="app-main">
        <Topbar onMenu={() => setSidebarOpen(true)} />
        <main className="page">
          <div className="page__glow" aria-hidden="true" />
          <div className="page-enter" key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
