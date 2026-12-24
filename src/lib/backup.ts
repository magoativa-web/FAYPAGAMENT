import * as XLSX from 'xlsx'
import type { Db } from '../types'
import { formatDate, todayISO } from './dates'
import { contractDerivedStatus, contractStatusLabel, installmentStatus, overduePortfolio, remainingAmount, totalPortfolio } from './loan'
import { visibleDb } from './visibleDb'

export interface BackupSheet {
  name: string
  headers: string[]
  rows: (string | number)[][]
}

type Situable = { archivedAt?: string | null; deletedAt?: string | null }

/** Situação do registro: nada fica de fora do backup, então cada linha diz onde estava. */
function situacao(item: Situable): string {
  if (item.deletedAt) return 'Lixeira'
  if (item.archivedAt) return 'Arquivado'
  return 'Ativo'
}

const INSTALLMENT_LABEL: Record<string, string> = { paga: 'Paga', atrasada: 'Atrasada', aberta: 'Em aberto' }
const DATE_ONLY = (iso: string) => formatDate(iso.slice(0, 10), 'numeric')

export type BackupSection = 'resumo' | 'clientes' | 'contratos' | 'parcelas' | 'recebimentos'

export interface BackupOptions {
  sections: BackupSection[]
  includeArchived: boolean
}

/** Capital principal ainda na rua: parte do principal proporcional ao saldo em aberto de cada contrato ativo. */
function capitalNaRuaOf(db: Db): number {
  return db.contracts
    .filter((contract) => contract.status === 'ativo')
    .reduce((total, contract) => {
      const installments = db.installments.filter((item) => item.contractId === contract.id)
      const receivable = installments.reduce((sum, item) => sum + item.amount, 0)
      const outstanding = installments.reduce((sum, item) => sum + remainingAmount(item), 0)
      if (receivable <= 0 || outstanding <= 0) return total
      return total + contract.principal * Math.min(1, outstanding / receivable)
    }, 0)
}

/** Resumo da carteira ativa (sem arquivados e lixeira), no mesmo cálculo da Dashboard. */
function buildResumo(db: Db): BackupSheet {
  const active = visibleDb(db)
  const total = totalPortfolio(active.contracts, active.installments)
  const overdue = overduePortfolio(active.contracts, active.installments)
  const received = active.payments.reduce((sum, item) => sum + item.amount, 0)
  const round = (value: number) => Math.round(value * 100) / 100
  return {
    name: 'Resumo',
    headers: ['Indicador', 'Valor'],
    rows: [
      ['Data do backup', formatDate(todayISO(), 'numeric')],
      ['Clientes ativos', active.clients.filter((client) => client.status === 'ativo').length],
      ['Contratos ativos', active.contracts.filter((contract) => contract.status === 'ativo').length],
      ['Capital na rua (principal ainda não recebido)', round(capitalNaRuaOf(active))],
      ['Quanto falta receber (total em aberto)', round(total)],
      ['Em atraso', round(overdue)],
      ['A receber no prazo', round(total - overdue)],
      ['Já recebido (total de recebimentos)', round(received)],
    ],
  }
}

/** Monta as abas escolhidas. Sem arquivados e lixeira quando includeArchived for falso. */
export function buildBackupSheets(db: Db, options: BackupOptions): BackupSheet[] {
  const source = options.includeArchived ? db : visibleDb(db)
  const sheets: BackupSheet[] = []
  if (options.sections.includes('resumo')) sheets.push(buildResumo(db))
  const built = buildDetailSheets(source)
  for (const key of ['clientes', 'contratos', 'parcelas', 'recebimentos'] as const) {
    if (options.sections.includes(key)) sheets.push(built[key])
  }
  return sheets
}

