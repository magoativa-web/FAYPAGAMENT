import { useState, type FormEvent, type ReactNode } from 'react'
import {
  Download,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react'
import type { Expense } from '../types'
import { ConfirmDialog, Modal } from '../components/Modal'
import {
  Badge,
  Button,
  Card,
  CardHeading,
  EmptyState,
  Field,
  IconButton,
  Input,
  PageTitle,
  SearchInput,
  Select,
  StatCard,
} from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { exportCsv, slugDate } from '../lib/csv'
import { brl, classNames } from '../lib/format'
import { addDays, formatDate, isSameMonth, startOfMonth, todayISO } from '../lib/dates'
import { sumBy, expenseBreakdown } from '../lib/analytics'
import { EXPENSE_CATEGORIES } from '../lib/loan'

type Period = 'mes' | '30d' | '90d' | 'todos'

interface ExpenseForm {
  description: string
  category: string
  amount: string
  date: string
  notes: string
}

export function Despesas(): ReactNode {
  const { db, saveExpense, deleteExpense } = useData()
  const { push } = useToast()
  const [period, setPeriod] = useState<Period>('mes')
  const [category, setCategory] = useState('todas')
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<ExpenseForm>({
    description: '',
    category: 'Operacional',
    amount: '',
    date: todayISO(),
    notes: '',
  })

  const rangeStart =
    period === 'mes'
      ? startOfMonth()
      : period === '30d'
        ? addDays(todayISO(), -29)
        : period === '90d'
          ? addDays(todayISO(), -89)
          : '1900-01-01'

  const filtered = db.expenses
    .filter((expense) => {
      if (expense.date < rangeStart) return false
      if (category !== 'todas' && expense.category !== category) return false
      const term = search.trim().toLowerCase()
      return !term || `${expense.description} ${expense.category}`.toLowerCase().includes(term)
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

  const total = sumBy(filtered, (item) => item.amount)
  const monthExpenses = db.expenses.filter((item) => isSameMonth(item.date))
  const monthTotal = sumBy(monthExpenses, (item) => item.amount)
  const breakdown = expenseBreakdown(filtered)
  const topCategory = breakdown[0]
  const average = filtered.length ? total / filtered.length : 0

  const openForm = (expense?: Expense) => {
    setEditing(expense ?? null)
    setForm(
      expense
        ? {
            description: expense.description,
            category: expense.category,
            amount: expense.amount.toFixed(2),
            date: expense.date,
            notes: expense.notes,
          }
        : {
            description: '',
            category: 'Operacional',
            amount: '',
            date: todayISO(),
            notes: '',
          },
    )
    setError('')
    setFormOpen(true)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!form.description.trim()) {
      setError('Informe a descrição da despesa.')
      return
    }
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Informe um valor maior que zero.')
      return
    }
    saveExpense({
      id: editing?.id,
      description: form.description.trim(),
      category: form.category,
      amount,
      date: form.date,
      notes: form.notes,
    })
    push(editing ? 'Despesa atualizada.' : 'Despesa registrada com sucesso.', 'success')
    setFormOpen(false)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    deleteExpense(deleteTarget.id)
    push('Despesa excluída.', 'info')
    setDeleteTarget(null)
  }

  const exportList = () => {
    exportCsv(`despesas-${slugDate()}.csv`, [
      ['Data', 'Descrição', 'Categoria', 'Valor', 'Observação'],
      ...filtered.map((item) => [item.date, item.description, item.category, item.amount.toFixed(2).replace('.', ','), item.notes]),
    ])
    push('Relatório de despesas exportado em CSV.', 'success')
  }

  return (
    <>
      <PageTitle
        eyebrow="Financeiro"
        title="Despesas"
        subtitle="Controle os custos da operação e entenda para onde o seu dinheiro está indo."
        actions={
          <>
            <Button variant="secondary" icon={<Download size={15} />} onClick={exportList}>Exportar</Button>
            <Button icon={<Plus size={16} />} onClick={() => openForm()}>Nova despesa</Button>
          </>
        }
      />

      <section className="stats-grid">
        <StatCard label="Despesas no mês" value={brl(monthTotal)} icon={<TrendingDown size={18} />} tone="red" hint={`${monthExpenses.length} lançamentos em ${formatDate(todayISO(), 'short')}`} />
        <StatCard label="Total no período" value={brl(total)} icon={<Wallet size={18} />} tone="gold" hint="Somatório dos filtros atuais" />
        <StatCard label="Média por lançamento" value={brl(average)} icon={<Receipt size={18} />} tone="blue" hint={`${filtered.length} despesas`} />
        <StatCard label="Maior categoria" value={topCategory?.label ?? '—'} icon={<PieIcon />} tone="violet" hint={topCategory ? brl(topCategory.value) : 'Sem despesas no período'} />
      </section>

      <div className="despesas-grid">
        <Card className="category-card">
          <CardHeading title="Despesas por categoria" subtitle="Distribuição do período filtrado" />
          {breakdown.length === 0 ? (
            <p className="muted">Nenhuma despesa no período.</p>
          ) : (
            <div className="category-bars">
              {breakdown.map((item, index) => (
                <div key={item.label} className="category-bar">
                  <div className="category-bar__head">
                    <span className={classNames('category-dot', `category-dot--${index % 5}`)} />
                    <strong>{item.label}</strong>
                    <span>{item.share}%</span>
                    <b>{brl(item.value)}</b>
                  </div>
                  <div className="category-bar__track">
                    <span className={classNames('category-bar__fill', `category-bar__fill--${index % 5}`)} style={{ width: `${Math.max(4, item.share)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="table-card despesas-table">
          <div className="table-toolbar table-toolbar--stack">
            <div className="table-toolbar__filters">
              <Select value={period} onChange={(event) => setPeriod(event.target.value as Period)} aria-label="Período">
                <option value="mes">Este mês</option>
                <option value="30d">Últimos 30 dias</option>
                <option value="90d">Últimos 90 dias</option>
                <option value="todos">Todo o período</option>
              </Select>
              <Select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Categoria">
                <option value="todas">Todas as categorias</option>
                {EXPENSE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </Select>
            </div>
            <SearchInput value={search} onChange={setSearch} placeholder="Buscar despesa..." />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Receipt size={22} />}
              title="Nenhuma despesa encontrada"
              description="Registre seus custos para acompanhar o resultado real da operação."
              action={<Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => openForm()}>Nova despesa</Button>}
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Descrição</th>
                    <th>Categoria</th>
                    <th className="num">Valor</th>
                    <th className="actions-col">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((expense) => (
                    <tr key={expense.id}>
                      <td><strong>{formatDate(expense.date, 'numeric')}</strong></td>
                      <td>
                        <div className="stacked-cell">
                          <strong>{expense.description}</strong>
                          <span>{expense.notes || 'Sem observação'}</span>
                        </div>
                      </td>
                      <td><Badge tone={expense.category === 'Marketing' ? 'gold' : expense.category === 'Tecnologia' ? 'blue' : 'neutral'}>{expense.category}</Badge></td>
                      <td className="num"><strong className="money money--negative">{brl(expense.amount)}</strong></td>
                      <td className="actions-col">
                        <div className="row-actions">
                          <IconButton label="Editar despesa" onClick={() => openForm(expense)}><Pencil size={15} /></IconButton>
                          <IconButton label="Excluir despesa" className="icon-btn--danger" onClick={() => setDeleteTarget(expense)}><Trash2 size={15} /></IconButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="table-footer">
            <span>{filtered.length} despesas · <strong>{brl(total)}</strong></span>
          </div>
        </Card>
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar despesa' : 'Nova despesa'}
        description={editing ? 'Atualize os dados do lançamento.' : 'Registre um custo da sua operação.'}
        icon={<Receipt size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button type="submit" form="expense-form">{editing ? 'Salvar alterações' : 'Registrar despesa'}</Button>
          </>
        }
      >
        <form id="expense-form" onSubmit={submit} className="form-grid form-grid--2">
          <Field label="Descrição" required htmlFor="expense-description" className="field--span-2">
            <Input
              id="expense-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Ex.: aluguel do escritório"
              autoFocus
            />
          </Field>
          <Field label="Categoria" required htmlFor="expense-category">
            <Select id="expense-category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
              {EXPENSE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
          <Field label="Data" required htmlFor="expense-date">
            <Input id="expense-date" type="date" max={todayISO()} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
          </Field>
          <Field label="Valor" required htmlFor="expense-amount">
            <div className="input-prefix">
              <span>R$</span>
              <Input id="expense-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="0,00" />
            </div>
          </Field>
          <Field label="Observações" htmlFor="expense-notes">
            <Input id="expense-notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Opcional" />
          </Field>
          {error ? <p className="form-error field--span-2">{error}</p> : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Excluir despesa"
        message={deleteTarget ? `Excluir “${deleteTarget.description}” no valor de ${brl(deleteTarget.amount)}?` : ''}
        confirmLabel="Excluir despesa"
        icon={<Trash2 size={18} />}
      />
    </>
  )
}

function PieIcon(): ReactNode {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
      <path d="M22 12A10 10 0 0 0 12 2v10z" />
    </svg>
  )
}
