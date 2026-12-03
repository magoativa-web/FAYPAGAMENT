import { useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowRight,
  Check,
  Copy,
  Gift,
  MessageCircle,
  QrCode,
  Share2,
  Sparkles,
  Store,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react'
import { Badge, Button, Card, CardHeading, EmptyState, PageTitle, StatCard } from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { brl, classNames, whatsappLink } from '../lib/format'
import { formatDate } from '../lib/dates'

export function Revenda(): ReactNode {
  const { db } = useData()
  const { push } = useToast()
  const [copied, setCopied] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)

  const code = 'FAY-2026'
  const referralLink = `https://faypagament.com.br/convite/${code}`
  const active = db.referrals.filter((item) => item.status === 'ativa')
  const accumulated = db.referrals.reduce((total, item) => total + item.commission, 0)
  const monthly = active.reduce((total, item) => total + item.planValue * 0.3, 0)
  const pending = db.referrals.filter((item) => item.status === 'pendente').length
  const conversion = db.referrals.length ? Math.round((active.length / db.referrals.length) * 100) : 0
  const shareMessage = `Conheça o FayPagament, o sistema que organiza empréstimos, parcelas e cobranças pelo WhatsApp. Use meu código ${code}: ${referralLink}`

  const copy = async (value: string, type: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(value)
      if (type === 'link') {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      } else {
        setCopiedCode(true)
        window.setTimeout(() => setCopiedCode(false), 2000)
      }
      push(type === 'link' ? 'Link de indicação copiado.' : 'Código copiado.', 'success')
    } catch {
      push('Não foi possível copiar. Selecione manualmente.', 'danger')
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Programa de parceiros"
        title="Minha Revenda"
        subtitle="Indique o FayPagament e receba comissão recorrente por cada parceiro ativo."
      />

      <section className="revenda-hero">
        <div className="revenda-hero__glow" />
        <div className="revenda-hero__content">
          <span className="revenda-pill"><Gift size={14} /> 30% de comissão recorrente</span>
          <h2>Indique. Conecte. Lucre junto.</h2>
          <p>
            Compartilhe seu código com outros gestores. Quando eles assinarem, você recebe 30% do plano
            todos os meses — sem limite de indicações.
          </p>
          <div className="revenda-code">
            <span>Seu código de indicação</span>
            <div>
              <strong>{code}</strong>
              <button type="button" onClick={() => copy(code, 'code')} className={classNames('revenda-code__copy', copiedCode && 'is-copied')}>
                {copiedCode ? <Check size={15} /> : <Copy size={15} />}
                {copiedCode ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>
          <div className="revenda-hero__actions">
            <Button variant="gold" icon={<Copy size={15} />} onClick={() => copy(referralLink, 'link')}>
              {copied ? 'Link copiado!' : 'Copiar link de convite'}
            </Button>
            <a
              className="btn btn--ghost btn--md revenda-share"
              href={whatsappLink(db.settings.phone, shareMessage)}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={15} /> Compartilhar no WhatsApp
            </a>
          </div>
        </div>
        <div className="revenda-qr">
          <span className="revenda-qr__label"><QrCode size={14} /> QR de indicação</span>
          <div className="revenda-qr__frame">
            <QRCodeSVG value={referralLink} size={156} level="M" marginSize={2} bgColor="#ffffff" fgColor="#0a1f17" />
          </div>
          <span className="revenda-qr__hint">Aponte a câmera e compartilhe</span>
        </div>
      </section>

      <section className="stats-grid">
        <StatCard label="Comissão acumulada" value={brl(accumulated)} icon={<Wallet size={18} />} tone="gold" hint="Histórico do programa" />
        <StatCard label="Comissão mensal" value={brl(monthly)} icon={<TrendingUp size={18} />} tone="emerald" hint={`${active.length} parceiros ativos`} />
        <StatCard label="Indicações realizadas" value={String(db.referrals.length)} icon={<Share2 size={18} />} tone="blue" hint={`${pending} aguardando ativação`} />
        <StatCard label="Conversão" value={`${conversion}%`} icon={<Trophy size={18} />} tone="violet" hint="Indicações que viraram parceiros" />
      </section>

      <div className="revenda-grid">
        <Card className="table-card">
          <CardHeading title="Meus parceiros" subtitle="Acompanhe status e comissões das suas indicações" />
          {db.referrals.length === 0 ? (
            <EmptyState
              icon={<Gift size={22} />}
              title="Nenhuma indicação ainda"
              description="Compartilhe seu código de indicação e acompanhe aqui os parceiros que chegarem."
            />
          ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Parceiro</th>
                  <th>Entrada</th>
                  <th>Plano</th>
                  <th className="num">Comissão</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {db.referrals.map((referral) => (
                  <tr key={referral.id}>
                    <td>
                      <div className="client-cell">
                        <span className="table-avatar table-avatar--gold">{referral.name.slice(0, 1)}</span>
                        <div>
                          <strong>{referral.name}</strong>
                          <span>Parceiro FayPagament</span>
                        </div>
                      </div>
                    </td>
                    <td>{formatDate(referral.date, 'numeric')}</td>
                    <td><Badge tone="neutral">{brl(referral.planValue)}/mês</Badge></td>
                    <td className="num"><strong className="money money--gold">{brl(referral.commission)}</strong></td>
                    <td>
                      <Badge
                        tone={referral.status === 'ativa' ? 'emerald' : referral.status === 'paga' ? 'blue' : referral.status === 'pendente' ? 'amber' : 'neutral'}
                        dot
                      >
                        {referral.status === 'ativa' ? 'Ativo' : referral.status === 'paga' ? 'Pago' : referral.status === 'pendente' ? 'Pendente' : 'Cancelado'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
          <div className="table-footer">
            <span>{db.referrals.length} indicações no programa</span>
            <span className="table-footer__hint">Comissões são creditadas mensalmente.</span>
          </div>
        </Card>

        <div className="revenda-side">
          <Card className="tier-card">
            <div className="tier-card__head">
              <span className="tier-card__icon"><Trophy size={20} /></span>
              <div>
                <span>Nível do programa</span>
                <strong>Parceiro Ouro</strong>
              </div>
              <Badge tone="gold">Ouro</Badge>
            </div>
            <div className="tier-card__progress">
              <div><span>0 de 0 parceiros ativos</span><strong>0%</strong></div>
              <div className="tier-progress"><span style={{ width: '0%' }} /></div>
            </div>
            <p>Indique parceiros para desbloquear <strong>comissões recorrentes</strong> e o bônus trimestral.</p>
            <div className="tier-card__benefits">
              <span><Check size={13} /> Comissão recorrente</span>
              <span><Check size={13} /> Painel de parceiros</span>
              <span><Check size={13} /> Suporte prioritário</span>
            </div>
          </Card>

          <Card className="how-card">
            <CardHeading title="Como funciona" subtitle="Três passos para começar a ganhar" />
            <div className="how-steps">
              <div><span>1</span><div><strong>Compartilhe seu link</strong><p>Envie para gestores que precisam organizar empréstimos.</p></div></div>
              <div><span>2</span><div><strong>Seu parceiro assina</strong><p>Ele cria a conta usando seu código exclusivo.</p></div></div>
              <div><span>3</span><div><strong>Receba todo mês</strong><p>30% do valor do plano, enquanto a assinatura estiver ativa.</p></div></div>
            </div>
          </Card>

          <div className="revenda-tip">
            <Sparkles size={17} />
            <div>
              <strong>Bônus de indicação</strong>
              <p>Indique parceiros no mesmo mês e ganhe <strong>comissões extras</strong>.</p>
            </div>
            <ArrowRight size={16} />
          </div>
        </div>
      </div>

      <Card className="revenda-callout">
        <span className="revenda-callout__icon"><Store size={20} /></span>
        <div>
          <strong>Quer indicar uma equipe?</strong>
          <p>Parceiros com mais de 5 sub-clientes recebem condições especiais e gerente de contas dedicado.</p>
        </div>
        <a className="btn btn--secondary btn--sm" href={whatsappLink(db.settings.phone, 'Olá! Quero saber mais sobre o programa de revenda do FayPagament.')} target="_blank" rel="noreferrer">
          Falar com o time
        </a>
      </Card>
    </>
  )
}
