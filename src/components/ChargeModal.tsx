import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, ExternalLink, MessageCircle, QrCode, Send, Smartphone } from 'lucide-react'
import type { Installment, MessageTemplates } from '../types'
import { Modal } from './Modal'
import { Badge, Button, Field, Select, Textarea } from './ui'
import { useData } from '../store/DataContext'
import { useWhatsAppGateway } from '../context/WhatsAppGatewayContext'
import { useToast } from './Toast'
import { fillTemplate, templateVariables } from '../lib/messages'
import { brl, whatsappLink } from '../lib/format'
import { dueDescription, formatDate, todayISO } from '../lib/dates'
import { installmentStatus, lateCharges } from '../lib/loan'

const TEMPLATE_OPTIONS: Array<{ value: keyof MessageTemplates; label: string }> = [
  { value: 'reminder', label: 'Lembrete de vencimento' },
  { value: 'dueToday', label: 'Aviso de vencimento hoje' },
  { value: 'overdue', label: 'Aviso de atraso' },
  { value: 'negotiation', label: 'Negociação' },
]

export function ChargeModal({
  installment,
  onClose,
}: {
  installment: Installment | null
  onClose: () => void
}): ReactNode {
  const { db } = useData()
  const { push } = useToast()
  const gateway = useWhatsAppGateway()
  const [sending, setSending] = useState(false)
  const contract = installment
    ? db.contracts.find((item) => item.id === installment.contractId)
    : undefined
  const client = contract ? db.clients.find((item) => item.id === contract.clientId) : undefined
  const status = installment ? installmentStatus(installment) : 'aberta'
  const defaultTemplate: keyof MessageTemplates =
    status === 'atrasada' ? 'overdue' : installment?.dueDate === todayISO() ? 'dueToday' : 'reminder'
  const [templateKey, setTemplateKey] = useState<keyof MessageTemplates>(defaultTemplate)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)

  const variables = useMemo(() => {
    if (!installment || !contract || !client) return {}
    return templateVariables(client.name, contract, installment, db.settings.companyName, todayISO(), db.settings.pixKey ?? '')
  }, [client, contract, db.settings.companyName, db.settings.pixKey, installment])

  useEffect(() => {
    setTemplateKey(defaultTemplate)
  }, [defaultTemplate, installment?.id])

  useEffect(() => {
    if (!installment || !contract || !client) return
    setMessage(fillTemplate(db.settings.templates[templateKey], variables))
  }, [client, contract, db.settings.templates, installment, templateKey, variables])

  if (!installment || !contract || !client) return null

  const charges = lateCharges(installment, contract)
  const link = whatsappLink(client.phone, message)
  const hasPhone = Boolean(client.phone.replace(/\D/g, ''))

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
      push('Mensagem copiada para a área de transferência.', 'success')
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      push('Não foi possível copiar automaticamente. Selecione o texto e copie.', 'danger')
    }
  }

  const openWhatsApp = () => {
    if (!hasPhone) {
      push('Cadastre um telefone para o cliente antes de enviar.', 'danger')
      return
    }
    window.open(link, '_blank', 'noopener,noreferrer')
    push('Conversa aberta no WhatsApp. Revise e envie a mensagem.', 'info')
  }

  const sendViaGateway = async () => {
    if (!hasPhone) {
      push('Cadastre um telefone para o cliente antes de enviar.', 'danger')
      return
    }
    setSending(true)
    const result = await gateway.sendMessage(client.phone, message)
    setSending(false)
    if (result.ok) {
      push('Mensagem enviada pelo WhatsApp conectado.', 'success')
    } else {
      push(result.error || 'Não foi possível enviar a mensagem.', 'danger')
    }
  }

  const autoSend = gateway.available && gateway.status.connected

  return (
    <Modal
      open
      onClose={onClose}
      title="Cobrar via WhatsApp"
      description={`${client.name} · parcela ${installment.number}/${contract.installmentsCount}`}
      icon={<MessageCircle size={18} />}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={copyMessage} icon={copied ? <Check size={15} /> : <Copy size={15} />}>
            {copied ? 'Copiado' : 'Copiar mensagem'}
          </Button>
          <Button
            onClick={autoSend ? sendViaGateway : openWhatsApp}
            icon={autoSend ? <Send size={15} /> : <ExternalLink size={15} />}
            disabled={sending}
          >
            {sending ? 'Enviando...' : autoSend ? 'Enviar pelo WhatsApp' : 'Abrir no WhatsApp'}
          </Button>
        </>
      }
    >
      <div className="charge-layout">
        <div className="charge-main">
          <div className="charge-summary">
            <div>
              <span className="muted-label">Valor atualizado</span>
              <strong>{brl(charges.total)}</strong>
              <small>
                Parcela de {brl(installment.amount)} · vence {formatDate(installment.dueDate, 'numeric')}
              </small>
            </div>
            <Badge tone={status === 'atrasada' ? 'red' : status === 'paga' ? 'emerald' : 'amber'} dot>
              {status === 'atrasada' ? dueDescription(installment.dueDate) : status === 'paga' ? 'Paga' : dueDescription(installment.dueDate)}
            </Badge>
          </div>

          <Field label="Modelo de mensagem" htmlFor="charge-template">
            <Select
              id="charge-template"
              value={templateKey}
              onChange={(event) => setTemplateKey(event.target.value as keyof MessageTemplates)}
            >
              {TEMPLATE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Mensagem"
            hint={`${message.length} caracteres · personalize antes de enviar`}
            htmlFor="charge-message"
          >
            <Textarea
              id="charge-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={7}
            />
          </Field>

          {!hasPhone ? (
            <p className="form-warning">Este cliente ainda não tem um telefone cadastrado.</p>
          ) : null}
        </div>

        <aside className="charge-qr-panel">
          <div className="charge-qr-panel__head">
            <span className="charge-qr-panel__icon"><QrCode size={16} /></span>
            <div>
              <strong>QR Code da cobrança</strong>
              <span>Escaneie para abrir a conversa</span>
              {autoSend ? (
                <Badge tone="emerald" className="gateway-badge" dot>Envio automático ativo</Badge>
              ) : null}
            </div>
          </div>
          <div className="qr-frame">
            <QRCodeSVG
              value={link || 'https://wa.me'}
              size={196}
              level="M"
              marginSize={2}
              bgColor="#ffffff"
              fgColor="#0a1f17"
            />
          </div>
          <div className="charge-qr-panel__info">
            <Smartphone size={15} />
            <p>
              O código abre o WhatsApp com a mensagem pronta para <strong>{client.phone || 'telefone não cadastrado'}</strong>.
            </p>
          </div>
          <div className="charge-qr-panel__meta">
            <span>Contrato</span>
            <strong>{contract.id.replace('ct-', 'CT-').toUpperCase()}</strong>
          </div>
          <div className="charge-qr-panel__meta">
            <span>Parcela</span>
            <strong>{installment.number} de {contract.installmentsCount}</strong>
          </div>
          <div className="charge-qr-panel__meta">
            <span>Vencimento</span>
            <strong>{formatDate(installment.dueDate, 'numeric')}</strong>
          </div>
        </aside>
      </div>
    </Modal>
  )
}
