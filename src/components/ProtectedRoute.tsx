import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'

interface ProtectedRouteProps {
  children: ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps): ReactNode {
  const { authed, loading } = useAuth()
  const navigate = useNavigate()
  if (loading) return null
  if (!authed) {
    navigate('/login', { replace: true })
    return null
  }
  return <>{children}</>
}

interface GuestRouteProps {
  children: ReactNode
}

export function GuestRoute({ children }: GuestRouteProps): ReactNode {
  const { authed, loading } = useAuth()
  const navigate = useNavigate()
  if (loading) return null
  if (authed) {
    navigate('/', { replace: true })
    return null
  }
  return <>{children}</>
}
