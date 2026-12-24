import { useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { Button, Card, CardHeading, PageTitle } from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { buildBackupSheets, exportBackupExcel, exportBackupPdf, type BackupSection } from '../lib/backup'

const CHOICES: { key: BackupSection; label: string; hint: string }[] = [
  { key: 'resumo', label: 'Resumo geral', hint: 'Capital na rua, quanto falta receber, em atraso e já recebido.' },
  { key: 'clientes', label: 'Clientes', hint: 'Nome, contato, documento, cidade e observações.' },
  { key: 'contratos', label: 'Contratos', hint: 'Valores, juros, parcelas, saldo devedor e status.' },
  { key: 'parcelas', label: 'Parcelas', hint: 'Cada parcela com vencimento, valor pago e saldo.' },
  { key: 'recebimentos', label: 'Recebimentos', hint: 'Pagamentos recebidos, com data e forma de pagamento.' },
]

export function Backup() {
  const { db } = useData()
  const { push } = useToast()
  const [selected, setSelected] = useState<Record<BackupSection, boolean>>({
    resumo: true,
    clientes: true,
    contratos: true,
    parcelas: true,
    recebimentos: true,
  })
  const [includeArchived, setIncludeArchived] = useState(true)

  const sections = CHOICES.filter((item) => selected[item.key]).map((item) => item.key)
  const options = { sections, includeArchived }
  const preview = sections.length ? buildBackupSheets(db, options).map((sheet) => `${sheet.name} (${sheet.rows.length})`).join(' · ') : ''

  const handleExcel = () => {
    exportBackupExcel(db, options)
    push('Planilha Excel gerada. Confira a pasta de downloads.', 'success')
  }

  const handlePdf = () => {
    const opened = exportBackupPdf(db, options)
    if (!opened) push('Permita abrir janelas para gerar o PDF.', 'danger')
  }

  return (
    <>
      <PageTitle
        eyebrow="Sistema"
        title="Backup"
        subtitle="Escolha o que quer salvar e gere em Excel ou PDF."
      />

      <Card className="backup-card">
        <CardHeading title="O que você quer salvar?" subtitle="Marque só as partes que precisa." />
        <div className="backup-choices">
          {CHOICES.map((item) => (
            <label key={item.key} className="backup-choice">
              <input
                type="checkbox"
                checked={selected[item.key]}
                onChange={(event) => setSelected({ ...selected, [item.key]: event.target.checked })}
              />
              <span>
                <strong>{item.label}</strong>
                <small>{item.hint}</small>
              </span>
            </label>
          ))}
        </div>
        <label className="backup-choice backup-choice--toggle">
          <input type="checkbox" checked={includeArchived} onChange={(event) => setIncludeArchived(event.target.checked)} />
          <span>
            <strong>Incluir arquivados e lixeira</strong>
            <small>Desmarque para salvar só o que está ativo.</small>
          </span>
        </label>
        <p className="backup-preview">
          {sections.length ? `Será salvo: ${preview}` : 'Marque pelo menos uma parte para gerar o backup.'}
        </p>
      </Card>

      <div className="backup-options">
        <Card className="backup-option">
          <span className="backup-option__icon backup-option__icon--excel"><FileSpreadsheet size={22} /></span>
          <div>
            <h3>Planilha Excel</h3>
            <p>Um arquivo .xlsx com uma aba para cada parte escolhida.</p>
          </div>
          <Button icon={<Download size={16} />} onClick={handleExcel} disabled={!sections.length}>Baixar Excel</Button>
        </Card>

        <Card className="backup-option">
          <span className="backup-option__icon backup-option__icon--pdf"><FileText size={22} /></span>
          <div>
            <h3>Documento PDF</h3>
            <p>Abre a versão para impressão. Na janela, escolha "Salvar como PDF".</p>
          </div>
          <Button variant="secondary" icon={<FileText size={16} />} onClick={handlePdf} disabled={!sections.length}>Gerar PDF</Button>
        </Card>
      </div>
    </>
  )
}
