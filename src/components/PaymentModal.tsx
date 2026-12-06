import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AlertCircle, Ban, CircleDollarSign, ReceiptText, Wallet } from 'lucide-react'
import type { Installment, PaymentMethod } from '../types'
import { Modal } from './Modal'
import { Badge, Button, Field, Input, Select } from './ui'
import { useData } from '../store/DataContext'
import { useToast } from './Toast'
import { brl } from '../lib/format'
import { dueDescription, formatDate, todayISO } from '../lib/dates'
import { installmentStatus, lateCharges, PAYMENT_METHODS, remainingAmount } from '../lib/loan'

export function PaymentModal({
  installment,
  onClose,
}: {
  installment: Installment | null
  onClose: () => void
}): ReactNode {
  const { db, payInstallment } = useData()
  const { push } = useToast()
  const contract = installment
    ? db.contracts.find((item) => item.id === installment.contractId)
    : undefined
  const client = contract ? db.clients.find((item) => item.id === contract.clientId) : undefined
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [method, setMethod] = useState<PaymentMethod>('PIX')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const charges = useMemo(() => {
    if (!installment || !contract) return { fine: 0, interest: 0, total: 0 }
    return lateCharges(installment, contract)
  }, [contract, installment])

  const remaining = installment ? remainingAmount(installment) : 0
  const eligibleInstallments = installment
    ? db.installments.filter((item) =>
        item.contractId === installment.contractId &&
        item.paidAmount + 0.009 < item.amount &&
        (item.dueDate <= todayISO() || item.id === installment.id),
      )
    : []
  const maxTotal = eligibleInstallments.reduce((sum, item) => sum + remainingAmount(item), 0)


  useEffect(() => {
    if (!installment) return
    setAmount(maxTotal.toFixed(2))
    setDate(todayISO())
    setMethod('PIX')
    setNote('')
    setError('')
  }, [maxTotal, installment?.id])

  if (!installment || !contract || !client) return null

  const status = installmentStatus(installment)

  const submit = () => {
    const parsed = Number(amount.replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Informe um valor recebido maior que zero.')
      return
    }
    if (parsed > maxTotal + 0.01) {
      setError(`O valor máximo disponível nas parcelas vencidas deste contrato é ${brl(maxTotal)}.`)
      return
    }
    payInstallment({
      installmentId: installment.id,
      amount: Math.round(parsed * 100) / 100,
      date,
      method,
      note,
    })
    push(`Recebimento de ${brl(parsed)} registrado. O valor foi distribuído das parcelas mais antigas para as mais recentes.`, 'success')
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Registrar recebimento"
      description={`${client.name} · parcela ${installment.number}/${contract.installmentsCount}`}
      icon={<CircleDollarSign size={18} />}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit} icon={<ReceiptText size={16} />}>
            Confirmar recebimento
          </Button>
        </>
      }
    >
      <div className="payment-summary">
        <div className="payment-summary__head">
          <div>
            <span className="muted-label">Valor da parcela</span>
            <strong>{brl(installment.amount)}</strong>
            <small>
              Vencimento em {formatDate(installment.dueDate, 'numeric')} · {dueDescription(installment.dueDate)}
            </small>
          </div>
          <Badge tone={status === 'atrasada' ? 'red' : status === 'aberta' ? 'amber' : 'emerald'} dot>
            {status === 'atrasada' ? 'Em atraso' : status === 'aberta' ? 'Em aberto' : 'Paga'}
          </Badge>
        </div>

        <div className="payment-summary__grid">
          <div>
            <span>Já pago</span>
            <strong>{brl(installment.paidAmount)}</strong>
          </div>
          <div>
            <span>Saldo desta parcela</span>
            <strong>{brl(remaining)}</strong>
          </div>
          <div>
            <span>Multa + juros</span>
            <strong>{brl(charges.fine + charges.interest)}</strong>
          </div>
          <div className="payment-summary__accent">
            <span>Total das parcelas vencidas</span>
            <strong>{brl(maxTotal)}</strong>
          </div>
        </div>

        {status === 'atrasada' ? (
          <div className="payment-charges">
            <Wallet size={15} />
            <span>
              Multa de {contract.finePercent}% ({brl(charges.fine)}) + juros de {contract.dailyInterest}% ao dia ({brl(charges.interest)}).
            </span>
          </div>
        ) : null}
      </div>

      <div className="form-grid form-grid--2">
        <Field label="Valor recebido" htmlFor="payment-amount" required hint={`Pode quitar até ${eligibleInstallments.length} parcela(s) vencida(s) deste contrato. O sistema distribui o valor começando pelas mais antigas.`}>
          <div className="input-prefix">
            <span>R$</span>
            <Input
              id="payment-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              autoFocus
            />
          </div>
        </Field>
        <Field label="Data do recebimento" htmlFor="payment-date" required>
          <Input
            id="payment-date"
            type="date"
            value={date}
            max={todayISO()}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field label="Forma de pagamento" htmlFor="payment-method" required>
          <Select
            id="payment-method"
            value={method}
            onChange={(event) => setMethod(event.target.value as PaymentMethod)}
          >
            {PAYMENT_METHODS.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </Select>
        </Field>
        <Field label="Observação" htmlFor="payment-note" hint="Opcional">
          <Input
            id="payment-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ex.: pagamento parcial combinado"
          />
        </Field>
      </div>

      {status === 'atrasada' ? (
        <div className="quick-values">
          <span>Aplicar:</span>
          <button type="button" onClick={() => setAmount(remaining.toFixed(2))}>
            Somente principal
          </button>
          <button type="button" onClick={() => setAmount(charges.total.toFixed(2))}>
            Valor com encargos
          </button>
        </div>
      ) : null}

      {error ? (
        <p className="form-error"><AlertCircle size={15} /> {error}</p>
      ) : (
        <p className="form-note">
          <Ban size={14} /> O recebimento será distribuído automaticamente entre as parcelas vencidas mais antigas. Parcelas futuras não serão baixadas antes do vencimento.
        </p>
      )}
    </Modal>
  )
}
