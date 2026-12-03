export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

function escapeCsv(value: string | number): string {
  const text = String(value ?? '')
  if (text.includes(';') || text.includes('"') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

export function exportCsv(filename: string, rows: Array<Array<string | number>>): void {
  const content = `\uFEFF${rows.map((row) => row.map(escapeCsv).join(';')).join('\r\n')}`
  downloadFile(filename, content, 'text/csv;charset=utf-8;')
}

export function exportJson(filename: string, data: unknown): void {
  downloadFile(filename, JSON.stringify(data, null, 2), 'application/json')
}

export function slugDate(): string {
  return new Date().toISOString().slice(0, 10)
}