function buildDetailSheets(db: Db): Record<'clientes' | 'contratos' | 'parcelas' | 'recebimentos', BackupSheet> {
  const clientById = new Map(db.clients.map((client) => [client.id, client]))
  const contractById = new Map(db.contracts.map((contract) => [contract.id, contract]))

  const clientes: BackupSheet = {
    name: 'Clientes',
    headers: ['Nome', 'CPF/Documento', 'Telefone', 'E-mail', 'Cidade/UF', 'Endereço', 'Observações', 'Situação', 'Cadastrado em'],
    rows: db.clients.map((client) => [
      client.name,
      client.document,
      client.phone,
      client.email,
      client.city,
      client.address ?? '',
      client.notes,
      situacao(client),
      DATE_ONLY(client.createdAt),
    ]),
  }

  const contratos: BackupSheet = {
    name: 'Contratos',
    headers: [
      'Código', 'Cliente', 'Valor emprestado', 'Juros (%)', 'Modo de juros', 'Nº de parcelas', 'Frequência',
      '1º vencimento', 'Multa (%)', 'Juros de mora (% ao dia)', 'Status', 'Saldo devedor', 'Situação', 'Criado em',
    ],
    rows: db.contracts.map((contract) => {
      const installments = db.installments.filter((item) => item.contractId === contract.id)
      const balance = installments.reduce((total, item) => total + remainingAmount(item), 0)
      return [
        contract.id,
        clientById.get(contract.clientId)?.name ?? '',
        contract.principal,
        contract.rate,
        contract.interestMode === 'monthly' ? 'Mensal' : 'Total',
        contract.installmentsCount,
        contract.frequency,
        DATE_ONLY(contract.firstDueDate),
        contract.finePercent,
        contract.dailyInterest,
        contractStatusLabel(contractDerivedStatus(contract, db.installments)),
        Math.round(balance * 100) / 100,
        situacao(contract),
        DATE_ONLY(contract.createdAt),
      ]
    }),
  }

  const parcelas: BackupSheet = {
    name: 'Parcelas',
    headers: ['Contrato', 'Cliente', 'Nº da parcela', 'Vencimento', 'Valor', 'Já pago', 'Saldo', 'Status', 'Situação do contrato'],
    rows: db.installments.map((item) => {
      const contract = contractById.get(item.contractId)
      return [
        item.contractId,
        clientById.get(contract?.clientId ?? '')?.name ?? '',
        item.number,
        DATE_ONLY(item.dueDate),
        item.amount,
        item.paidAmount,
        Math.round(remainingAmount(item) * 100) / 100,
        INSTALLMENT_LABEL[installmentStatus(item)] ?? '',
        contract ? situacao(contract) : '',
      ]
    }),
  }

  const installmentById = new Map(db.installments.map((item) => [item.id, item]))
  const recebimentos: BackupSheet = {
    name: 'Recebimentos',
    headers: ['Data', 'Cliente', 'Contrato', 'Nº da parcela', 'Valor recebido', 'Forma de pagamento', 'Tipo', 'Observação'],
    rows: db.payments.map((payment) => [
      DATE_ONLY(payment.date),
      clientById.get(payment.clientId)?.name ?? '',
      payment.contractId,
      installmentById.get(payment.installmentId)?.number ?? '',
      payment.amount,
      payment.method,
      payment.interestOnly ? 'Somente juros' : 'Pagamento',
      payment.note ?? '',
    ]),
  }

  return { clientes, contratos, parcelas, recebimentos }
}

export function exportBackupExcel(db: Db, options: BackupOptions): void {
  const workbook = XLSX.utils.book_new()
  for (const sheet of buildBackupSheets(db, options)) {
    const worksheet = XLSX.utils.aoa_to_sheet([sheet.headers, ...sheet.rows])
    worksheet['!cols'] = sheet.headers.map((header) => ({ wch: Math.min(40, Math.max(12, header.length + 4)) }))
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name)
  }
  XLSX.writeFile(workbook, `faypagament-backup-${todayISO()}.xlsx`)
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function formatCell(value: string | number): string {
  if (typeof value === 'number') return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return escapeHtml(String(value ?? ''))
}

/** Abre a versão para impressão; na janela, "Salvar como PDF" gera o arquivo. Retorna false se o navegador bloquear. */
export function exportBackupPdf(db: Db, options: BackupOptions): boolean {
  const win = window.open('', '_blank')
  if (!win) return false
  const sections = buildBackupSheets(db, options)
    .map((sheet) => `
      <section>
        <h2>${escapeHtml(sheet.name)} <span>${sheet.rows.length} registro(s)</span></h2>
        <table>
          <thead><tr>${sheet.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead>
          <tbody>${sheet.rows.map((row) => `<tr>${row.map((cell) => `<td>${formatCell(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </section>`)
    .join('')
  const company = escapeHtml(db.settings.companyName || 'FayPagament')
  win.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Backup ${company} ${todayISO()}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 10px; }
  header { border-bottom: 2px solid #047857; margin-bottom: 14px; padding-bottom: 8px; }
  header h1 { font-size: 18px; margin: 0; }
  header p { margin: 3px 0 0; color: #555; }
  section { margin-bottom: 18px; }
  h2 { font-size: 13px; margin: 14px 0 6px; color: #065f46; }
  h2 span { font-size: 10px; color: #666; font-weight: normal; margin-left: 6px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { background: #e7f5ef; text-align: left; font-size: 9px; padding: 5px 4px; border-bottom: 1px solid #9bd3bd; }
  td { padding: 4px; border-bottom: 1px solid #e5e5e5; vertical-align: top; }
  tr { page-break-inside: avoid; }
</style></head><body>
<header><h1>${company} · Backup</h1><p>Gerado em ${formatDate(todayISO(), 'long')}.</p></header>
${sections}
<script>window.onload = function () { setTimeout(function () { window.print() }, 200) }</script>
</body></html>`)
  win.document.close()
  return true
}
