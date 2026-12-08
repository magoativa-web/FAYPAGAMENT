import { useRef, useState, type ReactNode } from 'react'
import { ImagePlus, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { Badge, Button, Card, CardHeading, Field, Input, PageTitle } from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import type { CustomMessage } from '../types'

const emptyMessage: CustomMessage = { id: '', title: '', text: '' }
const systemMessageIds = new Set([
  'msg-reminder', 'msg-due-tomorrow', 'msg-due-today', 'msg-overdue',
  'msg-negotiation', 'msg-welcome', 'msg-payment-receipt', 'msg-approved',
  'msg-contract-receipt',
])
const templateSettingById = {
  'msg-reminder': 'reminder',
  'msg-due-today': 'dueToday',
  'msg-overdue': 'overdue',
  'msg-negotiation': 'negotiation',
  'msg-welcome': 'welcome',
  'msg-payment-receipt': 'receipt',
} as const

export function MensagensPage(): ReactNode {
  const { db, updateSettings, saveSettings } = useData()
  const { push } = useToast()
  const messages = db.settings.customMessages ?? []
  const [draft, setDraft] = useState<CustomMessage>(emptyMessage)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const messageTextareaRef = useRef<HTMLTextAreaElement>(null)

  const startNew = () => { setDraft({ ...emptyMessage }); setEditing(true) }
  const edit = (message: CustomMessage) => { setDraft({ ...message }); setEditing(true) }
  const close = () => { setEditing(false); setDraft(emptyMessage) }
  const save = async () => {
    if (busy) return
    if (!draft.title.trim() || !draft.text.trim()) { push('Informe o nome e o texto da mensagem.', 'danger'); return }
    setBusy(true)
    try {
      const saved = draft.id ? draft : { ...draft, id: crypto.randomUUID() }
      const next = draft.id ? messages.map((item) => item.id === draft.id ? saved : item) : [...messages, saved]
      const templateKey = templateSettingById[saved.id as keyof typeof templateSettingById]
      await saveSettings({
        customMessages: next,
        ...(templateKey ? { templates: { ...db.settings.templates, [templateKey]: saved.text } } : {}),
      })
      close()
      push('Mensagem salva com sucesso.', 'success')
    } catch {
      push('Não foi possível salvar a mensagem. Verifique sua conexão e tente novamente.', 'danger')
    } finally {
      setBusy(false)
    }
  }
  const remove = (id: string) => {
    if (systemMessageIds.has(id)) { push('Este é um modelo padrão do sistema. Você pode editá-lo, mas não excluí-lo.', 'info'); return }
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
      <CardHeading title="Biblioteca de mensagens" subtitle={`${messages.length} modelos disponíveis para os envios manuais, comprovantes e automações. Os modelos padrão podem ser editados e ficam vinculados aos respectivos envios.`} />
      <div className="message-cards">
        {messages.map((message) => <article key={message.id} className="message-card">
          {message.image ? <img src={message.image} alt={message.imageName || 'Imagem da mensagem'} className="message-card__image" /> : <div className="message-card__image message-card__image--empty"><ImagePlus size={25} /><span>Sem imagem</span></div>}
          <div className="message-card__content">
            <div className="message-card__title"><strong>{message.title}</strong><Badge tone="neutral">{message.image ? 'Com imagem' : 'Texto'}</Badge></div>
            <p>{message.text}</p>
            <div className="message-card__actions"><Button size="sm" variant="secondary" icon={<Pencil size={14} />} onClick={() => edit(message)}>Editar</Button>{!systemMessageIds.has(message.id) ? <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(message.id)}>Excluir</Button> : null}</div>
          </div>
        </article>)}
        {!messages.length ? <div className="message-empty"><ImagePlus size={28} /><strong>Sua biblioteca está vazia</strong><span>Crie sua primeira mensagem para usar nas automações.</span><Button onClick={startNew} icon={<Plus size={15} />}>Criar mensagem</Button></div> : null}
      </div>
    </Card>
    {editing ? <div className="workflow-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <section className="workflow-modal" role="dialog" aria-modal="true" aria-labelledby="message-modal-title">
        <header className="workflow-modal__header"><div><span className="eyebrow">Biblioteca WhatsApp</span><h2 id="message-modal-title">{draft.id ? 'Editar mensagem' : 'Nova mensagem'}</h2><p>Defina o nome, o conteúdo e uma imagem opcional.</p></div><button className="workflow-modal__close" onClick={close} aria-label="Fechar"><X size={19} /></button></header>
        <div className="workflow-modal__body">
          <Field label="Nome do modelo"><Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Ex.: Lembrete de pagamento" /></Field>
          <Field label="Texto da mensagem"><textarea ref={messageTextareaRef} className="input textarea" rows={6} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} placeholder="Escreva a mensagem que será enviada..." /></Field>
          <div className="template-vars">{['{cliente}', '{cliente_completo}', '{valor}', '{valor_original}', '{valor_emprestado}', '{valor_total}', '{valor_parcela}', '{valor_pendente}', '{valor_recebido}', '{valor_contratado}', '{prazo}', '{vencimento}', '{dias}', '{dias_atraso}', '{parcela}', '{contrato}', '{quantidade_parcelas}', '{total_parcelas}', '{parcelas_pagas}', '{juros}', '{modo_juros}', '{multa}', '{juros_mora}', '{frequencia}', '{chave_pix}', '{empresa}'].map((variable) => <button key={variable} type="button" onClick={() => {
            const textarea = messageTextareaRef.current
            const start = textarea?.selectionStart ?? draft.text.length
            const end = textarea?.selectionEnd ?? start
            const nextText = draft.text.slice(0, start) + variable + draft.text.slice(end)
            const nextCursor = start + variable.length
            setDraft((current) => ({ ...current, text: nextText }))
            requestAnimationFrame(() => {
              const input = messageTextareaRef.current
              if (!input) return
              input.focus()
              input.setSelectionRange(nextCursor, nextCursor)
            })
          }}>{variable}</button>)}</div>
          <Field label="Imagem opcional" hint="PNG, JPG ou WEBP. Tamanho máximo de 1,5 MB.">
            <label className="btn btn--secondary btn--sm workflow-upload"><ImagePlus size={15} /> Anexar imagem<input type="file" accept="image/*" hidden onChange={(event) => upload(event.target.files?.[0])} /></label>
          </Field>
          {draft.image ? <div className="workflow-image-preview"><img src={draft.image} alt="Prévia da imagem" /><Button size="sm" variant="ghost" onClick={() => setDraft(({ image, imageName, ...rest }) => rest)}>Remover imagem</Button></div> : null}
        </div>
        <footer className="workflow-modal__footer"><Button variant="ghost" onClick={close}>Cancelar</Button><Button icon={<Save size={15} />} loading={busy} disabled={busy} onClick={save}>{busy ? "Salvando..." : "Salvar mensagem"}</Button></footer>
      </section>
    </div> : null}
  </>
}
