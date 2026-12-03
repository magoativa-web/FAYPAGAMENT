import type { ReactNode } from 'react'
import { Printer, ReceiptText, ShieldCheck } from 'lucide-react'
import type { Payment } from '../types'
import { Modal } from './Modal'
import { Button } from './ui'
import { Logo } from './Logo'
import { useData } from '../store/DataContext'
import { brl } from '../lib/format'
import { formatDate } from '../lib/dates'

export function ReceiptModal({
  payment,
  onClose,
}: {
  payment: Payment | null
  onClose: () => void
}): ReactNode {
  const { db } = useData()
  if (!payment) return null
  const installment = db.installments.find((item) => item.id === payment.installmentId)
  const contract = db.contracts.find((item) => item.id === payment.contractId)
  const client = db.clients.find((item) => item.id === payment.clientId)
  if (!installment || !contract || !client) return null

  return (
    <Modal
      open
      onClose={onClose}
      title="Recibo de pagamento"
      description={`${client.name} · ${formatDate(payment.date, 'numeric')}`}
      icon={<ReceiptText size={18} />}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          <Button
            onClick={() => {
              document.body.dataset.print = 'receipt'
              window.print()
              const cleanup = () => {
                delete document.body.dataset.print
                window.removeEventListener('afterprint', cleanup)
              }
              window.addEventListener('afterprint', cleanup)
              window.setTimeout(cleanup, 1500)
            }}
            icon={<Printer size={16} />}
          >
            Imprimir / PDF
          </Button>
        </>
      }
    >
      <div className="receipt-print">
        <div className="receipt__header">
          <div className="receipt__brand">
            <Logo compact />
            <div>
              <strong>{db.settings.companyName}</strong>
              <span>{db.settings.document}</span>
            </div>
          </div>
          <div className="receipt__number">
            <span>Recibo</span>
            <strong>#{payment.id.replace('pg-', '').toUpperCase()}</strong>
          </div>
        </div>

        <div className="receipt__hero">
          <span>Valor recebido</span>
          <strong>{brl(payment.amount)}</strong>
          <small>Pagamento registrado com sucesso</small>
        </div>

        <div className="receipt__details">
          <div><span>Cliente</span><strong>{client.name}</strong></div>
          <div><span>Documento</span><strong>{client.document || 'Não informado'}</strong></div>
          <div><span>Contrato</span><strong>{contract.id.replace('ct-', 'CT-').toUpperCase()}</strong></div>
          <div><span>Parcela</span><strong>{installment.number} de {contract.installmentsCount}</strong></div>
          <div><span>Vencimento</span><strong>{formatDate(installment.dueDate, 'numeric')}</strong></div>
          <div><span>Data do pagamento</span><strong>{formatDate(payment.date, 'numeric')}</strong></div>
          <div><span>Forma de pagamento</span><strong>{payment.method}</strong></div>
          <div><span>Valor da parcela</span><strong>{brl(installment.amount)}</strong></div>
        </div>

        {payment.note ? <p className="receipt__note">Observação: {payment.note}</p> : null}

        <div className="receipt__footer">
          <span><ShieldCheck size={14} /> Documento gerado eletronicamente pelo FayPagament.</span>
          <span>Sem valor fiscal.</span>
        </div>
      </div>
    </Modal>
  )
}
