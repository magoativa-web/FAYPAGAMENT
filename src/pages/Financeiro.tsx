import { type ReactNode } from 'react'
import {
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
import { brl } from '../lib/format'
import { monthLabel } from '../lib/dates'
import { exportCsv, slugDate } from '../lib/csv'
import {
  monthlyFlow,
  sumBy,
} from '../lib/analytics'
import { overduePortfolio, totalPortfolio } from '../lib/loan'
import { visibleDb } from '../lib/visibleDb'

export function Financeiro(): ReactNode {
  const { db } = useData()
  const dbv = visibleDb(db)
  const { push } = useToast()
  const cashflow = monthlyFlow(dbv.payments, db.expenses, 6)
  const receitas = sumBy(cashflow, (item) => item.receitas)
  const despesas = sumBy(cashflow, (item) => item.despesas)
  const resultado = receitas - despesas
  const carteira = totalPortfolio(dbv.contracts, dbv.installments)
  const atraso = overduePortfolio(dbv.contracts, dbv.installments)
  const totalRecebido = sumBy(dbv.payments, (item) => item.amount)
  const totalDespesas = sumBy(db.expenses, (item) => item.amount)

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
        subtitle="Uma visão consolidada de receitas, despesas e saúde da carteira."
        actions={
          <Button variant="secondary" icon={<Download size={15} />} onClick={exportReport}>Exportar relatório</Button>
        }
      />

      <section className="stats-grid">
        <StatCard label="Receitas recebidas" value={brl(receitas)} icon={<CircleDollarSign size={18} />} tone="emerald" hint="Últimos 6 meses" />
        <StatCard label="Despesas pagas" value={brl(despesas)} icon={<TrendingDown size={18} />} tone="red" hint="Últimos 6 meses" />
        <StatCard label="Resultado do período" value={brl(resultado)} icon={<Wallet size={18} />} tone={resultado >= 0 ? 'blue' : 'red'} hint={resultado >= 0 ? 'Lucro' : 'Prejuízo'} />
        <StatCard label="Inadimplência" value={`${carteira + atraso > 0 ? ((atraso / (carteira + atraso)) * 100).toFixed(1).replace('.', ',') : 0}%`} icon={<PieChart size={18} />} tone="gold" hint={`${brl(atraso)} em atraso`} />
      </section>

      <Card className="chart-card finance-chart-card">
        <CardHeading
          title="Fluxo de caixa"
          subtitle="Receitas recebidas e despesas dos últimos 6 meses"
        />
        <CashflowChart data={cashflow} height={310} />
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
        </Card>

        <div className="finance-side">
          <Card>
            <CardHeading title="Posição da carteira" subtitle="Patrimônio em circulação" />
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
          </Card>
        </div>
      </div>
    </>
  )
}
