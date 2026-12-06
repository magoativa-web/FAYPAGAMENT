import { useMemo, useState, type ReactNode } from 'react'
import { ImagePlus, MessageSquare, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { Badge, Button, Card, CardHeading, Field, Input, PageTitle, Textarea } from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import type { CustomMessage } from '../types'

const emptyMessage: CustomMessage = { id: '', title: '', text: '' }

export function MensagensPage(): ReactNode {
  const { db, updateSettings } = useData()
  const { push } = useToast()
  const messages = db.settings.customMessages ?? []
  const [draft, setDraft] = useState<CustomMessage>(emptyMessage)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const selected = useMemo(() => messages.find((item) => item.id === draft.id), [messages, draft.id])

  const startNew = () => { setDraft({ ...emptyMessage }); setEditing(true) }
  const edit = (message: CustomMessage) => { setDraft({ ...message }); setEditing(true) }
  const save = () => {
    if (!draft.title.trim() || !draft.text.trim()) { push('Informe o nome e o texto da mensagem.', 'danger'); return }
    const next = draft.id ? messages.map((item) => item.id === draft.id ? draft : item) : [...messages, { ...draft, id: crypto.randomUUID() }]
    updateSettings({ customMessages: next })
    setEditing(false)
    setDraft(emptyMessage)
    push('Mensagem salva.', 'success')
  }
  const remove = (id: string) => {
    if (!window.confirm('Excluir esta mensagem? As automações que a utilizam precisarão de outra mensagem.')) return
    updateSettings({ customMessages: messages.filter((item) => item.id !== id) })
    push('Mensagem excluída.', 'info')
  }
  const upload = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { push('Selecione um arquivo de imagem.', 'danger'); return }
    if (file.size > 1500000) { push('A imagem deve ter no máximo 1,5 MB.', 'danger'); return }
    setBusy(true)
    const reader = new FileReader()
    reader.onload = () => { setDraft((current) => ({ ...current, image: String(reader.result), imageName: file.name })); setBusy(false) }
    reader.onerror = () => { push('Não foi possível carregar a imagem.', 'danger'); setBusy(false) }
    reader.readAsDataURL(file)
  }

  return <>
    <PageTitle eyebrow="WhatsApp" title="Mensagens" subtitle="Crie seus próprios modelos, personalize o texto e anexe uma imagem quando quiser." actions={<Button icon={<Plus size={16} />} onClick={startNew}>Nova mensagem</Button>} />
    <Card>
      <CardHeading title="Seus modelos" subtitle={`${messages.length} mensagens disponíveis para usar nas automações.`} />
      <div className="message-library">
        {messages.map((message) => <article key={message.id} className="message-library__item">
          <div className="message-library__head"><div><strong>{message.title}</strong><Badge tone="neutral">{message.image ? 'Com imagem' : 'Somente texto'}</Badge></div>
            <div className="message-library__actions"><Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => edit(message)}>Editar</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(message.id)}>Excluir</Button></div>
          </div>
          <p>{message.text}</p>
          {message.image ? <img src={message.image} alt={message.imageName || 'Imagem anexada à mensagem'} className="message-library__image" /> : null}
        </article>)}
        {messages.length === 0 ? <p>Nenhuma mensagem cadastrada. Crie seu primeiro modelo.</p> : null}
      </div>
    </Card>
    {editing ? <Card className="settings-card-gap">
      <CardHeading title={selected ? 'Editar mensagem' : 'Criar mensagem'} subtitle="Você pode usar variáveis que serão preenchidas com os dados da cobrança." />
      <div className="form-grid">
        <Field label="Nome do modelo"><Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Ex.: Lembrete de pagamento" /></Field>
        <Field label="Texto da mensagem"><Textarea rows={7} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} placeholder="Escreva a mensagem que será enviada..." /></Field>
        <div className="template-vars">{['{cliente}', '{valor}', '{vencimento}', '{parcela}', '{contrato}', '{empresa}'].map((variable) => <button key={variable} type="button" onClick={() => setDraft((current) => ({ ...current, text: current.text + variable }))}>{variable}</button>)}</div>
        <Field label="Imagem (opcional)" hint="PNG, JPG ou WEBP. Tamanho máximo de 1,5 MB.">
          <label className="btn btn--secondary btn--sm" style={{ display: 'inline-flex', width: 'fit-content', cursor: 'pointer' }}><ImagePlus size={15} /> Anexar imagem<input type="file" accept="image/*" hidden onChange={(event) => upload(event.target.files?.[0])} /></label>
        </Field>
        {draft.image ? <div><img src={draft.image} alt="Prévia da imagem anexada" className="message-library__image" /><Button size="sm" variant="ghost" onClick={() => setDraft(({ image, imageName, ...rest }) => rest)}>Remover imagem</Button></div> : null}
      </div>
      <div className="form-actions"><Button icon={<Save size={15} />} disabled={busy} onClick={save}>Salvar mensagem</Button><Button variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button></div>
    </Card> : null}
    <Card className="settings-card-gap"><CardHeading title="Variáveis disponíveis" subtitle="Elas serão substituídas pelos dados do cliente e da parcela no momento do envio." />
      <p><strong>{'{cliente}'}</strong> nome do cliente · <strong>{'{valor}'}</strong> valor · <strong>{'{vencimento}'}</strong> data de vencimento · <strong>{'{parcela}'}</strong> número da parcela · <strong>{'{contrato}'}</strong> contrato · <strong>{'{empresa}'}</strong> nome da empresa.</p>
    </Card>
  </>
}
