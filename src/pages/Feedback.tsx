import { useState, type FormEvent, type ReactNode } from 'react'
import {
  Lightbulb,
  MessageSquare,
  Send,
  Star,
  ThumbsUp,
} from 'lucide-react'
import type { FeedbackType } from '../types'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeading,
  Field,
  Input,
  PageTitle,
  Select,
  StatCard,
  Textarea,
} from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { classNames } from '../lib/format'
import { formatDate } from '../lib/dates'

const TYPES: FeedbackType[] = ['Elogio', 'Sugestão', 'Problema', 'Outro']

export function FeedbackPage(): ReactNode {
  const { db, saveFeedback } = useData()
  const { push } = useToast()
  const [name, setName] = useState('')
  const [type, setType] = useState<FeedbackType>('Sugestão')
  const [rating, setRating] = useState(5)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const average = db.feedbacks.length
    ? db.feedbacks.reduce((total, item) => total + item.rating, 0) / db.feedbacks.length
    : 0
  const positive = db.feedbacks.filter((item) => item.rating >= 4).length
  const suggestions = db.feedbacks.filter((item) => item.type === 'Sugestão').length

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!message.trim()) {
      setError('Escreva sua mensagem antes de enviar.')
      return
    }
    saveFeedback({
      name: name.trim() || 'Anônimo',
      type,
      rating,
      message: message.trim(),
    })
    setName('')
    setType('Sugestão')
    setRating(5)
    setMessage('')
    setError('')
    push('Obrigado! Seu feedback foi registrado.', 'success')
  }

  return (
    <>
      <PageTitle
        eyebrow="Relacionamento"
        title="Feedback / Sugestões"
        subtitle="Sua opinião ajuda a construir um FayPagament cada vez melhor para a sua operação."
      />

      <section className="stats-grid stats-grid--3">
        <StatCard label="Avaliação média" value={`${average.toFixed(1).replace('.', ',')} / 5`} icon={<Star size={18} />} tone="gold" hint={`${db.feedbacks.length} avaliações recebidas`} />
        <StatCard label="Experiências positivas" value={`${db.feedbacks.length ? Math.round((positive / db.feedbacks.length) * 100) : 0}%`} icon={<ThumbsUp size={18} />} tone="emerald" hint={`${positive} notas 4 ou 5`} />
        <StatCard label="Sugestões em análise" value={String(suggestions)} icon={<Lightbulb size={18} />} tone="blue" hint="Ouvimos cada ideia" />
      </section>

      <div className="feedback-layout">
        <Card className="feedback-form-card">
          <div className="feedback-form-card__head">
            <span className="feedback-form-card__icon"><MessageSquare size={20} /></span>
            <div>
              <h2>Deixe sua mensagem</h2>
              <p>Elogios, sugestões ou algo que podemos melhorar.</p>
            </div>
          </div>
          <form onSubmit={submit} className="feedback-form">
            <div className="form-grid form-grid--2">
              <Field label="Seu nome" htmlFor="feedback-name" hint="Opcional">
                <Input id="feedback-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Como podemos chamar você?" />
              </Field>
              <Field label="Tipo de feedback" htmlFor="feedback-type">
                <Select id="feedback-type" value={type} onChange={(event) => setType(event.target.value as FeedbackType)}>
                  {TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
                </Select>
              </Field>
            </div>

            <Field label="Como você avalia sua experiência?">
              <div className="rating-input" role="group" aria-label="Nota de 1 a 5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={classNames('rating-star', value <= rating && 'rating-star--active')}
                    onClick={() => setRating(value)}
                    aria-label={`${value} ${value === 1 ? 'estrela' : 'estrelas'}`}
                    aria-pressed={value <= rating}
                  >
                    <Star size={24} fill={value <= rating ? 'currentColor' : 'none'} />
                  </button>
                ))}
                <span>{rating} de 5</span>
              </div>
            </Field>

            <Field label="Sua mensagem" required htmlFor="feedback-message">
              <Textarea
                id="feedback-message"
                rows={5}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Conte o que você achou, o que funcionou bem e o que podemos melhorar..."
              />
            </Field>

            {error ? <p className="form-error">{error}</p> : null}

            <div className="feedback-form__actions">
              <span>Respondemos em até 2 dias úteis.</span>
              <Button type="submit" icon={<Send size={15} />}>Enviar feedback</Button>
            </div>
          </form>
        </Card>

        <div className="feedback-list">
          <Card className="feedback-list__card">
            <CardHeading title="O que estão dizendo" subtitle="Feedbacks recentes da sua equipe e clientes" />
            {db.feedbacks.length === 0 ? (
              <p className="muted">Nenhum feedback recebido ainda.</p>
            ) : (
              <div className="feedback-items">
                {db.feedbacks.map((item) => (
                  <article key={item.id} className="feedback-item">
                    <div className="feedback-item__head">
                      <Avatar name={item.name} size="sm" />
                      <div>
                        <strong>{item.name}</strong>
                        <span>{formatDate(item.date, 'long')}</span>
                      </div>
                      <Badge tone={item.type === 'Elogio' ? 'emerald' : item.type === 'Sugestão' ? 'blue' : item.type === 'Problema' ? 'red' : 'neutral'}>
                        {item.type}
                      </Badge>
                    </div>
                    <div className="feedback-item__stars" aria-label={`Nota ${item.rating} de 5`}>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <Star key={value} size={13} fill={value <= item.rating ? 'currentColor' : 'none'} />
                      ))}
                    </div>
                    <p>{item.message}</p>
                  </article>
                ))}
              </div>
            )}
          </Card>
          <div className="feedback-cta">
            <span><Lightbulb size={17} /></span>
            <div>
              <strong>Tem uma ideia de melhoria?</strong>
              <p>Conte para a gente. Funcionalidades sugeridas por gestores entram no nosso roadmap.</p>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
