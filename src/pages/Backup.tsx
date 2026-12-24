import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { Button, Card, CardHeading, PageTitle } from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { exportBackupExcel, exportBackupPdf } from '../lib/backup'

export function Backup() {
  const { db } = useData()
  const { push } = useToast()

  const counts = [
    { label: 'Clientes', value: db.clients.length },
    { label: 'Contratos', value: db.contracts.length },
    { label: 'Parcelas', value: db.installments.length },
    { label: 'Recebimentos', value: db.payments.length },
  ]

  const handleExcel = () => {
    exportBackupExcel(db)
    push('Planilha Excel gerada. Confira a pasta de downloads.', 'success')
  }

  const handlePdf = () => {
    const opened = exportBackupPdf(db)
    if (!opened) push('Permita abrir janelas para gerar o PDF.', 'danger')
  }

  return (
    <>
      <PageTitle
        eyebrow="Sistema"
        title="Backup"
        subtitle="Salve uma cópia completa dos seus dados em Excel ou PDF."
      />

      <Card className="backup-card">
        <CardHeading title="O que será salvo" subtitle="Todos os registros, inclusive arquivados e da lixeira, com a coluna Situação." />
        <div className="backup-counts">
          {counts.map((item) => (
            <div key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}
        </div>
      </Card>

      <div className="backup-options">
        <Card className="backup-option">
          <span className="backup-option__icon backup-option__icon--excel"><FileSpreadsheet size={22} /></span>
          <div>
            <h3>Planilha Excel</h3>
            <p>Um arquivo .xlsx com abas separadas: Clientes, Contratos, Parcelas e Recebimentos.</p>
          </div>
          <Button icon={<Download size={16} />} onClick={handleExcel}>Baixar Excel</Button>
        </Card>

        <Card className="backup-option">
          <span className="backup-option__icon backup-option__icon--pdf"><FileText size={22} /></span>
          <div>
            <h3>Documento PDF</h3>
            <p>Abre a versão para impressão. Na janela, escolha "Salvar como PDF".</p>
          </div>
          <Button variant="secondary" icon={<FileText size={16} />} onClick={handlePdf}>Gerar PDF</Button>
        </Card>
      </div>
    </>
  )
}
