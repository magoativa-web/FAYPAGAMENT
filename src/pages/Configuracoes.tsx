import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Building2,
  Check,
  Database,
  Download,
  MessageCircle,
  Moon,
  Palette,
  Percent,
  QrCode,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react'
import type { Settings } from '../types'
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
import { ConfirmDialog } from '../components/Modal'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { classNames, formatPhone } from '../lib/format'
import { exportJson, slugDate } from '../lib/csv'
import { formatDate } from '../lib/dates'
import { Logo } from '../components/Logo'

type TabKey = 'empresa' | 'cobranca' | 'aparencia' | 'whatsapp' | 'dados'

const TABS: Array<{ key: TabKey; label: string; icon: typeof Building2 }> = [
  { key: 'empresa', label: 'Empresa', icon: Building2 },
  { key: 'cobranca', label: 'Cobrança e juros', icon: Wallet },
  { key: 'aparencia', label: 'Aparência', icon: Palette },
  { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { key: 'dados', label: 'Dados e backup', icon: Database },
]

export function Configuracoes(): ReactNode {
  const { db, updateSettings, importDb, resetDemo } = useData()
  const { push } = useToast()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<TabKey>('empresa')
  const [confirmReset, setConfirmReset] = useState(false)

  const [company, setCompany] = useState({
    companyName: db.settings.companyName,
    ownerName: db.settings.ownerName,
    document: db.settings.document,
    phone: db.settings.phone,
    email: db.settings.email,
    address: db.settings.address,
  })
  const [finance, setFinance] = useState({
    defaultRate: String(db.settings.defaultRate),
    defaultFine: String(db.settings.defaultFine),
    defaultDailyInterest: String(db.settings.defaultDailyInterest),
    reminderDaysBefore: String(db.settings.reminderDaysBefore),
    overdueEveryDays: String(db.settings.overdueEveryDays),
    remindersEnabled: db.settings.remindersEnabled,
    templates: db.settings.templates,
  })

  const saveCompany = (event: FormEvent) => {
    event.preventDefault()
    if (!company.companyName.trim() || !company.ownerName.trim()) {
      push('Informe o nome da empresa e do responsável.', 'danger')
      return
    }
    updateSettings(company)
    push('Dados da empresa atualizados.', 'success')
  }

  const saveFinance = (event: FormEvent) => {
    event.preventDefault()
    updateSettings({
      defaultRate: Number(finance.defaultRate) || 0,
      defaultFine: Number(finance.defaultFine) || 0,
      defaultDailyInterest: Number(finance.defaultDailyInterest) || 0,
      reminderDaysBefore: Number(finance.reminderDaysBefore) || 0,
      overdueEveryDays: Number(finance.overdueEveryDays) || 0,
      remindersEnabled: finance.remindersEnabled,
      templates: finance.templates,
    })
    push('Configurações de cobrança salvas.', 'success')
  }

  const toggleRule = (id: string) => {
    updateSettings({
      collectionRules: db.settings.collectionRules.map((rule) =>
        rule.id === id ? { ...rule, enabled: !rule.enabled } : rule,
      ),
    })
  }

  const setTheme = (theme: Settings['theme']) => {
    updateSettings({ theme })
    push(theme === 'dark' ? 'Tema escuro ativado.' : 'Tema claro ativado.', 'info')
  }

  const backup = () => {
    exportJson(`faypagament-backup-${slugDate()}.json`, db)
    push('Backup completo exportado.', 'success')
  }

  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as typeof db
      if (!parsed || parsed.version !== 2 || !Array.isArray(parsed.clients)) {
        throw new Error('formato inválido')
      }
      importDb(parsed)
      push('Backup importado com sucesso. Recarregando dados...', 'success')
      window.setTimeout(() => window.location.reload(), 900)
    } catch {
      push('Arquivo inválido. Selecione um backup exportado pelo FayPagament.', 'danger')
    } finally {
      event.target.value = ''
    }
  }

  const storageKb = Math.round(new Blob([JSON.stringify(db)]).size / 1024)

  return (
    <>
      <PageTitle
        eyebrow="Sistema"
        title="Configurações"
        subtitle="Personalize sua empresa, regras de cobrança, aparência e dados da operação."
      />

      <div className="settings-layout">
        <aside className="settings-nav">
          {TABS.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                type="button"
                className={classNames('settings-nav__item', tab === item.key && 'settings-nav__item--active')}
                onClick={() => setTab(item.key)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            )
          })}
          <div className="settings-nav__status">
            <ShieldCheck size={16} />
            <div>
              <strong>Plano Pro</strong>
              <span>Dados salvos localmente</span>
            </div>
          </div>
        </aside>

        <div className="settings-content">
          {tab === 'empresa' ? (
            <form onSubmit={saveCompany}>
              <Card>
                <CardHeading title="Dados da empresa" subtitle="Essas informações aparecem nos contratos e recibos." action={<Badge tone="emerald" dot>Ativo</Badge>} />
                <div className="company-profile">
                  <div className="company-profile__logo">
                    <Logo compact />
                    <div>
                      <strong>{db.settings.companyName}</strong>
                      <span>Logo e identidade visual</span>
                    </div>
                  </div>
                  <Button type="button" size="sm" variant="secondary" onClick={() => push('Upload de logo disponível na versão completa.', 'info')}>Alterar logo</Button>
                </div>
                <div className="form-grid form-grid--2">
                  <Field label="Nome da empresa" required htmlFor="settings-company">
                    <Input id="settings-company" value={company.companyName} onChange={(event) => setCompany({ ...company, companyName: event.target.value })} />
                  </Field>
                  <Field label="Responsável" required htmlFor="settings-owner">
                    <Input id="settings-owner" value={company.ownerName} onChange={(event) => setCompany({ ...company, ownerName: event.target.value })} />
                  </Field>
                  <Field label="CPF / CNPJ" htmlFor="settings-document">
                    <Input id="settings-document" value={company.document} onChange={(event) => setCompany({ ...company, document: event.target.value })} />
                  </Field>
                  <Field label="Telefone" htmlFor="settings-phone">
                    <Input id="settings-phone" value={company.phone} onChange={(event) => setCompany({ ...company, phone: event.target.value })} onBlur={(event) => setCompany({ ...company, phone: formatPhone(event.target.value) })} />
                  </Field>
                  <Field label="E-mail" htmlFor="settings-email">
                    <Input id="settings-email" type="email" value={company.email} onChange={(event) => setCompany({ ...company, email: event.target.value })} />
                  </Field>
                  <Field label="Endereço" htmlFor="settings-address">
                    <Input id="settings-address" value={company.address} onChange={(event) => setCompany({ ...company, address: event.target.value })} />
                  </Field>
                </div>
                <div className="form-actions">
                  <span>Esses dados são usados nas mensagens automáticas e recibos.</span>
                  <Button type="submit" icon={<Save size={15} />}>Salvar alterações</Button>
                </div>
              </Card>
            </form>
          ) : null}

          {tab === 'cobranca' ? (
            <form onSubmit={saveFinance}>
              <Card>
                <CardHeading title="Padrões de contrato" subtitle="Valores sugeridos ao criar novos contratos." action={<Percent size={18} />} />
                <div className="form-grid form-grid--3">
                  <Field label="Juros padrão ao mês" htmlFor="settings-rate">
                    <div className="input-suffix">
                      <Input id="settings-rate" type="number" min="0" step="0.01" value={finance.defaultRate} onChange={(event) => setFinance({ ...finance, defaultRate: event.target.value })} />
                      <span>%</span>
                    </div>
                  </Field>
                  <Field label="Multa por atraso" htmlFor="settings-fine">
                    <div className="input-suffix">
                      <Input id="settings-fine" type="number" min="0" step="0.01" value={finance.defaultFine} onChange={(event) => setFinance({ ...finance, defaultFine: event.target.value })} />
                      <span>%</span>
                    </div>
                  </Field>
                  <Field label="Juros de mora ao dia" htmlFor="settings-daily">
                    <div className="input-suffix">
                      <Input id="settings-daily" type="number" min="0" step="0.01" value={finance.defaultDailyInterest} onChange={(event) => setFinance({ ...finance, defaultDailyInterest: event.target.value })} />
                      <span>%</span>
                    </div>
                  </Field>
                </div>
              </Card>

              <Card className="settings-card-gap">
                <CardHeading title="Régua de cobrança" subtitle="Momentos em que sua operação pode disparar lembretes pelo WhatsApp." action={<Badge tone={db.settings.remindersEnabled ? 'emerald' : 'neutral'} dot>{db.settings.remindersEnabled ? 'Automática' : 'Pausada'}</Badge>} />
                <div className="rule-list">
                  {db.settings.collectionRules.map((rule) => (
                    <div key={rule.id} className="rule-row">
                      <span className={classNames('rule-row__day', rule.enabled && 'rule-row__day--on')}>
                        {rule.offsetDays < 0 ? `D${rule.offsetDays}` : rule.offsetDays === 0 ? 'D0' : `D+${rule.offsetDays}`}
                      </span>
                      <div>
                        <strong>{rule.label}</strong>
                        <span>{rule.description}</span>
                      </div>
                      <Toggle checked={rule.enabled} onChange={() => toggleRule(rule.id)} label={`Ativar ${rule.label}`} />
                    </div>
                  ))}
                </div>
                <div className="form-grid form-grid--2 settings-inline-grid">
                  <Field label="Avisar quantos dias antes" htmlFor="settings-before">
                    <div className="input-suffix">
                      <Input id="settings-before" type="number" min="0" max="30" value={finance.reminderDaysBefore} onChange={(event) => setFinance({ ...finance, reminderDaysBefore: event.target.value })} />
                      <span>dias</span>
                    </div>
                  </Field>
                  <Field label="Repetir aviso de atraso a cada" htmlFor="settings-repeat">
                    <div className="input-suffix">
                      <Input id="settings-repeat" type="number" min="0" max="30" value={finance.overdueEveryDays} onChange={(event) => setFinance({ ...finance, overdueEveryDays: event.target.value })} />
                      <span>dias</span>
                    </div>
                  </Field>
                </div>
                <div className="toggle-row">
                  <div>
                    <strong>Enviar lembretes automaticamente</strong>
                    <span>Usa os modelos de mensagem do WhatsApp ao gerar a fila de cobrança.</span>
                  </div>
                  <Toggle checked={finance.remindersEnabled} onChange={(value) => setFinance({ ...finance, remindersEnabled: value })} label="Ativar lembretes automáticos" />
                </div>
              </Card>

              <Card className="settings-card-gap">
                <CardHeading title="Modelos de mensagem" subtitle="Use variáveis como {cliente}, {valor}, {vencimento} e {empresa}." />
                <div className="form-grid">
                  <Field label="Lembrete antes do vencimento" htmlFor="template-reminder">
                    <Textarea id="template-reminder" rows={3} value={finance.templates.reminder} onChange={(event) => setFinance({ ...finance, templates: { ...finance.templates, reminder: event.target.value } })} />
                  </Field>
                  <Field label="Aviso de atraso" htmlFor="template-overdue">
                    <Textarea id="template-overdue" rows={3} value={finance.templates.overdue} onChange={(event) => setFinance({ ...finance, templates: { ...finance.templates, overdue: event.target.value } })} />
                  </Field>
                </div>
                <div className="form-actions">
                  <span>Os modelos também podem ser personalizados na tela de WhatsApp.</span>
                  <Button type="submit" icon={<Save size={15} />}>Salvar cobrança</Button>
                </div>
              </Card>
            </form>
          ) : null}

          {tab === 'aparencia' ? (
            <Card>
              <CardHeading title="Aparência do sistema" subtitle="Escolha como o FayPagament aparece para você." />
              <div className="theme-options">
                <button type="button" className={classNames('theme-option', db.settings.theme === 'dark' && 'theme-option--active')} onClick={() => setTheme('dark')}>
                  <div className="theme-preview theme-preview--dark">
                    <span className="theme-preview__side" />
                    <span className="theme-preview__bar" />
                    <span className="theme-preview__card" />
                    <span className="theme-preview__card theme-preview__card--2" />
                  </div>
                  <div>
                    <strong><Moon size={15} /> Tema escuro</strong>
                    <span>Ideal para uso noturno e ambientes com pouca luz.</span>
                  </div>
                  {db.settings.theme === 'dark' ? <span className="theme-option__check"><Check size={14} /></span> : null}
                </button>
                <button type="button" className={classNames('theme-option', db.settings.theme === 'light' && 'theme-option--active')} onClick={() => setTheme('light')}>
                  <div className="theme-preview theme-preview--light">
                    <span className="theme-preview__side" />
                    <span className="theme-preview__bar" />
                    <span className="theme-preview__card" />
                    <span className="theme-preview__card theme-preview__card--2" />
                  </div>
                  <div>
                    <strong><Sun size={15} /> Tema claro</strong>
                    <span>Visual leve e discreto para o dia a dia.</span>
                  </div>
                  {db.settings.theme === 'light' ? <span className="theme-option__check"><Check size={14} /></span> : null}
                </button>
              </div>
              <div className="settings-note">
                <ShieldCheck size={16} />
                A preferência de tema é salva automaticamente neste dispositivo.
              </div>
            </Card>
          ) : null}

          {tab === 'whatsapp' ? (
            <>
              <Card>
                <CardHeading title="Integração WhatsApp" subtitle="Conexão por QR Code e automações de cobrança." action={<Badge tone={db.whatsapp.connected ? 'emerald' : 'amber'} dot>{db.whatsapp.connected ? 'Conectado' : 'Desconectado'}</Badge>} />
                <div className={classNames('settings-wa', db.whatsapp.connected && 'settings-wa--connected')}>
                  <span className="settings-wa__icon">{db.whatsapp.connected ? <MessageCircle size={22} /> : <QrCode size={22} />}</span>
                  <div>
                    <strong>{db.whatsapp.connected ? db.whatsapp.number : 'Nenhum número conectado'}</strong>
                    <span>
                      {db.whatsapp.connected
                        ? `${db.whatsapp.device} · desde ${formatDate(db.whatsapp.connectedAt.slice(0, 10), 'long')}`
                        : 'Leia o QR Code com seu celular para começar a enviar cobranças.'}
                    </span>
                  </div>
                  <Button variant={db.whatsapp.connected ? 'secondary' : 'primary'} onClick={() => navigate('/whatsapp')}>
                    {db.whatsapp.connected ? 'Gerenciar conexão' : 'Conectar WhatsApp'}
                  </Button>
                </div>
                <div className="toggle-row">
                  <div>
                    <strong>Lembretes automáticos</strong>
                    <span>Dispara mensagens na régua de cobrança configurada.</span>
                  </div>
                  <Toggle checked={db.settings.remindersEnabled} onChange={(value) => updateSettings({ remindersEnabled: value })} label="Lembretes automáticos" />
                </div>
              </Card>

              <Card className="settings-card-gap">
                <CardHeading title="Automações ativas" subtitle="Etapas da régua que estão prontas para uso." />
                <div className="automation-chips">
                  {db.settings.collectionRules.map((rule) => (
                    <div key={rule.id} className={classNames('automation-chip', rule.enabled && 'automation-chip--on')}>
                      <span>{rule.enabled ? <Check size={14} /> : null}</span>
                      <div><strong>{rule.label}</strong><small>{rule.description}</small></div>
                    </div>
                  ))}
                </div>
                <div className="form-actions form-actions--end">
                  <Button variant="secondary" onClick={() => setTab('cobranca')}>Editar régua</Button>
                </div>
              </Card>
            </>
          ) : null}

          {tab === 'dados' ? (
            <>
              <Card>
                <CardHeading title="Backup e restauração" subtitle="Seus dados ficam salvos neste navegador. Exporte para não perder nada." action={<Database size={18} />} />
                <div className="data-actions">
                  <div className="data-action">
                    <span className="data-action__icon"><Download size={19} /></span>
                    <div>
                      <strong>Exportar backup completo</strong>
                      <span>Baixe clientes, contratos, pagamentos, despesas e configurações em JSON.</span>
                    </div>
                    <Button size="sm" variant="secondary" onClick={backup}>Exportar</Button>
                  </div>
                  <div className="data-action">
                    <span className="data-action__icon"><Upload size={19} /></span>
                    <div>
                      <strong>Importar backup</strong>
                      <span>Substitua os dados atuais por um arquivo exportado do FayPagament.</span>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>Selecionar arquivo</Button>
                    <input ref={fileRef} type="file" accept="application/json" hidden onChange={onImport} />
                  </div>
                </div>
                <div className="storage-meter">
                  <div>
                    <span>Armazenamento local</span>
                    <strong>{storageKb} KB usados</strong>
                  </div>
                  <div className="storage-meter__track"><span style={{ width: `${Math.min(100, (storageKb / 5120) * 100)}%` }} /></div>
                  <small>Limite recomendado de 5 MB no navegador.</small>
                </div>
              </Card>

              <Card className="danger-zone">
                <CardHeading title="Zona de risco" subtitle="Ações irreversíveis sobre os dados da operação." action={<AlertTriangle size={18} />} />
                <div className="danger-row">
                  <div>
                    <strong>Restaurar dados de demonstração</strong>
                    <span>Apaga todas as alterações e recria a carteira de exemplo. Use com cuidado.</span>
                  </div>
                  <Button variant="danger" icon={<Trash2 size={15} />} onClick={() => setConfirmReset(true)}>Restaurar demo</Button>
                </div>
              </Card>

              <p className="settings-version">FayPagament 1.0 · Demonstração · Dados fictícios para avaliação do sistema.</p>
            </>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemo()
          push('Dados de demonstração restaurados.', 'success')
          window.setTimeout(() => window.location.reload(), 600)
        }}
        title="Restaurar demonstração"
        message="Todos os clientes, contratos e pagamentos atuais serão substituídos pelos dados de demonstração. Esta ação não pode ser desfeita."
        confirmLabel="Restaurar dados"
        icon={<Trash2 size={18} />}
      />
    </>
  )
}
