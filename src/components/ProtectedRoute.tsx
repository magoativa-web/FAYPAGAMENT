import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'

interface ProtectedRouteProps {
  children: ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps): ReactNode {
  const { authed, loading } = useAuth()
  if (loading) return null
  if (!authed) return <Navigate to="/login" replace />
  return <>{children}</>
}

interface GuestRouteProps {
  children: ReactNode
}

export function GuestRoute({ children }: GuestRouteProps): ReactNode {
  const { authed, loading } = useAuth()
  if (loading) return null
  if (authed) return <Navigate to="/" replace />
  return <>{children}</>
}
