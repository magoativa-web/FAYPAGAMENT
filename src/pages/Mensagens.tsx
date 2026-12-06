import { useState, type ReactNode } from 'react'
import { ImagePlus, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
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

  const startNew = () => { setDraft({ ...emptyMessage }); setEditing(true) }
  const edit = (message: CustomMessage) => { setDraft({ ...message }); setEditing(true) }
  const close = () => { setEditing(false); setDraft(emptyMessage) }
  const save = () => {
    if (!draft.title.trim() || !draft.text.trim()) { push('Informe o nome e o texto da mensagem.', 'danger'); return }
    const next = draft.id ? messages.map((item) => item.id === draft.id ? draft : item) : [...messages, { ...draft, id: crypto.randomUUID() }]
    updateSettings({ customMessages: next }); close(); push('Mensagem salva.', 'success')
  }
  const remove = (id: string) => {
    if (!window.confirm('Excluir esta mensagem? As automações que a utilizam precisarão de outra mensagem.')) return
    updateSettings({ customMessages: messages.filter((item) => item.id !== id) }); push('Mensagem excluída.', 'info')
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
    <PageTitle eyebrow="WhatsApp" title="Mensagens" subtitle="Crie modelos personalizados, organize seus textos e anexe imagens." actions={<Button icon={<Plus size={16} />} onClick={startNew}>Nova mensagem</Button>} />
    <Card>
      <CardHeading title="Biblioteca de mensagens" subtitle={`${messages.length} modelos disponíveis para suas automações.`} />
      <div className="message-cards">
        {messages.map((message) => <article key={message.id} className="message-card">
          {message.image ? <img src={message.image} alt={message.imageName || 'Imagem da mensagem'} className="message-card__image" /> : <div className="message-card__image message-card__image--empty"><ImagePlus size={25} /><span>Sem imagem</span></div>}
          <div className="message-card__content">
            <div className="message-card__title"><strong>{message.title}</strong><Badge tone="neutral">{message.image ? 'Com imagem' : 'Texto'}</Badge></div>
            <p>{message.text}</p>
            <div className="message-card__actions"><Button size="sm" variant="secondary" icon={<Pencil size={14} />} onClick={() => edit(message)}>Editar</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(message.id)}>Excluir</Button></div>
          </div>
        </article>)}
        {!messages.length ? <div className="message-empty"><ImagePlus size={28} /><strong>Sua biblioteca está vazia</strong><span>Crie sua primeira mensagem para usar nas automações.</span><Button onClick={startNew} icon={<Plus size={15} />}>Criar mensagem</Button></div> : null}
      </div>
    </Card>
    <Card className="settings-card-gap"><CardHeading title="Variáveis disponíveis" subtitle="Serão substituídas pelos dados do cliente e da parcela no momento do envio." />
      <p><strong>{'{cliente}'}</strong> nome do cliente · <strong>{'{valor}'}</strong> valor · <strong>{'{vencimento}'}</strong> vencimento · <strong>{'{parcela}'}</strong> parcela · <strong>{'{contrato}'}</strong> contrato · <strong>{'{empresa}'}</strong> empresa.</p>
    </Card>
    {editing ? <div className="workflow-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <section className="workflow-modal" role="dialog" aria-modal="true" aria-labelledby="message-modal-title">
        <header className="workflow-modal__header"><div><span className="eyebrow">Biblioteca WhatsApp</span><h2 id="message-modal-title">{draft.id ? 'Editar mensagem' : 'Nova mensagem'}</h2><p>Defina o nome, o conteúdo e uma imagem opcional.</p></div><button className="workflow-modal__close" onClick={close} aria-label="Fechar"><X size={19} /></button></header>
        <div className="workflow-modal__body">
          <Field label="Nome do modelo"><Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Ex.: Lembrete de pagamento" /></Field>
          <Field label="Texto da mensagem"><Textarea rows={6} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} placeholder="Escreva a mensagem que será enviada..." /></Field>
          <div className="template-vars">{['{cliente}', '{valor}', '{vencimento}', '{parcela}', '{contrato}', '{empresa}'].map((variable) => <button key={variable} type="button" onClick={() => setDraft((current) => ({ ...current, text: current.text + variable }))}>{variable}</button>)}</div>
          <Field label="Imagem opcional" hint="PNG, JPG ou WEBP. Tamanho máximo de 1,5 MB.">
            <label className="btn btn--secondary btn--sm workflow-upload"><ImagePlus size={15} /> Anexar imagem<input type="file" accept="image/*" hidden onChange={(event) => upload(event.target.files?.[0])} /></label>
          </Field>
          {draft.image ? <div className="workflow-image-preview"><img src={draft.image} alt="Prévia da imagem" /><Button size="sm" variant="ghost" onClick={() => setDraft(({ image, imageName, ...rest }) => rest)}>Remover imagem</Button></div> : null}
        </div>
        <footer className="workflow-modal__footer"><Button variant="ghost" onClick={close}>Cancelar</Button><Button icon={<Save size={15} />} disabled={busy} onClick={save}>Salvar mensagem</Button></footer>
      </section>
    </div> : null}
  </>
}
