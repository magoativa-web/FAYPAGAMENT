import { useEffect, useMemo, useState, type ReactNode } from 'react'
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
  QrCode,
  ReceiptText,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageTitle,
  Textarea,
} from '../components/ui'
import { ConfirmDialog, Modal } from '../components/Modal'
import { useData } from '../store/DataContext'
import { useWhatsAppGateway } from '../context/WhatsAppGatewayContext'
import { useToast } from '../components/Toast'
import { whatsappLink } from '../lib/format'
import { formatDate, todayISO } from '../lib/dates'
import { installmentStatus, remainingAmount } from '../lib/loan'

const API_URL = import.meta.env.VITE_WHATSAPP_API_URL?.trim()

export function WhatsAppPage(): ReactNode {
  const { db, connectWhatsApp, disconnectWhatsApp, updateSettings } = useData()
  const gateway = useWhatsAppGateway()
  const { push } = useToast()
  const [qrSeed, setQrSeed] = useState(0)
  const [countdown, setCountdown] = useState(60)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [testOpen, setTestOpen] = useState(false)
  const [testPhone, setTestPhone] = useState('')
  const [testMessage, setTestMessage] = useState(
    'Olá! Este é um teste de envio do FayPagament. Se você recebeu esta mensagem, a integração está funcionando. 💚',
  )
  const [testError, setTestError] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)

  const dbConnected = db.whatsapp.connected
  const realMode = gateway.checked && gateway.available
  const connected = realMode ? gateway.status.connected : dbConnected
  const displayPhone = realMode
    ? db.whatsapp.number || db.settings.phone || 'Número conectado'
    : db.whatsapp.number || 'Número não informado'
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
                  <small>
                    {displayDevice}
                    {db.whatsapp.connectedAt
                      ? ` · desde ${formatDate(db.whatsapp.connectedAt.slice(0, 10), 'long')}`
                      : ''}
                  </small>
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
          </Card>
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
