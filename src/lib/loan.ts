import type { Contract, ContractStatus, Frequency, Installment, InstallmentStatus, PaymentMethod } from '../types'
import { addDays, addMonths, diffDays, todayISO } from './dates'
import { round2 } from './format'

export const FREQUENCIES: Array<{ value: Frequency; label: string; days?: number }> = [
  { value: 'diaria', label: 'Diária', days: 1 },
  { value: 'semanal', label: 'Semanal', days: 7 },
  { value: 'quinzenal', label: 'Quinzenal', days: 15 },
  { value: 'personalizado', label: 'Personalizado (dias)' },
  { value: 'mensal', label: 'Mensal' },
]

export const PAYMENT_METHODS: PaymentMethod[] = ['PIX', 'Dinheiro', 'Cartão', 'Transferência', 'Boleto']

export const EXPENSE_CATEGORIES = [
  'Operacional',
  'Marketing',
  'Tecnologia',
  'Pessoal',
  'Impostos',
  'Outros',
]

export function monthsPerInstallment(frequency: Frequency, periodDays?: number): number {
  if (frequency === 'mensal') return 1
  if (frequency === 'personalizado') return Math.max(1, periodDays || 1) / 30
  if (frequency === 'quinzenal') return 0.5
  if (frequency === 'diaria') return 1 / 30
  return 0.25
}

function addBusinessPaymentDays(dateISO: string, periods: number, includeSaturday = true, includeSunday = false): string {
  let cursor = dateISO
  let counted = 0
  while (counted < periods) {
    cursor = addDays(cursor, 1)
    const weekday = new Date(`${cursor}T12:00:00`).getDay()
    if (weekday === 6 && !includeSaturday) continue
    if (weekday === 0 && !includeSunday) continue
    counted += 1
  }
  return cursor
}

export function addFrequency(
  dateISO: string,
  frequency: Frequency,
  periods: number,
  periodDays?: number,
  includeSaturday = true,
  includeSunday = false,
): string {
  if (frequency === 'mensal') return addDays(dateISO, periods * 0) === dateISO ? addMonths(dateISO, periods) : addMonths(dateISO, periods)
  if (frequency === 'personalizado') return addDays(dateISO, periods * Math.max(1, periodDays || 1))
  if (frequency === 'quinzenal') return addDays(dateISO, periods * 15)
  if (frequency === 'diaria') return addBusinessPaymentDays(dateISO, periods, includeSaturday, includeSunday)
  return addDays(dateISO, periods * 7)
}

export function contractTotals(
  principal: number,
  rate: number,
  installmentsCount: number,
  frequency: Frequency,
  periodDays?: number,
  interestMode: 'total' | 'monthly' = 'total',
): { total: number; interest: number; installment: number } {
  // Contratos novos usam taxa fixa total; contratos antigos preservam a taxa mensal original.
  const months = monthsPerInstallment(frequency, periodDays) * installmentsCount
  const interest = round2(principal * (rate / 100) * (interestMode === 'monthly' ? months : 1))
  const rawTotal = round2(principal + interest)
  const installment = round2(rawTotal / Math.max(installmentsCount, 1))
  return { total: rawTotal, interest, installment }
}

export function buildInstallments(
  contract: Pick<
    Contract,
    'id' | 'firstDueDate' | 'frequency' | 'periodDays' | 'installmentsCount' | 'principal' | 'rate' | 'interestMode' | 'includeSaturday' | 'includeSunday'
  >,
): Installment[] {
  const { total, installment } = contractTotals(
    contract.principal,
    contract.rate,
    contract.installmentsCount,
    contract.frequency,
    contract.periodDays,
    contract.interestMode ?? 'monthly',
  )
  return Array.from({ length: contract.installmentsCount }, (_, index) => ({
    id: `${contract.id}-p${index + 1}`,
    contractId: contract.id,
    number: index + 1,
    dueDate: addFrequency(contract.firstDueDate, contract.frequency, index, contract.periodDays, contract.includeSaturday ?? true, contract.includeSunday ?? false),
    amount: index === contract.installmentsCount - 1
      ? round2(total - installment * (contract.installmentsCount - 1))
      : installment,
    paidAmount: 0,
  }))
}

