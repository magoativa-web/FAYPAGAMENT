import { useState, type FormEvent, type ReactNode } from 'react'
import {
  Building2,
  Crown,
  Download,
  Pencil,
  Plus,
  Power,
  Trash2,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react'
import type { SubClient, SubClientStatus } from '../types'
import { ConfirmDialog, Modal } from '../components/Modal'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  Input,
  PageTitle,
  Select,
  StatCard,
} from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { brl, classNames } from '../lib/format'
import { formatDate } from '../lib/dates'
import { exportCsv, slugDate } from '../lib/csv'

interface SubForm {
  name: string
  email: string
  plan: string
  status: SubClientStatus
  monthly: string
}

const PLANS = [
  { name: 'Starter', value: 79.9 },
  { name: 'Pro', value: 149.9 },
  { name: 'Business', value: 249.9 },
  { name: 'Enterprise', value: 399.9 },
]

export function SubClientes(): ReactNode {
  const { db, saveSubClient, deleteSubClient } = useData()
  const { push } = useToast()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SubClient | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SubClient | null>(null)
  const [form, setForm] = useState<SubForm>({ name: '', email: '', plan: 'Pro', status: 'teste', monthly: '0.00' })
  const [error, setError] = useState('')

  const active = db.subclients.filter((item) => item.status === 'ativa')
  const trial = db.subclients.filter((item) => item.status === 'teste')
  const mrr = active.reduce((total, item) => total + item.monthly, 0)

  const openForm = (subclient?: SubClient) => {
    setEditing(subclient ?? null)
    setForm(
      subclient
        ? {
            name: subclient.name,
            email: subclient.email,
            plan: subclient.plan,
            status: subclient.status,
            monthly: subclient.monthly.toFixed(2),
          }
        : { name: '', email: '', plan: 'Pro', status: 'teste', monthly: '0.00' },
    )
    setError('')
    setFormOpen(true)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!form.name.trim() || !form.email.trim()) {
      setError('Informe o nome e o e-mail do subcliente.')
      return
    }
    saveSubClient({
      id: editing?.id,
      name: form.name.trim(),
      email: form.email.trim(),
      plan: form.plan,
      status: form.status,
      monthly: Number(form.monthly) || 0,
      since: editing?.since,
    })
    push(editing ? 'Subcliente atualizado.' : 'Subcliente criado com sucesso.', 'success')
    setFormOpen(false)
  }

  const toggleStatus = (subclient: SubClient) => {
    const next: SubClientStatus = subclient.status === 'suspensa' ? 'ativa' : 'suspensa'
    saveSubClient({
      id: subclient.id,
      name: subclient.name,
      email: subclient.email,
      plan: subclient.plan,
      status: next,
      monthly: subclient.monthly,
      since: subclient.since,
    })
    push(next === 'suspensa' ? 'Subcliente suspenso.' : 'Subcliente reativado.', 'info')
  }

  const exportList = () => {
    exportCsv(`subclientes-${slugDate()}.csv`, [
      ['Nome', 'E-mail', 'Plano', 'Status', 'Mensalidade', 'Desde'],
      ...db.subclients.map((item) => [item.name, item.email, item.plan, item.status, item.monthly.toFixed(2).replace('.', ','), item.since]),
    ])
    push('Lista de subclientes exportada.', 'success')
  }

  return (
    <>
      <PageTitle
        eyebrow="Parceiros"
        title="Meus Sub-clientes"
        subtitle="Gerencie as contas vinculadas à sua revenda, planos e assinaturas."
        actions={
          <>
            <Button variant="secondary" icon={<Download size={15} />} onClick={exportList}>Exportar</Button>
            <Button icon={<Plus size={16} />} onClick={() => openForm()}>Novo subcliente</Button>
          </>
        }
      />

      <section className="stats-grid">
        <StatCard label="Subclientes" value={String(db.subclients.length)} icon={<UserCog size={18} />} tone="emerald" hint={`${active.length} ativos`} />
        <StatCard label="Receita recorrente" value={brl(mrr)} icon={<Wallet size={18} />} tone="blue" hint="MRR das contas ativas" />
        <StatCard label="Em teste" value={String(trial.length)} icon={<Crown size={18} />} tone="gold" hint="Potenciais conversões" />
        <StatCard label="Ticket médio" value={brl(db.subclients.length ? db.subclients.reduce((total, item) => total + item.monthly, 0) / db.subclients.length : 0)} icon={<Users size={18} />} tone="violet" hint="Média por subcliente" />
      </section>

      <div className="subclients-info">
        <span><Building2 size={18} /></span>
        <div>
          <strong>O que são sub-clientes?</strong>
          <p>São contas de parceiros ou equipes vinculadas à sua revenda. Cada uma tem assinatura e gestão próprias, e você acompanha tudo daqui.</p>
        </div>
        <Badge tone="gold" dot>Programa de revenda</Badge>
      </div>

      <Card className="table-card">
        <div className="table-toolbar">
          <div>
            <h2 className="card-title-inline">Contas vinculadas</h2>
            <span className="table-toolbar__sub">Gerencie planos e acessos dos seus sub-clientes.</span>
          </div>
          <span className="table-toolbar__count">{db.subclients.length} contas</span>
        </div>

        {db.subclients.length === 0 ? (
          <EmptyState
            icon={<UserCog size={22} />}
            title="Nenhum subcliente ainda"
            description="Convide parceiros para usar o FayPagament e acompanhe a receita recorrente."
            action={<Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => openForm()}>Novo subcliente</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Subcliente</th>
                  <th>Plano</th>
                  <th className="num">Mensalidade</th>
                  <th>Desde</th>
                  <th>Status</th>
                  <th className="actions-col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {db.subclients.map((subclient) => (
                  <tr key={subclient.id}>
                    <td>
                      <div className="client-cell">
                        <span className="table-avatar">{subclient.name.slice(0, 1)}</span>
                        <div>
                          <strong>{subclient.name}</strong>
                          <span>{subclient.email}</span>
                        </div>
                      </div>
                    </td>
                    <td><Badge tone={subclient.plan === 'Business' ? 'gold' : subclient.plan === 'Pro' ? 'blue' : 'neutral'}>{subclient.plan}</Badge></td>
                    <td className="num"><strong className="money">{brl(subclient.monthly)}</strong></td>
                    <td>{formatDate(subclient.since, 'numeric')}</td>
                    <td>
                      <Badge tone={subclient.status === 'ativa' ? 'emerald' : subclient.status === 'teste' ? 'amber' : 'neutral'} dot>
                        {subclient.status === 'ativa' ? 'Ativo' : subclient.status === 'teste' ? 'Em teste' : 'Suspenso'}
                      </Badge>
                    </td>
                    <td className="actions-col">
                      <div className="row-actions">
                        <IconButton label="Editar subcliente" onClick={() => openForm(subclient)}><Pencil size={15} /></IconButton>
                        <IconButton
                          label={subclient.status === 'suspensa' ? 'Reativar subcliente' : 'Suspender subcliente'}
                          className={classNames(subclient.status !== 'suspensa' && 'icon-btn--danger')}
                          onClick={() => toggleStatus(subclient)}
                        >
                          <Power size={15} />
                        </IconButton>
                        <IconButton label="Excluir subcliente" className="icon-btn--danger" onClick={() => setDeleteTarget(subclient)}><Trash2 size={15} /></IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-footer">
          <span>{db.subclients.length} subclientes · <strong>{brl(mrr)}</strong> de receita recorrente</span>
          <span className="table-footer__hint">Planos renovam automaticamente.</span>
        </div>
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar subcliente' : 'Novo subcliente'}
        description={editing ? 'Atualize plano e dados de acesso.' : 'Vincule uma nova conta à sua revenda.'}
        icon={<UserCog size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button type="submit" form="subclient-form">{editing ? 'Salvar alterações' : 'Criar subcliente'}</Button>
          </>
        }
      >
        <form id="subclient-form" onSubmit={submit} className="form-grid form-grid--2">
          <Field label="Nome" required htmlFor="sub-name" className="field--span-2">
            <Input id="sub-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Nome da empresa ou equipe" autoFocus />
          </Field>
          <Field label="E-mail" required htmlFor="sub-email" className="field--span-2">
            <Input id="sub-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="contato@empresa.com.br" />
          </Field>
          <Field label="Plano" htmlFor="sub-plan">
            <Select
              id="sub-plan"
              value={form.plan}
              onChange={(event) => {
                const plan = PLANS.find((item) => item.name === event.target.value)
                setForm({ ...form, plan: event.target.value, monthly: plan ? plan.value.toFixed(2) : form.monthly })
              }}
            >
              {PLANS.map((plan) => <option key={plan.name} value={plan.name}>{plan.name} · {brl(plan.value)}/mês</option>)}
            </Select>
          </Field>
          <Field label="Mensalidade" htmlFor="sub-monthly">
            <div className="input-prefix">
              <span>R$</span>
              <Input id="sub-monthly" type="number" min="0" step="0.01" value={form.monthly} onChange={(event) => setForm({ ...form, monthly: event.target.value })} />
            </div>
          </Field>
          <Field label="Status" htmlFor="sub-status" className="field--span-2">
            <Select id="sub-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as SubClientStatus })}>
              <option value="ativa">Ativo</option>
              <option value="teste">Em teste</option>
              <option value="suspensa">Suspenso</option>
            </Select>
          </Field>
          {error ? <p className="form-error field--span-2">{error}</p> : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteSubClient(deleteTarget.id)
            push('Subcliente excluído.', 'info')
          }
          setDeleteTarget(null)
        }}
        title="Excluir subcliente"
        message={deleteTarget ? `Excluir ${deleteTarget.name} da sua revenda? A conta perderá o acesso e o histórico de cobrança será desvinculado.` : ''}
        confirmLabel="Excluir subcliente"
        icon={<Trash2 size={18} />}
      />
    </>
  )
}
