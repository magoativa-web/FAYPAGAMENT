import type { Contract, Installment, Payment } from '../types'
import { contractTotalValue, lateCharges } from './loan'
import { brl } from './format'
import { formatDate, todayISO } from './dates'
import { remainingAmount } from './loan'

export type TemplateKey = 'reminder' | 'dueToday' | 'overdue' | 'negotiation' | 'welcome' | 'receipt'

export function templateVariables(
  clientName: string,
  contract: Contract,
  installment: Installment,
  companyName: string,
  today = todayISO(),
  pixKey = '',
): Record<string, string> {
  const charges = lateCharges(installment, contract, today)
  return {
    cliente: clientName.split(' ')[0] ?? clientName,
    cliente_completo: clientName,
    empresa: companyName,
    chave_pix: pixKey,
    valor: brl(charges.total),
    valor_original: brl(installment.amount),
    valor_emprestado: brl(contract.principal),
    valor_contratado: brl(contract.principal),
    valor_total: brl(contractTotalValue(contract)),
    valor_parcela: brl(installment.amount),
    juros: String(contract.rate),
    modo_juros: contract.interestMode === 'total' ? 'total' : 'ao mês',
    quantidade_parcelas: String(contract.installmentsCount),
    total_parcelas: String(contract.installmentsCount),
    prazo: `${contract.installmentsCount} parcelas`,
    frequencia: contract.frequency,
    multa: String(contract.finePercent),
    juros_mora: String(contract.dailyInterest),
    valor_pendente: brl(remainingAmount(installment)),
    parcela: `${installment.number}/${contract.installmentsCount}`,
    contrato: contract.id.replace('ct-', 'CT-').toUpperCase(),
    vencimento: formatDate(installment.dueDate, 'numeric'),
    dias: String(Math.max(0, Math.round((Date.parse(installment.dueDate) - Date.parse(today)) / 86_400_000))),
    dias_atraso: String(Math.max(0, Math.round((Date.parse(today) - Date.parse(installment.dueDate)) / 86_400_000))),
  }
}

export function fillTemplate(template: string, variables: Record<string, string>): string {
  const optionalTokens = ['empresa', 'chave_pix']
  const withoutEmptyOptionalLines = template
    .split('\n')
    .filter((line) => optionalTokens.every((key) => variables[key]?.trim() || !line.includes(`{${key}}`)))
    .join('\n')
  return withoutEmptyOptionalLines
    .replace(/\{(\w+)\}/g, (_, key: string) => variables[key] ?? `{${key}}`)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function greetingForHour(hour = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) return 'bom dia'
  if (hour >= 12 && hour < 18) return 'boa tarde'
  return 'boa noite'
}

/** Variáveis consolidadas para mensagens de cobrança por contrato. */
export function collectionSummaryVariables(
  clientName: string,
  contract: Contract,
  installments: Installment[],
  payments: Payment[],
  companyName: string,
  referenceDate = todayISO(),
  receivedAmount = 0,
  pixKey = '',
): Record<string, string> {
  const related = installments
    .filter((item) => item.contractId === contract.id)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number)
  const pending = related.filter((item) => item.dueDate <= referenceDate && remainingAmount(item) > 0.009)
  const paidCount = related.filter((item) => remainingAmount(item) <= 0.009).length
  const pendingValue = pending.reduce((sum, item) => sum + remainingAmount(item), 0)
  const detail = pending.map((item) =>
    `• Parcela ${item.number}: ${brl(remainingAmount(item))} (vencimento ${formatDate(item.dueDate, 'numeric')})`,
  ).join('\\n')
  const paidToday = payments
    .filter((item) => item.contractId === contract.id && item.date === referenceDate)
    .reduce((sum, item) => sum + item.amount, 0)
  const next = related.find((item) => remainingAmount(item) > 0.009)
  return {
    cliente: clientName.split(' ')[0] ?? clientName,
    cliente_completo: clientName,
    saudacao: greetingForHour(),
    empresa: companyName,
    chave_pix: pixKey,
    contrato: contract.id.replace('ct-', 'CT-').toUpperCase(),
    valorParcela: brl(next?.amount ?? 0),
    valor: brl(next ? remainingAmount(next) : 0),
    valor_original: brl(next?.amount ?? 0),
    valor_parcela: brl(next?.amount ?? 0),
    parcela: next ? `${next.number}/${contract.installmentsCount}` : '',
    dias: next ? String(Math.max(0, Math.round((Date.parse(next.dueDate) - Date.parse(referenceDate)) / 86_400_000))) : '0',
    dias_atraso: next ? String(Math.max(0, Math.round((Date.parse(referenceDate) - Date.parse(next.dueDate)) / 86_400_000))) : '0',
    vencimento: next ? formatDate(next.dueDate, 'numeric') : '',
    parcelasPendentes: String(pending.length),
    parcelasPagas: String(paidCount),
    totalParcelas: String(contract.installmentsCount),
    valorPendente: brl(pendingValue),
    detalheParcelas: detail || 'Nenhuma parcela vencida pendente.',
    valorRecebido: brl(receivedAmount || paidToday),
    valor_recebido: brl(receivedAmount || paidToday),
    valor_emprestado: brl(contract.principal),
    valor_contratado: brl(contract.principal),
    valor_total: brl(contractTotalValue(contract)),
    juros: String(contract.rate),
    modo_juros: contract.interestMode === 'total' ? 'total' : 'ao mês',
    quantidade_parcelas: String(contract.installmentsCount),
    total_parcelas: String(contract.installmentsCount),
    prazo: `${contract.installmentsCount} parcelas`,
    frequencia: contract.frequency,
    multa: String(contract.finePercent),
    juros_mora: String(contract.dailyInterest),
    valor_pendente: brl(pendingValue),
    parcelas_pagas: String(paidCount),
  }
}