export function remainingAmount(installment: Installment): number {
  return Math.max(0, round2(installment.amount - installment.paidAmount))
}

export function installmentStatus(installment: Installment, today = todayISO()): InstallmentStatus {
  if (remainingAmount(installment) <= 0.009) return 'paga'
  if (installment.dueDate < today) return 'atrasada'
  return 'aberta'
}

export function daysLate(installment: Installment, today = todayISO()): number {
  if (installmentStatus(installment, today) !== 'atrasada') return 0
  return Math.max(0, diffDays(today, installment.dueDate))
}

export function lateCharges(
  installment: Installment,
  contract: Contract,
  today = todayISO(),
): { fine: number; interest: number; total: number } {
  const remaining = remainingAmount(installment)
  const days = daysLate(installment, today)
  if (remaining <= 0 || days <= 0) return { fine: 0, interest: 0, total: remaining }
  const fine = round2(remaining * (contract.finePercent / 100))
  const interest = round2(remaining * (contract.dailyInterest / 100) * days)
  return { fine, interest, total: round2(remaining + fine + interest) }
}

export function contractTotalValue(contract: Contract): number {
  return contractTotals(
    contract.principal,
    contract.rate,
    contract.installmentsCount,
    contract.frequency,
    contract.periodDays,
    contract.interestMode ?? 'monthly',
  ).total
}

export function contractPaidValue(contract: Contract, installments: Installment[]): number {
  return round2(
    installments
      .filter((item) => item.contractId === contract.id)
      .reduce((total, item) => total + item.paidAmount, 0),
  )
}

export function contractOpenValue(contract: Contract, installments: Installment[]): number {
  return round2(
    installments
      .filter((item) => item.contractId === contract.id)
      .reduce((total, item) => total + remainingAmount(item), 0),
  )
}

export function contractProgress(contract: Contract, installments: Installment[]): number {
  const related = installments.filter((item) => item.contractId === contract.id)
  if (!related.length) return 0
  const paid = related.filter((item) => installmentStatus(item) === 'paga').length
  return Math.round((paid / related.length) * 100)
}

export function contractDerivedStatus(
  contract: Contract,
  installments: Installment[],
  today = todayISO(),
): ContractStatus | 'concluido' | 'atrasado' {
  if (contract.status === 'cancelado') return 'cancelado'
  const related = installments.filter((item) => item.contractId === contract.id)
  if (related.length > 0 && related.every((item) => installmentStatus(item, today) === 'paga')) {
    return 'concluido'
  }
  if (related.some((item) => installmentStatus(item, today) === 'atrasada')) return 'atrasado'
  return 'ativo'
}

export function contractStatusLabel(status: string): string {
  if (status === 'concluido') return 'Concluído'
  if (status === 'cancelado') return 'Cancelado'
  if (status === 'atrasado') return 'Em atraso'
  return 'Ativo'
}

export function contractNextDue(
  contract: Contract,
  installments: Installment[],
): Installment | undefined {
  return installments
    .filter((item) => item.contractId === contract.id && remainingAmount(item) > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
}

export function totalPortfolio(contracts: Contract[], installments: Installment[]): number {
  const activeContracts = new Set(contracts.filter((item) => item.status === 'ativo').map((item) => item.id))
  return round2(
    installments
      .filter((item) => activeContracts.has(item.contractId))
      .reduce((total, item) => total + remainingAmount(item), 0),
  )
}

export function overduePortfolio(contracts: Contract[], installments: Installment[], today = todayISO()): number {
  const activeContracts = new Set(contracts.filter((item) => item.status === 'ativo').map((item) => item.id))
  return round2(
    installments
      .filter((item) => activeContracts.has(item.contractId) && installmentStatus(item, today) === 'atrasada')
      .reduce((total, item) => total + remainingAmount(item), 0),
  )
}

export function formatMethod(method: PaymentMethod): string {
  return method
}
