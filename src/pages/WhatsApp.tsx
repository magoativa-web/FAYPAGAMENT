import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  MessageCircle,
  Pencil,
  QrCode,
  ReceiptText,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react'
import type { MessageTemplates } from '../types'
import {
  Badge,
  Button,
  Card,
  CardHeading,
  Field,
  Input,
  PageTitle,
  Textarea,
  Toggle,
} from '../components/ui'
import { ConfirmDialog, Modal } from '../components/Modal'
import { useData } from '../store/DataContext'
import { useWhatsAppGateway } from '../context/WhatsAppGatewayContext'
import { useToast } from '../components/Toast'
import { classNames, firstName, whatsappLink } from '../lib/format'
import { formatDate, todayISO } from '../lib/dates'
import { installmentStatus, remainingAmount } from '../lib/loan'

const API_URL = import.meta.env.VITE_WHATSAPP_API_URL?.trim()

interface TemplateMeta {
  key: keyof MessageTemplates
  title: string
  description: string
  icon: typeof Clock
  tone: string
}

const TEMPLATE_META: TemplateMeta[] = [
  { key: 'reminder', title: 'Lembrete antecipado', description: '3 dias antes do vencimento', icon: Clock, tone: 'emerald' },
  { key: 'dueToday', title: 'Vencimento hoje', description: 'No dia do pagamento', icon: Send, tone: 'blue' },
  { key: 'overdue', title: 'Aviso de atraso', description: 'Primeiro dia em atraso', icon: AlertTriangle, tone: 'red' },
  { key: 'negotiation', title: 'Negociação', description: 'Retomada após 7 dias', icon: MessageCircle, tone: 'gold' },
  { key: 'welcome', title: 'Boas-vindas', description: 'Novo cliente cadastrado', icon: Gift, tone: 'violet' },
  { key: 'receipt', title: 'Confirmação de pagamento', description: 'Recibo enviado ao cliente', icon: ReceiptText, tone: 'emerald' },
]

