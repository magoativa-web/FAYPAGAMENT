import { useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { Button, Card, PageTitle } from '../components/ui'
import { Modal } from '../components/Modal'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { buildBackupSheets, exportBackupExcel, exportBackupPdf, type BackupSection } from '../lib/backup'

type Format = 'excel' | 'pdf'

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
  const [format, setFormat] = useState<Format | null>(null)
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
  const preview = sections.length
    ? buildBackupSheets(db, options).map((sheet) => `${sheet.name} (${sheet.rows.length})`).join(' · ')
    : ''

  const generate = () => {
    if (!format || !sections.length) return
    if (format === 'excel') {
      exportBackupExcel(db, options)
      push('Planilha Excel gerada. Confira a pasta de downloads.', 'success')
      setFormat(null)
    } else {
      const opened = exportBackupPdf(db, options)
      if (!opened) {
        push('Permita abrir janelas para gerar o PDF.', 'danger')
        return
      }
      setFormat(null)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Sistema"
        title="Backup"
        subtitle="Baixe uma cópia dos seus dados em Excel ou PDF."
      />

      <div className="backup-options">
        <Card className="backup-option">
          <span className="backup-option__icon backup-option__icon--excel"><FileSpreadsheet size={22} /></span>
          <div>
            <h3>Planilha Excel</h3>
            <p>Um arquivo .xlsx com uma aba para cada parte escolhida.</p>
          </div>
          <Button className="backup-option__button" icon={<Download size={16} />} onClick={() => setFormat('excel')}>Baixar Excel</Button>
        </Card>

        <Card className="backup-option">
          <span className="backup-option__icon backup-option__icon--pdf"><FileText size={22} /></span>
          <div>
            <h3>Documento PDF</h3>
            <p>Abre a versão para impressão. Na janela, escolha "Salvar como PDF".</p>
          </div>
          <Button className="backup-option__button" icon={<Download size={16} />} onClick={() => setFormat('pdf')}>Baixar PDF</Button>
        </Card>
      </div>

      <Modal
        open={format !== null}
        onClose={() => setFormat(null)}
        title={format === 'excel' ? 'O que incluir na planilha?' : 'O que incluir no PDF?'}
        description="Marque só as partes que precisa."
        icon={format === 'excel' ? <FileSpreadsheet size={18} /> : <FileText size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormat(null)}>Cancelar</Button>
            <Button icon={<Download size={16} />} onClick={generate} disabled={!sections.length}>
              {format === 'excel' ? 'Baixar Excel' : 'Baixar PDF'}
            </Button>
          </>
        }
      >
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
            <small>Desmarque para incluir só o que está ativo.</small>
          </span>
        </label>
        <p className="backup-preview">
          {sections.length ? `Será incluído: ${preview}` : 'Marque pelo menos uma parte.'}
        </p>
      </Modal>
    </>
  )
}
