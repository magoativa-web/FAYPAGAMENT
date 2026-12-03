export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function brl(value: number, decimals = 2): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0)
}

export function compactBrl(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `R$ ${(value / 1_000_000).toFixed(1).replace('.', ',')} mi`
  if (abs >= 1_000) return `R$ ${(value / 1_000).toFixed(1).replace('.', ',')} mil`
  return brl(value, 0)
}

export function numberBr(value: number, decimals = 0): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

export function pct(value: number, decimals = 1): string {
  return `${numberBr(value, decimals)}%`
}

export function initials(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!clean) return '?'
  const parts = clean.split(' ')
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '')
}

export function whatsappNumber(phone: string): string {
  const digits = onlyDigits(phone)
  if (!digits) return ''
  if (digits.startsWith('55')) return digits
  if (digits.length === 10 || digits.length === 11) return `55${digits}`
  return digits
}

export function whatsappLink(phone: string, message: string): string {
  const number = whatsappNumber(phone)
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

export function formatPhone(value: string): string {
  const digits = onlyDigits(value).slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

export function formatDocument(value: string): string {
  const digits = onlyDigits(value)
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return digits
    .slice(0, 14)
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

export function frequencyLabel(frequency: string, periodDays?: number): string {
  if (frequency === 'mensal') return 'Mensal'
  if (frequency === 'quinzenal') return 'Quinzenal'
  if (frequency === 'semanal') return 'Semanal'
  if (frequency === 'diaria') return 'Diária'
  if (frequency === 'personalizado') {
    return periodDays ? `A cada ${periodDays} dias` : 'Personalizada'
  }
  return frequency
}

export function periodLabel(frequency: string): string {
  if (frequency === 'mensal') return 'mês'
  if (frequency === 'quinzenal') return 'quinzena'
  return 'semana'
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function truncate(value: string, max = 64): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}