export function WhatsAppPage(): ReactNode {
  const { db, connectWhatsApp, disconnectWhatsApp, updateSettings } = useData()
  const gateway = useWhatsAppGateway()
  const { push } = useToast()
  const navigate = useNavigate()
  const [qrSeed, setQrSeed] = useState(0)
  const [countdown, setCountdown] = useState(60)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [testOpen, setTestOpen] = useState(false)
  const [testPhone, setTestPhone] = useState('')
  const [testMessage, setTestMessage] = useState(
    'Olá! Este é um teste de envio do FayPagament. Se você recebeu esta mensagem, a integração está funcionando. 💚',
  )
  const [testError, setTestError] = useState('')
  const [templateKey, setTemplateKey] = useState<keyof MessageTemplates | null>(null)
  const [templateDraft, setTemplateDraft] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)

  const dbConnected = db.whatsapp.connected
  const realMode = gateway.checked && gateway.available
  const connected = realMode ? gateway.status.connected : dbConnected
  const displayPhone = realMode ? gateway.status.phone || db.whatsapp.number : db.whatsapp.number
  const displayDevice = realMode ? 'WhatsApp Web • FayPagament' : db.whatsapp.device
  const activeIds = new Set(db.contracts.filter((item) => item.status === 'ativo').map((item) => item.id))
  const openItems = db.installments.filter((item) => activeIds.has(item.contractId) && remainingAmount(item) > 0)
  const overdueItems = openItems.filter((item) => installmentStatus(item) === 'atrasada')
  const activeRules = db.settings.collectionRules.filter((rule) => rule.enabled).length
  const token = useMemo(
    () => `FAY-${(Date.now().toString(36) + qrSeed.toString(36)).slice(-6).toUpperCase()}`,
    [qrSeed],
  )
  const pairingMessage = `Olá! Quero conectar meu WhatsApp ao FayPagament. Código de conexão: ${token}`
  const pairingLink = whatsappLink(db.settings.phone, pairingMessage)

  useEffect(() => {
    if (dbConnected) return
    const timer = window.setInterval(() => {
      setCountdown((current) => (current > 1 ? current - 1 : 60))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [dbConnected, qrSeed])

  const refreshQr = () => {
    setQrSeed((seed) => seed + 1)
    setCountdown(60)
    push('Novo código de conexão gerado. Ele expira em 60 segundos.', 'info')
  }

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(token)
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 2000)
      push('Código copiado.', 'success')
    } catch {
      push('Não foi possível copiar o código.', 'danger')
    }
  }

  const connect = () => {
    connectWhatsApp(db.settings.phone)
    push('WhatsApp conectado em modo demonstração. Suas cobranças já podem ser preparadas.', 'success')
  }

  const openTemplate = (key: keyof MessageTemplates) => {
    setTemplateKey(key)
    setTemplateDraft(db.settings.templates[key])
  }

  const saveTemplate = () => {
    if (!templateKey) return
    if (!templateDraft.trim()) {
      push('A mensagem não pode ficar vazia.', 'danger')
      return
    }
    updateSettings({
      templates: { ...db.settings.templates, [templateKey]: templateDraft.trim() },
    })
    push('Modelo de mensagem atualizado.', 'success')
    setTemplateKey(null)
  }

  const openTest = () => {
    setTestPhone('')
    setTestError('')
    setTestOpen(true)
  }

  const sendTest = async () => {
    if (testPhone.replace(/\D/g, '').length < 10) {
      setTestError('Informe um número de WhatsApp válido com DDD.')
      return
    }
    setTestError('')
    if (realMode && connected) {
      const result = await gateway.sendMessage(testPhone, testMessage)
      if (result.ok) push('Mensagem de teste enviada pelo WhatsApp.', 'success')
      else push(result.error || 'Falha ao enviar o teste.', 'danger')
      return
    }
    window.open(whatsappLink(testPhone, testMessage), '_blank', 'noopener,noreferrer')
    push('Mensagem de teste aberta no WhatsApp.', 'info')
  }

  const handleDisconnect = async () => {
    if (realMode) {
      await gateway.logout()
      push('WhatsApp desconectado do servidor.', 'info')
    } else {
      disconnectWhatsApp()
      push('WhatsApp desconectado.', 'info')
    }
  }

  const templatePreview = (text: string) =>
    text
      .replace(/\{cliente\}/g, firstName(db.clients[0]?.name ?? 'Cliente'))
      .replace(/\{valor\}/g, 'R$ 1.075,00')
      .replace(/\{parcela\}/g, '3/12')
      .replace(/\{contrato\}/g, 'CT-2026')
      .replace(/\{vencimento\}/g, '15/12/2026')
      .replace(/\{empresa\}/g, db.settings.companyName)

  return (
    <>
      <PageTitle
        eyebrow="Canais"
        title="WhatsApp"
        subtitle="Conecte seu número, personalize mensagens e automatize a cobrança sem sair do sistema."
        actions={
          connected ? (
            <>
              <Button variant="secondary" icon={<Send size={15} />} onClick={openTest}>Testar envio</Button>
              <Button variant="ghost" icon={<WifiOff size={15} />} onClick={() => setConfirmDisconnect(true)}>Desconectar</Button>
            </>
          ) : realMode ? (
            <Button icon={<RefreshCw size={16} />} onClick={() => void gateway.start()}>Gerar novo código</Button>
          ) : (
            <Button icon={<QrCode size={16} />} onClick={connect}>Já escaneei o código</Button>
          )
        }
      />

      <div className="wa-top-grid">
        {!API_URL && (
          <Card className="wa-unavailable-card">
            <span className="wa-unavailable__icon">⚠️</span>
            <div>
              <strong>WhatsApp indisponível</strong>
              <p>O servidor de backend do WhatsApp não está configurado. Defina a variável <code>VITE_WHATSAPP_API_URL</code> para usar a conexão real.</p>
            </div>
          </Card>
        )}
        <Card className="wa-connect-page">
          <div className="wa-connect-page__head">
            <div>
              <span className="eyebrow"><MessageCircle size={13} /> {realMode ? 'Conexão real · Baileys' : 'Integração oficial'}</span>
              <h2>Conecte seu WhatsApp</h2>
              <p>Envie lembretes, cobranças e recibos direto para o celular do seu cliente.</p>
            </div>
            <Badge tone={connected ? 'emerald' : 'amber'} dot>{connected ? 'Conectado' : 'Aguardando conexão'}</Badge>
          </div>

          {connected ? (
            <div className="wa-connected-panel">
              <div className="wa-connected-panel__identity">
                <span className="wa-connected-panel__icon"><Wifi size={24} /></span>
                <div>
                  <span>Número conectado</span>
                  <strong>{displayPhone}</strong>
                  <small>{displayDevice} · desde {formatDate(db.whatsapp.connectedAt.slice(0, 10), 'long')}</small>
                </div>
                <span className="wa-connected-panel__live"><span className="pulse-dot pulse-dot--on" /> Online</span>
              </div>
              <div className="wa-connected-panel__stats">
                <div><span>Cobranças prontas</span><strong>{openItems.length}</strong></div>
                <div><span>Em atraso</span><strong>{overdueItems.length}</strong></div>
                <div><span>Automações ativas</span><strong>{activeRules}</strong></div>
                <div><span>Parcelas pagas no mês</span><strong>{db.payments.filter((item) => item.date.slice(0, 7) === todayISO().slice(0, 7)).length}</strong></div>
              </div>
              <div className="wa-connected-panel__actions">
                <Button icon={<Send size={15} />} onClick={openTest}>Enviar mensagem de teste</Button>
                <Button variant="secondary" icon={<ExternalLink size={15} />} onClick={() => navigate('/cobrancas')}>Abrir fila de cobrança</Button>
                <Button variant="ghost" icon={<WifiOff size={15} />} onClick={() => setConfirmDisconnect(true)}>Desconectar</Button>
              </div>
              <div className="wa-connected-note">
                <ShieldCheck size={15} />
                Conexão protegida. O FayPagament não armazena o conteúdo das suas conversas.
              </div>
            </div>
          ) : (
            <div className="wa-pair">
              <div className="wa-qr-box">
                <div className="wa-qr-box__label"><Smartphone size={14} /> QR Code de conexão</div>
                <div className="qr-frame qr-frame--lg">
                  {realMode ? (
                    gateway.status.qr ? (
                      <QRCodeSVG value={gateway.status.qr} size={226} level="M" marginSize={2} bgColor="#ffffff" fgColor="#0a1f17" />
                    ) : (
                      <div className="qr-loading"><RefreshCw size={22} /><span>Gerando QR...</span></div>
                    )
                  ) : (
                    <QRCodeSVG value={pairingLink} size={226} level="M" marginSize={2} bgColor="#ffffff" fgColor="#0a1f17" />
                  )}
                </div>
                <div className="wa-qr-box__expires">
                  <span className="pulse-dot pulse-dot--on" />
                  {realMode ? <>QR ativo · atualizado pelo servidor</> : <>Expira em <strong>00:{String(countdown).padStart(2, '0')}</strong></>}
                </div>
                {realMode ? (
                  <div className="wa-qr-box__code wa-qr-box__code--static">
                    <span>Aguardando leitura no celular</span>
                  </div>
                ) : (
                  <div className="wa-qr-box__code">
                    <span>{token}</span>
                    <button type="button" onClick={copyCode} aria-label="Copiar código de conexão">
                      {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="wa-qr-box__refresh"
                  onClick={realMode ? () => void gateway.start() : refreshQr}
                >
                  <RefreshCw size={13} /> {realMode ? 'Solicitar novo QR' : 'Gerar novo código'}
                </button>
                {realMode && gateway.status.lastError ? (
                  <p className="wa-error">{gateway.status.lastError}</p>
                ) : null}
              </div>

              <div className="wa-steps">
                <h3>Conecte em 3 passos</h3>
                <ol>
                  <li>
                    <span>1</span>
                    <div><strong>Abra o WhatsApp no celular</strong><p>Toque em Configurações ou nos três pontinhos.</p></div>
                  </li>
                  <li>
                    <span>2</span>
                    <div><strong>Dispositivos conectados</strong><p>Escolha “Conectar um dispositivo”.</p></div>
                  </li>
                  <li>
                    <span>3</span>
                    <div><strong>Aponte a câmera para o QR</strong><p>A conexão é feita em segundos, com segurança.</p></div>
                  </li>
                </ol>
                {realMode ? (
                  <Button block variant="secondary" onClick={() => void gateway.refresh()} icon={<RefreshCw size={16} />}>
                    Verificar status da conexão
                  </Button>
                ) : (
                  <Button block onClick={connect} icon={<CheckCircle2 size={16} />}>Já escaneei o código</Button>
                )}
                {realMode ? (
                  <p className="wa-demo-note">
                    <ShieldCheck size={13} />
                    Conexão multi-dispositivo real gerada pelo servidor Baileys. A leitura do QR é detectada
                    automaticamente nesta tela.
                  </p>
                ) : (
                  <p className="wa-demo-note">
                    <ShieldCheck size={13} />
                    Demonstração: a leitura do código abre o atendimento da Fay Pagamentos. A conexão do dispositivo é
                    simulada neste protótipo.
                  </p>
                )}
              </div>
            </div>
          )}
        </Card>

        <div className="wa-side-stack">
          <Card className="wa-benefits">
            <span className="wa-benefits__icon"><Sparkles size={20} /></span>
            <h2>O que você ganha com a integração</h2>
            <ul>
              <li><span><Check size={14} /></span><div><strong>Cobrança com contexto</strong><p>Cliente, parcela, vencimento e valor preenchidos automaticamente.</p></div></li>
              <li><span><Check size={14} /></span><div><strong>QR Code por parcela</strong><p>Cada cobrança tem um QR que abre a conversa certa.</p></div></li>
              <li><span><Check size={14} /></span><div><strong>Régua automática</strong><p>Lembretes antes, no dia e depois do vencimento.</p></div></li>
              <li><span><Check size={14} /></span><div><strong>Histórico centralizado</strong><p>Todas as mensagens e recebimentos na mesma operação.</p></div></li>
            </ul>
          </Card>

          <Card className="wa-metrics">
            <div>
              <span>Cobranças prontas</span>
              <strong>{openItems.length}</strong>
            </div>
            <div>
              <span>Em atraso</span>
              <strong>{overdueItems.length}</strong>
            </div>
            <div>
              <span>Etapas ativas</span>
              <strong>{activeRules}</strong>
            </div>
            <Button size="sm" variant="soft" onClick={() => navigate('/cobrancas')} iconRight={<ExternalLink size={13} />}>
              Ver fila de cobrança
            </Button>
          </Card>
        </div>
      </div>

      <div className="wa-bottom-grid">
        <Card className="wa-templates">
          <CardHeading
            title="Modelos de mensagem"
            subtitle="Personalize o tom da sua comunicação em cada etapa."
            action={<Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => navigate('/configuracoes')}>Editar</Button>}
          />
          <div className="wa-template-grid">
            {TEMPLATE_META.map((meta) => {
              const Icon = meta.icon
              return (
                <button key={meta.key} type="button" className="wa-template" onClick={() => openTemplate(meta.key)}>
                  <span className={classNames('wa-template__icon', `wa-template__icon--${meta.tone}`)}><Icon size={17} /></span>
                  <div className="wa-template__body">
                    <div className="wa-template__head">
                      <strong>{meta.title}</strong>
                      <span>{meta.description}</span>
                    </div>
                    <p>{templatePreview(db.settings.templates[meta.key]).slice(0, 150)}…</p>
                  </div>
                  <span className="wa-template__edit"><Pencil size={13} /></span>
                </button>
              )
            })}
          </div>
        </Card>

        <div className="wa-side-stack">
          <Card className="wa-automations">
            <CardHeading title="Automações" subtitle="A régua que trabalha por você" action={<Badge tone={db.settings.remindersEnabled ? 'emerald' : 'neutral'} dot>{db.settings.remindersEnabled ? 'Ativa' : 'Pausada'}</Badge>} />
            <div className="toggle-row">
              <div>
                <strong>Lembretes automáticos</strong>
                <span>Enviar mensagens na régua configurada.</span>
              </div>
              <Toggle
                checked={db.settings.remindersEnabled}
                onChange={(value) => {
                  updateSettings({ remindersEnabled: value })
                  push(value ? 'Lembretes automáticos ativados.' : 'Lembretes automáticos pausados.', 'info')
                }}
                label="Lembretes automáticos"
              />
            </div>
            <div className="wa-rule-list">
              {db.settings.collectionRules.map((rule) => (
                <div key={rule.id} className="wa-rule">
                  <span className={classNames('wa-rule__day', rule.enabled && 'wa-rule__day--on')}>
                    {rule.offsetDays < 0 ? `D${rule.offsetDays}` : rule.offsetDays === 0 ? 'D0' : `D+${rule.offsetDays}`}
                  </span>
                  <div>
                    <strong>{rule.label}</strong>
                    <span>{rule.description}</span>
                  </div>
                  <Toggle
                    checked={rule.enabled}
                    onChange={() => {
                      updateSettings({
                        collectionRules: db.settings.collectionRules.map((item) =>
                          item.id === rule.id ? { ...item, enabled: !item.enabled } : item,
                        ),
                      })
                    }}
                    label={`Ativar ${rule.label}`}
                  />
                </div>
              ))}
            </div>
            <Button variant="secondary" size="sm" icon={<Settings size={14} />} onClick={() => navigate('/configuracoes')} block>
              Configurar automações
            </Button>
          </Card>

          <div className="wa-tip">
            <Zap size={18} />
            <div>
              <strong>Dica rápida</strong>
              <p>
                Envie a cobrança com 3 dias de antecedência. Clientes respondem melhor e a inadimplência cai sem
                esforço extra.
              </p>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={testOpen}
        onClose={() => setTestOpen(false)}
        title="Testar envio no WhatsApp"
        description="Envie uma mensagem de teste para conferir a integração."
        icon={<Send size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTestOpen(false)}>Fechar</Button>
            <Button icon={realMode && connected ? <Send size={15} /> : <ExternalLink size={15} />} onClick={sendTest}>
              {realMode && connected ? 'Enviar pelo WhatsApp' : 'Abrir no WhatsApp'}
            </Button>
          </>
        }
      >
        <div className="test-send">
          <div className="form-grid">
            <Field label="Número de destino" htmlFor="test-phone" hint="Inclua o DDD. Ex.: (11) 99999-9999">
              <Input id="test-phone" value={testPhone} onChange={(event) => setTestPhone(event.target.value)} placeholder="(11) 99999-9999" />
            </Field>
            <Field label="Mensagem" htmlFor="test-message">
              <Textarea id="test-message" rows={4} value={testMessage} onChange={(event) => setTestMessage(event.target.value)} />
            </Field>
            {testError ? <p className="form-error">{testError}</p> : null}
          </div>
          {testPhone.replace(/\D/g, '').length >= 10 ? (
            <div className="test-send__qr">
              <QRCodeSVG value={whatsappLink(testPhone, testMessage)} size={124} level="M" marginSize={1} bgColor="#ffffff" fgColor="#0a1f17" />
              <span>Escaneie para abrir a conversa</span>
            </div>
          ) : (
            <div className="test-send__hint">
              <Smartphone size={18} />
              <span>O QR Code aparece aqui quando você informar um número válido.</span>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(templateKey)}
        onClose={() => setTemplateKey(null)}
        title={templateKey ? TEMPLATE_META.find((item) => item.key === templateKey)?.title ?? 'Modelo' : 'Modelo'}
        description="Use as variáveis para personalizar automaticamente cada mensagem."
        icon={<MessageCircle size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTemplateKey(null)}>Cancelar</Button>
            <Button onClick={saveTemplate} icon={<Check size={15} />}>Salvar modelo</Button>
          </>
        }
      >
        <div className="template-edit">
          <div className="template-vars">
            {['{cliente}', '{valor}', '{parcela}', '{contrato}', '{vencimento}', '{empresa}'].map((variable) => (
              <button key={variable} type="button" onClick={() => setTemplateDraft((draft) => `${draft} ${variable}`)}>
                {variable}
              </button>
            ))}
          </div>
          <Textarea rows={8} value={templateDraft} onChange={(event) => setTemplateDraft(event.target.value)} aria-label="Mensagem do modelo" />
          <span className="template-edit__count">{templateDraft.length} caracteres</span>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={() => void handleDisconnect()}
        title={connected ? 'Desconectar WhatsApp' : 'Trocar número conectado'}
        message="As automações serão pausadas até que um novo número seja conectado. Você poderá reconectar a qualquer momento."
        confirmLabel="Desconectar"
        icon={<WifiOff size={18} />}
      />
    </>
  )
}
