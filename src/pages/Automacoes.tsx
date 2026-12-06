import { useState, type ReactNode } from 'react'
import { Plus, Save, Trash2, Workflow } from 'lucide-react'
import { Badge, Button, Card, CardHeading, Field, Input, PageTitle, Select, Toggle } from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import type { CollectionAutomation } from '../types'

const blank: CollectionAutomation = { id: '', name: '', enabled: false, intervalDays: 30, trigger: 'before', daysOffset: 1, time: '09:00', messageId: '' }

export function AutomacoesPage(): ReactNode {
  const { db, updateSettings } = useData()
  const { push } = useToast()
  const rules = db.settings.automations ?? []
  const messages = db.settings.customMessages ?? []
  const [draft, setDraft] = useState<CollectionAutomation>(blank)
  const [editing, setEditing] = useState(false)
  const save = () => {
    if (!draft.name.trim() || !draft.messageId) { push('Informe o nome e escolha uma mensagem.', 'danger'); return }
    const next = draft.id ? rules.map((rule) => rule.id === draft.id ? draft : rule) : [...rules, { ...draft, id: crypto.randomUUID() }]
    updateSettings({ automations: next })
    setEditing(false); setDraft(blank); push('Automação salva nas configurações.', 'success')
  }
  const edit = (rule: CollectionAutomation) => { setDraft({ ...rule }); setEditing(true) }
  const toggle = (id: string) => updateSettings({ automations: rules.map((rule) => rule.id === id ? { ...rule, enabled: !rule.enabled } : rule) })
  const remove = (id: string) => { if (window.confirm('Excluir esta automação?')) updateSettings({ automations: rules.filter((rule) => rule.id !== id) }) }

  return <>
    <PageTitle eyebrow="WhatsApp" title="Automações" subtitle="Monte sua régua de cobrança com frequência, horário e mensagem para cada etapa." actions={<Button icon={<Plus size={16} />} onClick={() => { setDraft({ ...blank, messageId: messages[0]?.id ?? '' }); setEditing(true) }}>Nova automação</Button>} />
    <Card><CardHeading title="Regras cadastradas" subtitle="Configure lembretes antes do vencimento, no dia, após o vencimento ou confirmação de pagamento." />
      {rules.map((rule) => <article key={rule.id} className="automation-row">
        <div><strong>{rule.name}</strong><p>{rule.trigger === 'before' ? `${rule.daysOffset} dia(s) antes do vencimento` : rule.trigger === 'due' ? 'No dia do vencimento' : rule.trigger === 'after' ? `${rule.daysOffset} dia(s) após o vencimento` : 'Quando o pagamento for confirmado'} · a cada {rule.intervalDays} dias · {rule.time}</p><small>Mensagem: {messages.find((message) => message.id === rule.messageId)?.title ?? 'Mensagem não encontrada'}</small></div>
        <div className="automation-row__actions"><Badge tone={rule.enabled ? 'emerald' : 'neutral'}>{rule.enabled ? 'Ativa na configuração' : 'Pausada'}</Badge><Toggle checked={rule.enabled} onChange={() => toggle(rule.id)} label={`Ativar ${rule.name}`} /><Button size="sm" variant="ghost" onClick={() => edit(rule)}>Editar</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(rule.id)}>Excluir</Button></div>
      </article>)}
      {!rules.length ? <p>Nenhuma automação criada ainda. Use “Nova automação” para montar sua régua.</p> : null}
    </Card>
    {editing ? <Card className="settings-card-gap"><CardHeading title={draft.id ? 'Editar automação' : 'Criar automação'} subtitle="Cada regra pode usar uma mensagem e um horário próprios." />
      <div className="form-grid form-grid--2">
        <Field label="Nome da automação"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex.: Lembrete antes do vencimento" /></Field>
        <Field label="Mensagem a enviar"><Select value={draft.messageId} onChange={(e) => setDraft({ ...draft, messageId: e.target.value })}><option value="">Selecione uma mensagem</option>{messages.map((message) => <option key={message.id} value={message.id}>{message.title}</option>)}</Select></Field>
        <Field label="Frequência de pagamento"><Select value={String(draft.intervalDays)} onChange={(e) => setDraft({ ...draft, intervalDays: Number(e.target.value) })}><option value="1">Diária (1 dia)</option><option value="15">A cada 15 dias</option><option value="20">A cada 20 dias</option><option value="30">A cada 30 dias</option></Select></Field>
        <Field label="Quando enviar"><Select value={draft.trigger} onChange={(e) => setDraft({ ...draft, trigger: e.target.value as CollectionAutomation['trigger'] })}><option value="before">Antes do vencimento</option><option value="due">No dia do vencimento</option><option value="after">Depois do vencimento</option><option value="paid">Pagamento confirmado</option></Select></Field>
        {draft.trigger !== 'due' && draft.trigger !== 'paid' ? <Field label={draft.trigger === 'before' ? 'Quantos dias antes?' : 'Quantos dias depois?'}><Input type="number" min="1" max="90" value={draft.daysOffset} onChange={(e) => setDraft({ ...draft, daysOffset: Math.max(1, Number(e.target.value)) })} /></Field> : null}
        <Field label="Horário de envio"><Input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></Field>
        <Field label="Ativar regra"><Toggle checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} label="Ativar automação" /></Field>
      </div>
      <div className="form-actions"><Button icon={<Save size={15} />} onClick={save}>Salvar automação</Button><Button variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button></div>
    </Card> : null}
    <Card className="settings-card-gap"><CardHeading title="Como funciona" />
      <p>As regras ficam salvas na sua conta e permitem montar frequências diárias, de 15, 20 ou 30 dias. O disparo automático real depende da atualização e validação do serviço de agendamento do WhatsApp; ativar uma regra nesta tela ainda não confirma que uma mensagem foi enviada.</p>
    </Card>
  </>
}
