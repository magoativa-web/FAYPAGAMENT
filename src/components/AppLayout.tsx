import { useEffect, useState, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { PAGE_TITLES } from '../data/navigation'

export function AppLayout(): ReactNode {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    setSidebarOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    const title = PAGE_TITLES[location.pathname] ?? 'Dashboard'
    document.title = `${title} | FayPagament`
  }, [location.pathname])

  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onNavigate={() => setSidebarOpen(false)} />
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
