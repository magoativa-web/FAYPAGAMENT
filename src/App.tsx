import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Button } from './components/ui'
import { AppLayout } from './components/AppLayout'
import { Dashboard } from './pages/Dashboard'
import { Clientes } from './pages/Clientes'
import { Contratos } from './pages/Contratos'
import { Parcelas } from './pages/Parcelas'
import { Recebimentos } from './pages/Recebimentos'
import { Financeiro } from './pages/Financeiro'
import { Notificacoes } from './pages/Notificacoes'
import { WhatsAppPage } from './pages/WhatsApp'
import { MensagensPage } from './pages/Mensagens'
import { AutomacoesPage } from './pages/Automacoes'
import { Configuracoes } from './pages/Configuracoes'
import { MeuPlano } from './pages/MeuPlano'
import { IndiqueEGanhe } from './pages/IndiqueEGanhe'
import { Backup } from './pages/Backup'
import { PainelMaster } from './pages/PainelMaster'
import { Login } from './pages/Login'
import { Cadastro } from './pages/Cadastro'
import { RedefinirSenha } from './pages/RedefinirSenha'
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute'

import { useAuth } from './context/AuthContext'
import { registerNotificationWorker } from './lib/browserNotifications'

function MasterOnly({ children }: { children: ReactNode }) {
  const { isMaster, loading } = useAuth()
  if (loading) return null
  return isMaster ? <>{children}</> : <Navigate to="/" replace />
}

const LAST_APP_LOCATION_KEY = 'faypagament:last-app-location'

function RestoreLastLocation() {
  const location = useLocation()
  const navigate = useNavigate()
  const firstRender = useRef(true)
  const currentLocation = useRef(location.pathname + location.search + location.hash)

  useEffect(() => {
    currentLocation.current = location.pathname + location.search + location.hash
    const isAuthPage = ['/login', '/cadastro', '/redefinir-senha'].includes(location.pathname)
    if (firstRender.current) {
      firstRender.current = false
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      const isReload = navigation?.type === 'reload'
      const savedLocation = sessionStorage.getItem(LAST_APP_LOCATION_KEY)
      // Alguns ambientes de hospedagem entregam o app pela rota raiz após o refresh.
      // Nesse caso, recuperamos a última rota interna visitada.
      if (isReload && (location.pathname === '/' || location.pathname === '/index.html') && savedLocation && savedLocation !== '/') {
        navigate(savedLocation, { replace: true })
        return
      }
    }
    if (!isAuthPage) {
      sessionStorage.setItem(LAST_APP_LOCATION_KEY, currentLocation.current)
    }
  }, [location.pathname, location.search, location.hash, navigate])

  useEffect(() => {
    const persistCurrentLocation = () => {
      const path = currentLocation.current
      if (path && !['/login', '/cadastro', '/redefinir-senha'].includes(path.split('?')[0].split('#')[0])) {
        sessionStorage.setItem(LAST_APP_LOCATION_KEY, path)
      }
    }
    window.addEventListener('pagehide', persistCurrentLocation)
    window.addEventListener('beforeunload', persistCurrentLocation)
    return () => {
      window.removeEventListener('pagehide', persistCurrentLocation)
      window.removeEventListener('beforeunload', persistCurrentLocation)
    }
  }, [])

  return null
}

function App() {
  const { loading, supabaseError } = useAuth()

  useEffect(() => {
    void registerNotificationWorker()
  }, [])

  if (loading) {
    return (
      <div className="app-loading">
        <div className="app-loading__mark">
          <svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true">
            <rect x="1" y="1" width="46" height="46" rx="13" fill="#0b3829" />
            <path d="M16.5 34V14h16v4.8H21.6v4h9.2v4.6h-9.2V34z" fill="#f2f8f5" />
            <circle cx="35" cy="13.5" r="3.8" fill="#e9b964" />
          </svg>
        </div>
        <span>Verificando sua sessão...</span>
      </div>
    )
  }

  if (supabaseError) {
    return (
      <div className="error-page">
        <div className="error-card">
          <div className="error-icon" style={{ color: '#f87171' }}>⚠️</div>
          <h2>Supabase não configurado</h2>
          <p>{supabaseError}</p>
          <p>Defina as variáveis <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> no Vercel.</p>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Recarregar página
          </Button>
        </div>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <RestoreLastLocation />
      <Routes>
        <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/redefinir-senha" element={<GuestRoute><RedefinirSenha /></GuestRoute>} />
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="/clientes" element={<Clientes />} />
          <Route path="/contratos" element={<Contratos />} />
          <Route path="/parcelas" element={<Parcelas />} />
          <Route path="/recebimentos" element={<Recebimentos />} />
          <Route path="/financeiro" element={<Financeiro />} />
          <Route path="/notificacoes" element={<Notificacoes />} />
          <Route path="/whatsapp" element={<WhatsAppPage />} />
          <Route path="/mensagens" element={<MensagensPage />} />
          <Route path="/automacoes" element={<AutomacoesPage />} />
          <Route path="/configuracoes" element={<Configuracoes />} />
          <Route path="/meu-plano" element={<MeuPlano />} />
          <Route path="/indique-e-ganhe" element={<IndiqueEGanhe />} />
          <Route path="/backup" element={<Backup />} />
          <Route path="/painel-master" element={<ProtectedRoute><MasterOnly><PainelMaster /></MasterOnly></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
