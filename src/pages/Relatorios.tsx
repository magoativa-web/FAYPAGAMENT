import { type ReactNode } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Badge, Button, Card, CardHeading, PageTitle, StatCard } from '../components/ui'
import { useData } from '../store/DataContext'
import { visibleDb } from '../lib/visibleDb'
import { useToast } from '../components/Toast'
import { exportCsv, slugDate } from '../lib/csv'
import { brl } from '../lib/format'
import { formatDate, isSameMonth, monthLabel } from '../lib/dates'
import { monthlyFlow, sumBy } from '../lib/analytics'
import {
  contractDerivedStatus,
  contractOpenValue,
  contractStatusLabel,
  contractTotalValue,
  daysLate,
  installmentStatus,
  overduePortfolio,
  remainingAmount,
  totalPortfolio,
} from '../lib/loan'

type ReportKind = 'clientes' | 'contratos' | 'inadimplencia' | 'recebimentos' | 'fluxo' | 'parcelas'

interface ReportCard {
  kind: ReportKind
  title: string
  description: string
  icon: LucideIcon
  tone: 'emerald' | 'red' | 'blue' | 'gold' | 'violet' | 'neutral'
  metric: string
  detail: string
}

export function Relatorios(): ReactNode {
  const { db } = useData()
  const dbv = visibleDb(db)
  const { push } = useToast()
  const cashflow = monthlyFlow(dbv.payments, db.expenses, 6)
  const activeContracts = dbv.contracts.filter((item) => item.status === 'ativo')
  const overdue = dbv.installments.filter(
    (item) => installmentStatus(item) === 'atrasada' && activeContracts.some((contract) => contract.id === item.contractId),
  )
  const open = dbv.installments.filter(
    (item) => remainingAmount(item) > 0 && activeContracts.some((contract) => contract.id === item.contractId),
  )
  const monthPayments = dbv.payments.filter((item) => isSameMonth(item.date))

  const reports: ReportCard[] = [
    {
      kind: 'clientes',
      title: 'Base de clientes',
      description: 'Cadastro completo com contatos, documentos e status.',
      icon: Users,
      tone: 'blue',
      metric: String(db.clients.length),
      detail: `${db.clients.filter((item) => item.status === 'ativo').length} clientes ativos`,
    },
    {
      kind: 'contratos',
      title: 'Carteira de contratos',
      description: 'Valores emprestados, taxas, prazos e saldo devedor.',
      icon: FileText,
      tone: 'emerald',
      metric: brl(totalPortfolio(dbv.contracts, dbv.installments)),
      detail: `${activeContracts.length} contratos ativos`,
    },
    {
      kind: 'inadimplencia',
      title: 'Inadimplência',
      description: 'Parcelas atrasadas, dias em atraso e valores atualizados.',
      icon: AlertTriangle,
      tone: 'red',
      metric: brl(overduePortfolio(dbv.contracts, dbv.installments)),
      detail: `${overdue.length} parcelas em atraso`,
    },
    {
      kind: 'recebimentos',
      title: 'Recebimentos',
      description: 'Histórico de pagamentos, formas e recibos emitidos.',
      icon: ReceiptText,
      tone: 'gold',
      metric: brl(sumBy(monthPayments, (item) => item.amount)),
      detail: `${monthPayments.length} pagamentos no mês`,
    },
    {
      kind: 'fluxo',
      title: 'Fluxo de caixa',
      description: 'Receitas, despesas e resultado dos últimos 6 meses.',
      icon: TrendingUp,
      tone: 'violet',
      metric: brl(cashflow.reduce((total, item) => total + item.saldo, 0)),
      detail: 'saldo dos últimos 6 meses',
    },
    {
      kind: 'parcelas',
      title: 'Parcelas a vencer',
      description: 'Cronograma completo de vencimentos futuros e em aberto.',
      icon: CalendarClock,
      tone: 'neutral',
      metric: String(open.length),
      detail: `${brl(open.reduce((total, item) => total + remainingAmount(item), 0))} a receber`,
    },
  ]

  const generate = (kind: ReportKind) => {
    const contractsRows = dbv.contracts.map((contract) => {
      const client = db.clients.find((item) => item.id === contract.clientId)
      return {
        contract,
        client,
        status: contractDerivedStatus(contract, dbv.installments),
      }
    })

    if (kind === 'clientes') {
      exportCsv(`clientes-${slugDate()}.csv`, [
        ['Nome', 'Documento', 'Telefone', 'E-mail', 'Cidade', 'Status', 'Desde'],
        ...db.clients.map((client) => [client.name, client.document, client.phone, client.email, client.city, client.status, formatDate(client.createdAt.slice(0, 10))]),
      ])
    }

    if (kind === 'contratos') {
      exportCsv(`contratos-${slugDate()}.csv`, [
        ['Cliente', 'Contrato', 'Emprestado', 'Taxa mensal', 'Parcelas', 'Total do contrato', 'Saldo devedor', 'Status'],
        ...contractsRows.map(({ contract, client, status }) => [
          client?.name ?? '',
          contract.id.replace('ct-', 'CT-').toUpperCase(),
          contract.principal.toFixed(2).replace('.', ','),
          `${contract.rate.toString().replace('.', ',')}%`,
          String(contract.installmentsCount),
          contractTotalValue(contract).toFixed(2).replace('.', ','),
          contractOpenValue(contract, dbv.installments).toFixed(2).replace('.', ','),
          contractStatusLabel(status),
        ]),
      ])
    }

    if (kind === 'inadimplencia') {
      exportCsv(`inadimplencia-${slugDate()}.csv`, [
        ['Cliente', 'Contrato', 'Parcela', 'Vencimento', 'Dias em atraso', 'Valor em aberto'],
        ...overdue.map((installment) => {
          const contract = dbv.contracts.find((item) => item.id === installment.contractId)
          const client = contract ? db.clients.find((item) => item.id === contract.clientId) : undefined
          return [
            client?.name ?? '',
            contract?.id.replace('ct-', 'CT-').toUpperCase() ?? '',
            `${installment.number}/${contract?.installmentsCount ?? ''}`,
            installment.dueDate,
            String(daysLate(installment)),
            remainingAmount(installment).toFixed(2).replace('.', ','),
          ]
        }),
      ])
    }

    if (kind === 'recebimentos') {
      exportCsv(`recebimentos-${slugDate()}.csv`, [
        ['Data', 'Cliente', 'Contrato', 'Forma', 'Valor'],
        ...dbv.payments.map((payment) => {
          const client = db.clients.find((item) => item.id === payment.clientId)
          const contract = dbv.contracts.find((item) => item.id === payment.contractId)
          return [payment.date, client?.name ?? '', contract?.id.replace('ct-', 'CT-').toUpperCase() ?? '', payment.method, payment.amount.toFixed(2).replace('.', ',')]
        }),
      ])
    }

    if (kind === 'fluxo') {
      exportCsv(`fluxo-de-caixa-${slugDate()}.csv`, [
        ['Mês', 'Receitas', 'Despesas', 'Resultado'],
        ...cashflow.map((item) => [monthLabel(`${item.key}-01`, 'long'), item.receitas.toFixed(2).replace('.', ','), item.despesas.toFixed(2).replace('.', ','), item.saldo.toFixed(2).replace('.', ',')]),
      ])
    }

    if (kind === 'parcelas') {
      exportCsv(`parcelas-a-vencer-${slugDate()}.csv`, [
        ['Cliente', 'Contrato', 'Parcela', 'Vencimento', 'Valor', 'Em aberto'],
        ...open
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          .map((installment) => {
            const contract = dbv.contracts.find((item) => item.id === installment.contractId)
            const client = contract ? db.clients.find((item) => item.id === contract.clientId) : undefined
            return [
              client?.name ?? '',
              contract?.id.replace('ct-', 'CT-').toUpperCase() ?? '',
              `${installment.number}/${contract?.installmentsCount ?? ''}`,
              installment.dueDate,
              installment.amount.toFixed(2).replace('.', ','),
              remainingAmount(installment).toFixed(2).replace('.', ','),
            ]
          }),
      ])
    }

    push('Relatório exportado em CSV com sucesso.', 'success')
  }

  return (
    <>
      <PageTitle
        eyebrow="Inteligência"
        title="Relatórios"
        subtitle="Extraia os dados da sua operação e tome decisões com base em números confiáveis."
        actions={
          <Button variant="secondary" icon={<Printer size={15} />} onClick={() => window.print()}>
            Imprimir resumo
          </Button>
        }
      />

      <section className="stats-grid">
        <StatCard label="Total a receber" value={brl(totalPortfolio(dbv.contracts, dbv.installments))} icon={<FileText size={18} />} tone="emerald" hint={`${activeContracts.length} contratos ativos`} />
        <StatCard label="Recebido no mês" value={brl(sumBy(monthPayments, (item) => item.amount))} icon={<ReceiptText size={18} />} tone="blue" hint={`${monthPayments.length} lançamentos`} />
        <StatCard label="Inadimplência" value={brl(overduePortfolio(dbv.contracts, dbv.installments))} icon={<AlertTriangle size={18} />} tone="red" hint={`${overdue.length} parcelas em atraso`} />
        <StatCard label="Clientes ativos" value={String(db.clients.filter((item) => item.status === 'ativo').length)} icon={<Users size={18} />} tone="gold" hint="Base da operação" />
      </section>

      <div className="reports-grid">
        {reports.map((report) => {
          const Icon = report.icon
          return (
            <Card key={report.kind} className="report-card">
              <div className="report-card__top">
                <span className={`report-icon report-icon--${report.tone}`}><Icon size={20} /></span>
                <Badge tone={report.tone === 'neutral' ? 'neutral' : report.tone} dot>Disponível</Badge>
              </div>
              <h3>{report.title}</h3>
              <p>{report.description}</p>
              <div className="report-card__metric">
                <div>
                  <strong>{report.metric}</strong>
                  <span>{report.detail}</span>
                </div>
                <Button size="sm" variant="secondary" icon={<Download size={14} />} onClick={() => generate(report.kind)}>
                  CSV
                </Button>
              </div>
            </Card>
          )
        })}
      </div>

      <Card className="report-help">
        <div className="report-help__icon"><FileSpreadsheet size={22} /></div>
        <div>
          <strong>Como usar os relatórios</strong>
          <p>
            Exporte os dados em CSV para abrir no Excel, Google Sheets ou no seu contador. O arquivo inclui todos os registros
            atualizados da operação e respeita a data de hoje.
          </p>
        </div>
        <div className="report-help__badge">
          <ShieldCheck size={15} />
          Dados da sua operação
        </div>
      </Card>

      <Card className="report-print-summary">
        <CardHeading title="Resumo executivo" subtitle="Visão rápida para reuniões e impressão" />
        <div className="report-print-grid">
          <div><span>Contratos ativos</span><strong>{activeContracts.length}</strong></div>
          <div><span>Saldo a receber</span><strong>{brl(totalPortfolio(dbv.contracts, dbv.installments))}</strong></div>
          <div><span>Recebido no mês</span><strong>{brl(sumBy(monthPayments, (item) => item.amount))}</strong></div>
          <div><span>Em atraso</span><strong>{brl(overduePortfolio(dbv.contracts, dbv.installments))}</strong></div>
          <div><span>Despesas do mês</span><strong>{brl(sumBy(db.expenses.filter((item) => isSameMonth(item.date)), (item) => item.amount))}</strong></div>
          <div><span>Saldo do período</span><strong>{brl(cashflow.reduce((total, item) => total + item.saldo, 0))}</strong></div>
        </div>
      </Card>
    </>
  )
}
