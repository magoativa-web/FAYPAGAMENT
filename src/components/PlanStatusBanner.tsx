import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock3, Crown } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Button } from './ui'

function daysUntil(value: string): number {
  const end = new Date(value)
  const today = new Date()
  end.setHours(0, 0, 0, 0)
  today.setHours(0, 0, 0, 0)
  return Math.ceil((end.getTime() - today.getTime()) / 86400000)
}

export function PlanStatusBanner(): ReactNode {
  const { isMaster, planStatus, trialEndsAt, planExpiresAt } = useAuth()
  const navigate = useNavigate()
  if (isMaster || planStatus === 'master') {
    return <div className="plan-status plan-status--master"><Crown size={18}/><div><strong>Acesso Master — vitalício</strong><span>Seu acesso administrativo não possui vencimento.</span></div></div>
  }
  const trial = planStatus === 'trial'
  const expiry = trial ? trialEndsAt : planExpiresAt
  if (!expiry) return null
  const days = daysUntil(expiry)
  const date = new Date(expiry).toLocaleDateString('pt-BR')
  const message = days < 0 ? 'Plano vencido' : days === 0 ? 'Vence hoje' : days === 1 ? 'Vence em 1 dia' : `Vence em ${days} dias`
  const show = trial || days <= 3
  if (!show) return null
  return <div className={`plan-status ${days <= 0 ? 'plan-status--urgent' : 'plan-status--warning'}`}><Clock3 size={18}/><div><strong>{trial ? 'Período atual de teste' : 'Período atual do plano'} — {message}</strong><span>{trial ? 'Teste grátis de 3 dias' : 'Vencimento'}: {date}</span></div><Button size="sm" onClick={() => navigate('/meu-plano')}>Renovar plano</Button></div>
}
