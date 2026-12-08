import { useState, type ReactNode } from 'react'
import { Clock3, Pencil, Plus, Save, Trash2, Workflow, X } from 'lucide-react'
import { Badge, Button, Card, CardHeading, Field, Input, PageTitle, Select, Toggle } from '../components/ui'
import { ConfirmDialog } from '../components/Modal'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import type { CollectionAutomation } from '../types'
import { addDays, formatDate, todayISO } from '../lib/dates'


function nextCycleDate(startDate: string, days: number, includeSaturday: boolean, includeSunday: boolean): string {
  let cursor = startDate
  let counted = 0
  while (counted < days) {
    cursor = addDays(cursor, 1)
    const weekday = new Date(`${cursor}T12:00:00`).getDay()
    if (weekday === 6 && !includeSaturday) continue
    if (weekday === 0 && !includeSunday) continue
    counted += 1
  }
  return cursor
}

const blank: CollectionAutomation = { id: '', name: '', enabled: false, paymentFrequency: 'all', intervalDays: 30, includeSaturday: false, includeSunday: false, trigger: 'before', daysOffset: 1, time: '09:00', messageId: '' }

export function AutomacoesPage(): ReactNode {
  const { db, saveSettings } = useData()
  const { push } = useToast()
  const rules = db.settings.automations ?? []
  const messages = db.settings.customMessages ?? []
  const [draft, setDraft] = useState<CollectionAutomation>(blank)
  const [editing, setEditing] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyRuleId, setBusyRuleId] = useState<string | null>(null)
  const save = async () => {
    if (saving) return
    if (!draft.name.trim() || !draft.messageId) { push('Informe o nome e escolha uma mensagem.', 'danger'); return }
    setSaving(true)
    try {
      const next = draft.id ? rules.map((rule) => rule.id === draft.id ? draft : rule) : [...rules, { ...draft, id: crypto.randomUUID() }]
      await saveSettings({ automations: next })
      setEditing(false); setDraft(blank); push('Automação salva nas configurações.', 'success')
    } catch {
      push('Não foi possível salvar a automação. Verifique a conexão e tente novamente.', 'danger')
    } finally { setSaving(false) }
  }
  const openNew = () => { setDraft({ ...blank, messageId: messages[0]?.id ?? '' }); setEditing(true) }
  const close = () => { setEditing(false); setDraft(blank) }
  const edit = (rule: CollectionAutomation) => { setDraft({ ...rule, paymentFrequency: rule.paymentFrequency ?? 'all', includeSaturday: rule.includeSaturday ?? false, includeSunday: rule.includeSunday ?? false }); setEditing(true) }
  const toggle = async (id: string) => {
    if (busyRuleId) return
    const target = rules.find((rule) => rule.id === id)
    if (!target) return
    setBusyRuleId(id)
    try {
      await saveSettings({ automations: rules.map((rule) => rule.id === id ? { ...rule, enabled: !rule.enabled } : rule) })
      push(!target.enabled ? 'Automação ativada.' : 'Automação desativada.', 'success')
    } catch {
      push('Não foi possível alterar a automação. Tente novamente.', 'danger')
    } finally { setBusyRuleId(null) }
  }
  const remove = async () => {
    if (!deleteTarget || saving) return
    setSaving(true)
    try {
      await saveSettings({ automations: rules.filter((rule) => rule.id !== deleteTarget) })
      setDeleteTarget(null); push('Automação excluída.', 'info')
    } catch {
      push('Não foi possível excluir a automação. Tente novamente.', 'danger')
    } finally { setSaving(false) }
  }
  const previewDate = draft.intervalDays === 20 ? nextCycleDate(todayISO(), 20, Boolean(draft.includeSaturday), Boolean(draft.includeSunday)) : ''
  const frequencyLabel = (rule: CollectionAutomation) => ({ diaria: 'Diária', semanal: 'Semanal', quinzenal: 'Quinzenal', mensal: 'Mensal', personalizado: 'Personalizada', all: 'Todas as frequências' }[rule.paymentFrequency ?? 'all'])
  const triggerLabel = (rule: CollectionAutomation) => rule.trigger === 'before' ? `${rule.daysOffset} dia(s) antes do vencimento` : rule.trigger === 'due' ? 'No dia do vencimento' : rule.trigger === 'after' ? `${rule.daysOffset} dia(s) após o vencimento` : 'Quando o pagamento for confirmado'

  return <>
    <PageTitle eyebrow="WhatsApp" title="Automações" subtitle="Organize sua régua de cobrança em regras independentes." actions={<Button icon={<Plus size={16} />} onClick={openNew}>Nova automação</Button>} />
    <Card><CardHeading title="Suas automações" subtitle={`${rules.length} regras configuradas. Cada card reúne o horário, a frequência e a mensagem escolhida.`} />
      <div className="automation-cards">
        {rules.map((rule) => <article key={rule.id} className="automation-card">
          <div className="automation-card__top"><span className="automation-card__icon"><Workflow size={19} /></span><Badge tone={rule.enabled ? 'emerald' : 'neutral'}>{rule.enabled ? 'Ativa na configuração' : 'Pausada'}</Badge></div>
          <h3>{rule.name}</h3><p className="automation-card__trigger">{triggerLabel(rule)}</p>
          <div className="automation-card__details"><span><Clock3 size={14} /> {rule.time}</span><span>Contratos: {frequencyLabel(rule)}</span><span>{rule.intervalDays === 20 ? `Ciclo de 20 dias · ${(rule.includeSaturday ?? false) ? 'sábado incluído' : 'sem sábado'} · ${(rule.includeSunday ?? false) ? 'domingo incluído' : 'sem domingo'}` : `Ciclo de ${rule.intervalDays} dias`}</span><span>Mensagem: {messages.find((message) => message.id === rule.messageId)?.title ?? 'Mensagem não encontrada'}</span></div>
          <div className="automation-card__footer"><Toggle checked={rule.enabled} onChange={() => void toggle(rule.id)} label={rule.enabled ? "Desativar automação" : "Ativar automação"} disabled={busyRuleId !== null} /><div><Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => edit(rule)}>Editar</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => setDeleteTarget(rule.id)}>Excluir</Button></div></div>
        </article>)}
        {!rules.length ? <div className="message-empty"><Workflow size={28} /><strong>Nenhuma automação criada</strong><span>Crie uma regra para organizar seus lembretes de cobrança.</span><Button onClick={openNew} icon={<Plus size={15} />}>Criar automação</Button></div> : null}
      </div>
    </Card>
    <p className="automation-note">As regras são separadas pela frequência do contrato para impedir que clientes diários recebam avisos de vencimento destinados a contratos mensais. Os modelos iniciais ficam preparados, mas a ativação dos envios depende da integração do agendador com os dados e o WhatsApp.</p>
    <ConfirmDialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} onConfirm={remove} title="Excluir automação" message="Esta regra será removida do painel. Essa ação não pode ser desfeita." confirmLabel="Excluir automação" icon={<Trash2 size={18} />} />
    {editing ? <div className="workflow-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <section className="workflow-modal" role="dialog" aria-modal="true" aria-labelledby="automation-modal-title">
        <header className="workflow-modal__header"><div><span className="eyebrow">Régua de cobrança</span><h2 id="automation-modal-title">{draft.id ? 'Editar automação' : 'Nova automação'}</h2><p>Configure quando enviar e qual mensagem será usada.</p></div><button className="workflow-modal__close" onClick={close} aria-label="Fechar"><X size={19} /></button></header>
        <div className="workflow-modal__body workflow-modal__body--grid">
          <Field label="Nome da automação"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex.: Lembrete antes do vencimento" /></Field>
          <Field label="Mensagem a enviar"><Select value={draft.messageId} onChange={(e) => setDraft({ ...draft, messageId: e.target.value })}><option value="">Selecione uma mensagem</option>{messages.map((message) => <option key={message.id} value={message.id}>{message.title}</option>)}</Select></Field>
          <Field label="Aplicar a contratos com pagamento"><Select value={draft.paymentFrequency ?? 'all'} onChange={(e) => setDraft({ ...draft, paymentFrequency: e.target.value as CollectionAutomation['paymentFrequency'] })}><option value="all">Todas as frequências</option><option value="diaria">Diária</option><option value="semanal">Semanal</option><option value="quinzenal">Quinzenal (15 dias)</option><option value="mensal">Mensal</option><option value="personalizado">Personalizada</option></Select></Field>
          <Field label="Intervalo de referência"><Select value={String(draft.intervalDays)} onChange={(e) => setDraft({ ...draft, intervalDays: Number(e.target.value) })}><option value="1">1 dia</option><option value="15">15 dias</option><option value="20">20 dias</option><option value="30">30 dias</option></Select></Field>
          <p className="automation-interval-hint">A opção para marcar sábado e domingo aparece logo abaixo quando você selecionar <strong>20 dias</strong> neste campo.</p>
          <Field label="Quando enviar"><Select value={draft.trigger} onChange={(e) => setDraft({ ...draft, trigger: e.target.value as CollectionAutomation['trigger'] })}><option value="before">Antes do vencimento</option><option value="due">No dia do vencimento</option><option value="after">Depois do vencimento</option><option value="paid">Pagamento confirmado</option></Select></Field>
          {draft.intervalDays === 20 ? <div className="automation-weekend-options">
            <strong>Dias de cobrança no ciclo de 20 dias</strong>
            <label><input type="checkbox" checked={Boolean(draft.includeSaturday)} onChange={(e) => setDraft({ ...draft, includeSaturday: e.target.checked })} /> Marcar sábado — contar sábado e permitir cobrança nesse dia</label>
            <label><input type="checkbox" checked={Boolean(draft.includeSunday)} onChange={(e) => setDraft({ ...draft, includeSunday: e.target.checked })} /> Marcar domingo — contar domingo e permitir cobrança nesse dia</label>
            <small>Sem marcar os dois: conta apenas segunda a sexta. Marcando sábado: conta de segunda a sábado. Marcando domingo: conta segunda a sexta e domingo. Marcando ambos: conta todos os dias. O sistema calcula o próximo ciclo com essa regra.</small>
            <div className="automation-cycle-preview"><span>Exemplo de próximo ciclo, começando hoje:</span><strong>{formatDate(previewDate, 'long')}</strong></div>
          </div> : null}
          {draft.trigger !== 'due' && draft.trigger !== 'paid' ? <Field label={draft.trigger === 'before' ? 'Quantos dias antes?' : 'Quantos dias depois?'}><Input type="number" min="1" max="90" value={draft.daysOffset} onChange={(e) => setDraft({ ...draft, daysOffset: Math.max(1, Number(e.target.value)) })} /></Field> : null}
          <Field label="Horário de envio"><Input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></Field>
          <div className="workflow-modal__toggle"><Field label="Status da regra"><Toggle checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} label="Ativar automação" /></Field></div>
        </div>
        <footer className="workflow-modal__footer"><Button variant="ghost" onClick={close}>Cancelar</Button><Button icon={<Save size={15} />} onClick={() => void save()} loading={saving} disabled={saving}>Salvar automação</Button></footer>
      </section>
    </div> : null}
  </>
}
