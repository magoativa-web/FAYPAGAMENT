import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { DataProvider } from './store/DataContext'
import { ToastProvider } from './components/Toast'
import { WhatsAppGatewayProvider } from './context/WhatsAppGatewayContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <DataProvider>
        <ToastProvider>
          <WhatsAppGatewayProvider>
            <App />
          </WhatsAppGatewayProvider>
        </ToastProvider>
      </DataProvider>
    </AuthProvider>
  </StrictMode>,
)
