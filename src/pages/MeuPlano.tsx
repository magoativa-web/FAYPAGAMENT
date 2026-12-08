import { useState, type ReactNode } from 'react'
import { Check, Copy, CreditCard, Headset, QrCode, ShieldCheck } from 'lucide-react'
import { Button, PageTitle } from '../components/ui'
import { Modal } from '../components/Modal'
import { brl } from '../lib/format'
import { PlanStatusBanner } from '../components/PlanStatusBanner'

const PLANS = [
  { id: 'mensal', name: 'Mensal', period: '1 mês', months: 1, price: 40, description: 'Acesso por 1 mês' },
  { id: 'trimestral', name: 'Trimestral', period: '3 meses', months: 3, price: 110, description: 'Acesso por 3 meses' },
  { id: 'semestral', name: 'Semestral', period: '6 meses', months: 6, price: 190, description: 'Acesso por 6 meses' },
  { id: 'anual', name: 'Anual', period: '1 ano', months: 12, price: 320, description: 'Acesso por 12 meses' },
] as const

export function MeuPlano(): ReactNode {
  const [selected, setSelected] = useState<(typeof PLANS)[number] | null>(null)
  const [copied, setCopied] = useState<'price' | 'details' | null>(null)

  const copyText = async (value: string, type: 'price' | 'details') => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(type)
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      setCopied(null)
    }
  }

  const details = selected
    ? `Plano FayPagament: ${selected.name}\nPeríodo contratado: ${selected.period}\nPeríodo acrescentado após confirmação do pagamento: ${selected.period}\nValor: ${brl(selected.price)}\nPagamento: Mercado Pago (integração em configuração).`
    : ''

  return (
    <>
      <PageTitle
        eyebrow="Assinatura"
        title="Meu plano"
        subtitle="Escolha o período de acesso ao FayPagament. A vigência será acrescentada após a confirmação do pagamento."
      />
      <PlanStatusBanner />

      <div className="plan-grid">
        {PLANS.map((plan) => (
          <article className={`plan-card ${plan.id === 'anual' ? 'plan-card--featured' : ''}`} key={plan.id}>
            {plan.id === 'anual' ? <span className="plan-card__tag">Melhor economia</span> : null}
            <div className="plan-card__icon"><CreditCard size={20} /></div>
            <h2>{plan.name}</h2>
            <p className="plan-card__period">{plan.description}</p>
            <div className="plan-card__price">{brl(plan.price)}</div>
            <p className="plan-card__term">por {plan.period}</p>
            <Button variant="primary" block onClick={() => setSelected(plan)}>Contratar plano</Button>
          </article>
        ))}
      </div>

      <div className="plan-security-note">
        <ShieldCheck size={18} />
        <span>A liberação ou renovação do plano deve ocorrer somente após a confirmação do pagamento.</span>
      </div>

      <section className="plan-support" aria-label="Suporte FayPagament">
        <div className="plan-support__icon"><Headset size={22} /></div>
        <div className="plan-support__content">
          <strong>Precisa de ajuda com seu plano?</strong>
          <p>Fale com nosso suporte pelo WhatsApp. Estamos aqui para ajudar você.</p>
        </div>
        <a
          className="plan-support__button"
          href="https://wa.me/5596981102382?text=Ol%C3%A1%21%20Preciso%20de%20suporte%20com%20meu%20plano%20no%20FayPagament."
          target="_blank"
          rel="noopener noreferrer"
        >
          Fale conosco
        </a>
      </section>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Contratar plano ${selected.name}` : 'Contratar plano'}
        description="Confira os dados do plano e as informações de pagamento."
        icon={<CreditCard size={18} />}
        size="md"
        footer={<Button variant="ghost" onClick={() => setSelected(null)}>Fechar</Button>}
      >
        {selected ? (
          <div className="plan-checkout">
            <div className="plan-checkout__summary">
              <div><span>Plano</span><strong>{selected.name}</strong></div>
              <div><span>Período contratado</span><strong>{selected.period}</strong></div>
              <div><span>Tempo acrescentado após confirmação</span><strong>{selected.period}</strong></div>
              <div className="plan-checkout__total"><span>Valor</span><strong>{brl(selected.price)}</strong></div>
            </div>

            <div className="plan-checkout__payment">
              <div className="plan-checkout__qr"><QrCode size={48} /><strong>QR Code Pix</strong><span>Será gerado pelo Mercado Pago</span></div>
              <p>A conexão com o Mercado Pago ainda precisa ser configurada para gerar um QR Code válido e um código Pix copia e cola. Nenhum pagamento será solicitado por este painel até essa integração estar ativa.</p>
            </div>

            <div className="plan-checkout__actions">
              <Button block variant="secondary" icon={copied === 'price' ? <Check size={16} /> : <Copy size={16} />} onClick={() => copyText(selected.price.toFixed(2).replace('.', ','), 'price')}>
                {copied === 'price' ? 'Valor copiado' : 'Copiar valor'}
              </Button>
              <Button block variant="secondary" icon={copied === 'details' ? <Check size={16} /> : <Copy size={16} />} onClick={() => copyText(details, 'details')}>
                {copied === 'details' ? 'Informações copiadas' : 'Copiar informações do plano'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  )
}
