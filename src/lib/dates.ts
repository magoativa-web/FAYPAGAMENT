export type PeriodPreset = 'hoje' | '7d' | '30d' | 'mes' | 'custom'

export function parseDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

export function toISO(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function todayISO(): string {
  return toISO(new Date())
}

export function addDays(iso: string, days: number): string {
  const date = parseDate(iso)
  date.setDate(date.getDate() + days)
  return toISO(date)
}

export function addMonths(iso: string, months: number): string {
  const date = parseDate(iso)
  const originalDay = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + months)
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(originalDay, lastDay))
  return toISO(date)
}

export function startOfMonth(iso = todayISO()): string {
  const date = parseDate(iso)
  return toISO(new Date(date.getFullYear(), date.getMonth(), 1))
}

export function endOfMonth(iso = todayISO()): string {
  const date = parseDate(iso)
  return toISO(new Date(date.getFullYear(), date.getMonth() + 1, 0))
}

export function diffDays(later: string, earlier: string): number {
  const a = parseDate(later).getTime()
  const b = parseDate(earlier).getTime()
  return Math.round((a - b) / 86_400_000)
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

export function monthLabel(iso: string, style: 'short' | 'long' = 'short'): string {
  const date = parseDate(iso.length === 7 ? `${iso}-01` : iso)
  const text = new Intl.DateTimeFormat('pt-BR', {
    month: style === 'short' ? 'short' : 'long',
    ...(style === 'long' ? { year: 'numeric' } : {}),
  }).format(date)
  return text.replace('.', '').replace(/^./, (char) => char.toUpperCase())
}

export function monthRange(iso: string): { from: string; to: string } {
  return { from: startOfMonth(iso), to: endOfMonth(iso) }
}

export function formatDate(iso: string, style: 'numeric' | 'short' | 'long' | 'full' = 'numeric'): string {
  const date = parseDate(iso)
  if (style === 'numeric') {
    return new Intl.DateTimeFormat('pt-BR').format(date)
  }
  if (style === 'short') {
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
      .format(date)
      .replace('.', '')
  }
  if (style === 'long') {
    return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
  }
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(date)
}

export function relativeDay(iso: string, today = todayISO()): string {
  const delta = diffDays(iso, today)
  if (delta === 0) return 'Hoje'
  if (delta === 1) return 'Amanhã'
  if (delta === -1) return 'Ontem'
  if (delta < 0) return `${Math.abs(delta)} dias atrás`
  if (delta <= 7) return `Em ${delta} dias`
  return formatDate(iso, 'short')
}

export function dueDescription(dueDate: string, today = todayISO()): string {
  const delta = diffDays(dueDate, today)
  if (delta === 0) return 'Vence hoje'
  if (delta < 0) return `${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'dia' : 'dias'} em atraso`
  if (delta === 1) return 'Vence amanhã'
  return `Vence em ${delta} dias`
}

export function isSameMonth(dateISO: string, monthISO = todayISO()): boolean {
  return monthKey(dateISO) === monthKey(monthISO)
}

export function presetRange(
  period: PeriodPreset,
  customFrom?: string,
  customTo?: string,
): { from: string; to: string } {
  const today = todayISO()
  switch (period) {
    case 'hoje':
      return { from: today, to: today }
    case '7d':
      return { from: addDays(today, -6), to: today }
    case '30d':
      return { from: addDays(today, -29), to: today }
    case 'mes':
      return { from: startOfMonth(today), to: today }
    case 'custom':
      return { from: customFrom || startOfMonth(today), to: customTo || today }
    default:
      return { from: startOfMonth(today), to: today }
  }
}

export function previousRange(range: { from: string; to: string }): { from: string; to: string } {
  const length = diffDays(range.to, range.from)
  return { from: addDays(range.from, -(length + 1)), to: addDays(range.from, -1) }
}

export function isWithin(dateISO: string, from: string, to: string): boolean {
  return dateISO >= from && dateISO <= to
}

export function lastMonths(count: number, reference = todayISO()): string[] {
  const result: string[] = []
  for (let index = count - 1; index >= 0; index -= 1) {
    result.push(startOfMonth(addMonths(reference, -index)))
  }
  return result
}

export function timestampNow(): string {
  return new Date().toISOString()
}

export function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString()
}

export function daysAgoTimestamp(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString()
}

export function formatInputDate(iso: string): string {
  return iso
}
