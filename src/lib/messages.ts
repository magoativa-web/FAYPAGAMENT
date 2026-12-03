import type { Contract, Installment } from '../types'
import { lateCharges } from './loan'
import { brl } from './format'
import { formatDate, todayISO } from './dates'

export type TemplateKey = 'reminder' | 'dueToday' | 'overdue' | 'negotiation' | 'welcome' | 'receipt'

export function templateVariables(
  clientName: string,
  contract: Contract,
  installment: Installment,
  companyName: string,
  today = todayISO(),
): Record<string, string> {
  const charges = lateCharges(installment, contract, today)
  return {
    cliente: clientName.split(' ')[0] ?? clientName,
    cliente_completo: clientName,
    empresa: companyName,
    valor: brl(charges.total),
    valor_original: brl(installment.amount),
    parcela: `${installment.number}/${contract.installmentsCount}`,
    contrato: contract.id.replace('ct-', 'CT-').toUpperCase(),
    vencimento: formatDate(installment.dueDate, 'numeric'),
    dias_atraso: String(Math.max(0, Math.round((Date.parse(today) - Date.parse(installment.dueDate)) / 86_400_000))),
  }
}

export function fillTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => variables[key] ?? `{${key}}`)
}
