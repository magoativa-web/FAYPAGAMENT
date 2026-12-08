import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, Clock3, Copy, Gift, Link2, Share2, Users, UserCheck, Sparkles } from 'lucide-react'
import { Badge, Button, Card, CardHeading, EmptyState, PageTitle } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { formatDateTime } from '../lib/dates'

interface ReferralPerson {
  id: string
  name: string
  created_at: string
  status: 'active' | 'trial' | 'inactive'
  rewarded: boolean
}
interface ReferralDashboard {
  referral_code: string | null
  invited_count: number
  active_count: number
  months_earned: number
  referrals: ReferralPerson[]
}

export function IndiqueEGanhe(): ReactNode {
  const { userId, referralCode } = useAuth()
  const { push } = useToast()
  const [dashboard, setDashboard] = useState<ReferralDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [copied, setCopied] = useState(false)

  const referralUrl = useMemo(() => {
    const code = dashboard?.referral_code || referralCode
    return code ? `${window.location.origin}/cadastro?ref=${encodeURIComponent(code)}` : ''
  }, [dashboard?.referral_code, referralCode])

  const loadDashboard = useCallback(async () => {
    if (!supabase || !userId) {
      setLoading(false)
      setLoadError(true)
      return
    }
    setLoading(true)
    const { data, error } = await supabase.rpc('get_referral_dashboard')
    if (error) {
      setLoadError(true)
      setDashboard(null)
    } else {
      setLoadError(false)
      setDashboard(data as unknown as ReferralDashboard)
    }
    setLoading(false)
  }, [userId])

  useEffect(() => { void loadDashboard() }, [loadDashboard])

  const copyLink = async () => {
    if (!referralUrl) return
    try {
      await navigator.clipboard.writeText(referralUrl)
      setCopied(true)
      push('Link de indicação copiado!', 'success')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      push('Não foi possível copiar o link neste dispositivo.', 'danger')
    }
  }

  const shareLink = async () => {
    if (!referralUrl) return
    const message = `Conheça o FayPagament! Faça seu cadastro pelo meu link: ${referralUrl}`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Indique e ganhe - FayPagament', text: message, url: referralUrl })
      } catch (error) {
        if (error instanceof Error && error.name !== 'AbortError') push('Não foi possível compartilhar o link.', 'danger')
      }
      return
    }
    await copyLink()
  }

  const referrals = dashboard?.referrals ?? []

  return (
    <>
      <PageTitle
        eyebrow="Programa de indicação"
        title="Indique e ganhe"
        subtitle="Convide amigos para conhecer o FayPagament e ganhe um mês grátis por cada primeira assinatura paga."
        actions={<Badge tone="gold"><Gift size={13} /> 1 mês grátis por indicação</Badge>}
      />

      <section className="referral-hero">
        <div className="referral-hero__icon"><Gift size={27} /></div>
        <div className="referral-hero__copy">
          <strong>Compartilhe. Seu amigo assina. Você ganha!</strong>
          <p>Quando alguém se cadastrar pelo seu link e fizer a primeira assinatura com pagamento confirmado, você recebe automaticamente mais 1 mês de FayPagament. Não há limite de indicações válidas.</p>
        </div>
      </section>

      <div className="referral-stats">
        <div className="referral-stat">
          <span className="referral-stat__label"><Users size={16} /> Pessoas indicadas</span>
          <strong>{loading ? '—' : dashboard?.invited_count ?? 0}</strong>
        </div>
        <div className="referral-stat">
          <span className="referral-stat__label"><UserCheck size={16} /> Assinantes ativos</span>
          <strong>{loading ? '—' : dashboard?.active_count ?? 0}</strong>
        </div>
        <div className="referral-stat">
          <span className="referral-stat__label"><Gift size={16} /> Meses grátis recebidos</span>
          <strong>{loading ? '—' : dashboard?.months_earned ?? 0}</strong>
        </div>
      </div>

      <Card className="referral-link-card">
        <div className="referral-link-card__heading"><Link2 size={17} /> Seu link exclusivo de indicação</div>
        <div className="referral-link-card__row">
          <input aria-label="Seu link de indicação" readOnly value={referralUrl || (loading ? 'Carregando seu link...' : 'Link indisponível')} />
          <Button variant="gold" icon={copied ? <Check size={15} /> : <Copy size={15} />} disabled={!referralUrl} onClick={() => void copyLink()}>
            {copied ? 'Copiado' : 'Copiar link'}
          </Button>
        </div>
        <div className="referral-link-card__actions">
          <Button variant="secondary" size="sm" icon={<Share2 size={15} />} disabled={!referralUrl} onClick={() => void shareLink()}>Compartilhar indicação</Button>
        </div>
        <p className="referral-link-card__hint">Envie esse link para seus amigos. O cadastro feito por ele ficará vinculado à sua conta.</p>
      </Card>

      <Card className="table-card">
        <CardHeading title="Pessoas indicadas" subtitle="Acompanhe os cadastros feitos pelo seu link e as assinaturas confirmadas." />
        {loading ? (
          <div className="referral-empty"><Clock3 size={22} /><strong>Carregando indicações...</strong></div>
        ) : loadError ? (
          <div className="referral-empty"><Clock3 size={22} /><strong>Não foi possível carregar suas indicações</strong><p>Verifique sua conexão e tente novamente.</p><Button variant="secondary" size="sm" onClick={() => void loadDashboard()}>Tentar novamente</Button></div>
        ) : referrals.length === 0 ? (
          <EmptyState icon={<Gift size={23} />} title="Sua primeira indicação começa aqui" description="Compartilhe seu link exclusivo. Quando um amigo se cadastrar, ele aparecerá nesta lista." />
        ) : (
          <div className="referral-table">
            {referrals.map((person) => {
              const statusLabel = person.status === 'active' ? 'Assinante ativo' : person.status === 'trial' ? 'Em período de teste' : 'Aguardando assinatura'
              const tone = person.status === 'active' ? 'active' : person.status === 'trial' ? 'trial' : 'inactive'
              return (
                <div className="referral-row" key={person.id}>
                  <div className="referral-row__name">
                    <strong>{person.name}</strong>
                    <small>Cadastro: {formatDateTime(person.created_at)}</small>
                  </div>
                  <span className={`referral-status referral-status--${tone}`}>{statusLabel}</span>
                  <div className="referral-row__reward">
                    {person.rewarded ? <span className="referral-reward-state"><Sparkles size={12} /> 1 mês concedido</span> : <span className="muted">{person.status === 'active' ? 'Pagamento sem recompensa registrada' : 'Recompensa após a primeira assinatura paga'}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </>
  )
}
