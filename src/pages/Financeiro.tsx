import { type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeDollarSign,
  CircleDollarSign,
  Download,
  PieChart,
  TrendingDown,
  Wallet,
} from 'lucide-react'
import { Badge, Button, Card, CardHeading, PageTitle, StatCard } from '../components/ui'
import { CashflowChart } from '../components/charts'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { brl, classNames } from '../lib/format'
import { monthLabel } from '../lib/dates'
import { exportCsv, slugDate } from '../lib/csv'
import {
  monthlyFlow,
  methodBreakdown,
  sumBy,
} from '../lib/analytics'
import { overduePortfolio, totalPortfolio } from '../lib/loan'

export function Financeiro(): ReactNode {
  const { db } = useData()
  const { push } = useToast()
  const cashflow = monthlyFlow(db.payments, db.expenses, 6)
  const start = `${cashflow[0]?.key ?? ''}-01`
  const paymentsPeriod = db.payments.filter((item) => item.date >= start)
  const expensesPeriod = db.expenses.filter((item) => item.date >= start)
  const receitas = sumBy(cashflow, (item) => item.receitas)
  const despesas = sumBy(cashflow, (item) => item.despesas)
  const resultado = receitas - despesas
  const methods = methodBreakdown(paymentsPeriod)
  const carteira = totalPortfolio(db.contracts, db.installments)
  const atraso = overduePortfolio(db.contracts, db.installments)
  const totalRecebido = sumBy(db.payments, (item) => item.amount)
  const totalDespesas = sumBy(db.expenses, (item) => item.amount)
  const inadimplencia = carteira + atraso > 0 ? (atraso / (carteira + atraso)) * 100 : 0
  const margin = receitas > 0 ? (resultado / receitas) * 100 : 0
  const bestMonth = [...cashflow].sort((a, b) => b.saldo - a.saldo)[0]

  const exportReport = () => {
    exportCsv(`financeiro-${slugDate()}.csv`, [
      ['Mês', 'Receitas', 'Despesas', 'Resultado'],
      ...cashflow.map((item) => [item.label, item.receitas.toFixed(2).replace('.', ','), item.despesas.toFixed(2).replace('.', ','), item.saldo.toFixed(2).replace('.', ',')]),
      ['Total', receitas.toFixed(2).replace('.', ','), despesas.toFixed(2).replace('.', ','), resultado.toFixed(2).replace('.', ',')],
    ])
    push('Relatório financeiro exportado em CSV.', 'success')
  }

  return (
    <>
      <PageTitle
        eyebrow="Resultados"
        title="Financeiro"
        subtitle="Uma visão consolidada de receitas, despesas, lucro e saúde da carteira."
        actions={
          <Button variant="secondary" icon={<Download size={15} />} onClick={exportReport}>Exportar relatório</Button>
        }
      />

      <section className="stats-grid">
        <StatCard label="Receitas recebidas" value={brl(receitas)} icon={<CircleDollarSign size={18} />} tone="emerald" hint="Últimos 6 meses" trend={margin > 0 ? { value: margin } : undefined} />
        <StatCard label="Despesas pagas" value={brl(despesas)} icon={<TrendingDown size={18} />} tone="red" hint={`${expensesPeriod.length} lançamentos`} />
        <StatCard label="Resultado do período" value={brl(resultado)} icon={<Wallet size={18} />} tone={resultado >= 0 ? 'blue' : 'red'} hint={resultado >= 0 ? 'Operação lucrativa' : 'Operação no prejuízo'} />
        <StatCard label="Inadimplência" value={`${inadimplencia.toFixed(1).replace('.', ',')}%`} icon={<PieChart size={18} />} tone="gold" hint={`${brl(atraso)} em atraso`} />
      </section>

      <Card className="chart-card finance-chart-card">
        <CardHeading
          title="Fluxo de caixa"
          subtitle="Receitas recebidas e despesas dos últimos 6 meses"
          action={
            <div className="chart-legend">
              <span><i className="legend-dot legend-dot--emerald" /> Receitas</span>
              <span><i className="legend-dot legend-dot--red" /> Despesas</span>
            </div>
          }
        />
        <CashflowChart data={cashflow} height={310} />
        <div className="finance-summary-strip">
          <div><span>Receitas</span><strong className="text-positive">{brl(receitas)}</strong></div>
          <div><span>Despesas</span><strong className="text-negative">{brl(despesas)}</strong></div>
          <div><span>Resultado</span><strong className={resultado >= 0 ? 'text-positive' : 'text-negative'}>{brl(resultado)}</strong></div>
          <div><span>Margem</span><strong>{margin.toFixed(1).replace('.', ',')}%</strong></div>
        </div>
      </Card>

      <div className="finance-grid">
        <Card className="table-card">
          <CardHeading title="Resultado mensal" subtitle="Receitas, despesas e saldo de cada mês" />
          <div className="table-wrap">
            <table className="table table--compact">
              <thead>
                <tr>
                  <th>Mês</th>
                  <th className="num">Receitas</th>
                  <th className="num">Despesas</th>
                  <th className="num">Resultado</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {[...cashflow].reverse().map((item) => (
                  <tr key={item.key}>
                    <td><strong>{monthLabel(`${item.key}-01`, 'long')}</strong></td>
                    <td className="num text-positive">{brl(item.receitas)}</td>
                    <td className="num text-negative">{brl(item.despesas)}</td>
                    <td className="num"><strong className={item.saldo >= 0 ? 'text-positive' : 'text-negative'}>{brl(item.saldo)}</strong></td>
                    <td>
                      <Badge tone={item.saldo >= 0 ? 'emerald' : 'red'} dot>{item.saldo >= 0 ? 'Positivo' : 'Negativo'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span>Melhor mês: <strong>{bestMonth ? monthLabel(`${bestMonth.key}-01`, 'long') : '—'}</strong></span>
            <span className="table-footer__hint">{brl(bestMonth?.saldo ?? 0)} de resultado</span>
          </div>
        </Card>

        <div className="finance-side">
          <Card>
            <CardHeading title="Recebido por forma" subtitle="Participação nos últimos 6 meses" />
            {methods.length === 0 ? (
              <p className="muted">Sem recebimentos no período.</p>
            ) : (
              <div className="method-list">
                {methods.map((item, index) => (
                  <div key={item.label} className="method-item">
                    <div className="method-item__head">
                      <span className={classNames('method-icon', `method-icon--${index % 4}`)}>{item.label.slice(0, 1)}</span>
                      <div>
                        <strong>{item.label}</strong>
                        <span>{item.share}% do total</span>
                      </div>
                      <b>{brl(item.value)}</b>
                    </div>
                    <div className="method-item__track">
                      <span style={{ width: `${Math.max(4, item.share)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="position-card">
            <CardHeading title="Posição da carteira" subtitle="Patrimônio em circulação" action={<Badge tone="emerald" dot>Ativa</Badge>} />
            <div className="position-list">
              <div>
                <span className="position-dot position-dot--emerald" />
                <span>A receber</span>
                <strong>{brl(carteira)}</strong>
              </div>
              <div>
                <span className="position-dot position-dot--red" />
                <span>Em atraso</span>
                <strong>{brl(atraso)}</strong>
              </div>
              <div>
                <span className="position-dot position-dot--blue" />
                <span>Total já recebido</span>
                <strong>{brl(totalRecebido)}</strong>
              </div>
              <div>
                <span className="position-dot position-dot--gold" />
                <span>Despesas acumuladas</span>
                <strong>{brl(totalDespesas)}</strong>
              </div>
            </div>
            <div className="position-footer">
              <div>
                <span>Resultado histórico</span>
                <strong className={totalRecebido - totalDespesas >= 0 ? 'text-positive' : 'text-negative'}>
                  {brl(totalRecebido - totalDespesas)}
                </strong>
              </div>
              <Link to="/relatorios" className="text-link">
                Relatórios <ArrowRight size={14} />
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <Card className="finance-insight">
        <span className="finance-insight__icon"><BadgeDollarSign size={20} /></span>
        <div>
          <strong>Insight do mês</strong>
          <p>
            {receitas === 0 && despesas === 0
              ? 'Sua operação ainda não tem movimentações. Cadastre clientes e contratos para começar a acompanhar o resultado.'
              : resultado >= 0
                ? `Sua operação fechou os últimos 6 meses com resultado positivo de ${brl(resultado)}. Mantenha a régua de cobrança ativa para preservar o caixa.`
                : `As despesas superaram as receitas em ${brl(Math.abs(resultado))} no período. Revise custos e priorize a recuperação de ${brl(atraso)} em atraso.`}
          </p>
        </div>
        <Link to="/cobrancas" className="btn btn--secondary btn--sm">Ver cobranças</Link>
      </Card>
    </>
  )
}
