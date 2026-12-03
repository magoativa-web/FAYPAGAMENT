import type { Db, Expense, Installment, Payment } from '../types'
import { installmentStatus, remainingAmount } from './loan'
import { lastMonths, monthKey, monthLabel, todayISO } from './dates'
import { round2 } from './format'

export interface MonthlyFlowPoint {
  key: string
  label: string
  receitas: number
  despesas: number
  saldo: number
}

export function monthlyFlow(payments: Payment[], expenses: Expense[], count = 6): MonthlyFlowPoint[] {
  return lastMonths(count).map((monthISO) => {
    const key = monthKey(monthISO)
    const receitas = round2(
      payments
        .filter((item) => item.date.startsWith(key))
        .reduce((total, item) => total + item.amount, 0),
    )
    const despesas = round2(
      expenses
        .filter((item) => item.date.startsWith(key))
        .reduce((total, item) => total + item.amount, 0),
    )
    return {
      key,
      label: monthLabel(monthISO, 'short'),
      receitas,
      despesas,
      saldo: round2(receitas - despesas),
    }
  })
}

export function sumBy<T>(items: T[], selector: (item: T) => number): number {
  return round2(items.reduce((total, item) => total + selector(item), 0))
}

export function methodBreakdown(payments: Payment[]): Array<{ label: string; value: number; share: number }> {
  const total = sumBy(payments, (item) => item.amount)
  const grouped = new Map<string, number>()
  for (const payment of payments) {
    grouped.set(payment.method, (grouped.get(payment.method) ?? 0) + payment.amount)
  }
  return [...grouped.entries()]
    .map(([label, value]) => ({
      label,
      value: round2(value),
      share: total > 0 ? Math.round((value / total) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value)
}

export function expenseBreakdown(expenses: Expense[]): Array<{ label: string; value: number; share: number }> {
  const total = sumBy(expenses, (item) => item.amount)
  const grouped = new Map<string, number>()
  for (const expense of expenses) {
    grouped.set(expense.category, (grouped.get(expense.category) ?? 0) + expense.amount)
  }
  return [...grouped.entries()]
    .map(([label, value]) => ({
      label,
      value: round2(value),
      share: total > 0 ? Math.round((value / total) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value)
}

export function portfolioComposition(
  db: Db,
  today = todayISO(),
): { paid: number; open: number; overdue: number; total: number } {
  const active = new Set(db.contracts.filter((item) => item.status === 'ativo').map((item) => item.id))
  const items = db.installments.filter((item) => active.has(item.contractId))
  const paid = sumBy(items, (item) => Math.min(item.paidAmount, item.amount))
  const open = sumBy(
    items.filter((item) => installmentStatus(item, today) === 'aberta'),
    (item) => remainingAmount(item),
  )
  const overdue = sumBy(
    items.filter((item) => installmentStatus(item, today) === 'atrasada'),
    (item) => remainingAmount(item),
  )
  return { paid, open, overdue, total: round2(paid + open + overdue) }
}

export function dueThisWeek(installments: Installment[], today = todayISO()): number {
  const limit = new Date(Date.parse(today) + 7 * 86_400_000).toISOString().slice(0, 10)
  return installments.filter(
    (item) =>
      remainingAmount(item) > 0 && item.dueDate >= today && item.dueDate <= limit,
  ).length
}
