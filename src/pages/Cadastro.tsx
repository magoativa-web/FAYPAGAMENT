import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  LockKeyhole,
  Mail,
  Phone,
  User,
  CheckCircle2,
  BellRing,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { Button, Field, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { requestBrowserNotifications } from '../lib/browserNotifications'

export function Cadastro(): ReactNode {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [senha, setSenha] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [notificationStatus, setNotificationStatus] = useState<'idle' | 'enabled' | 'denied' | 'unsupported' | 'skipped'>(
    typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'enabled' : 'idle',
  )
  const [notificationBusy, setNotificationBusy] = useState(false)

  const handleEnableNotifications = async () => {
    setNotificationBusy(true)
    try {
      const permission = await requestBrowserNotifications()
      if (permission === 'granted') setNotificationStatus('enabled')
      else if (permission === 'denied') setNotificationStatus('denied')
      else setNotificationStatus('unsupported')
    } catch {
      setNotificationStatus('unsupported')
    } finally {
      setNotificationBusy(false)
    }
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const whatsappRegex = /^\d{10,11}$/

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    if (!nome.trim()) {
      setError('Informe seu nome completo.')
      return
    }
    if (!emailRegex.test(email.trim())) {
      setError('Informe um e-mail válido.')
      return
    }
    const digits = whatsapp.replace(/\D/g, '')
    if (!whatsappRegex.test(digits)) {
      setError('Informe o WhatsApp com DDD (10 ou 11 dígitos).')
      return
    }
    if (senha.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.')
      return
    }

    setBusy(true)
    setError('')
    const result = await register(email.trim(), senha, nome.trim(), digits)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setSent(true)
  }

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-hero__glow" />
        <div className="login-hero__grid" />
        <div className="login-hero__content">
          <Logo />
          <div className="login-hero__main">
            <span className="login-pill">
              <span className="pulse-dot pulse-dot--on" />
              Crie sua conta FayPagament
            </span>
            <h1>
              Comece a gerenciar seus empréstimos.
              <span> Sua cobrança no automático.</span>
            </h1>
            <p>
              Organize clientes, contratos e parcelas em um só lugar. Envie lembretes pelo
              WhatsApp e acompanhe cada real da sua operação em tempo real.
            </p>
          </div>

          <footer className="login-hero__footer">
            <span>© 2026 FayPagament</span>
            <span>Feito para quem vive de crédito.</span>
          </footer>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          {sent ? (
            <div className="cadastro-sucesso">
              <CheckCircle2 size={40} className="success-icon" />
              <h2>Cadastro realizado!</h2>
              <p>
                Enviamos um e-mail de verificação. Clique no botão <strong>Verificar site</strong> dentro do e-mail.
              </p>
              <div className="cadastro-notification-prompt">
                <div className="cadastro-notification-prompt__icon"><BellRing size={20} /></div>
                <div className="cadastro-notification-prompt__copy">
                  <strong>Deseja receber notificações?</strong>
                  <span>Avise-me sobre cobranças próximas, vencimentos e pagamentos, inclusive nas notificações do dispositivo quando disponíveis.</span>
                </div>
                {notificationStatus === 'idle' ? (
                  <Button block size="lg" loading={notificationBusy} onClick={() => void handleEnableNotifications()}>
                    Ativar notificações
                  </Button>
                ) : notificationStatus === 'enabled' ? (
                  <p className="cadastro-notification-prompt__status is-enabled">Notificações permitidas neste dispositivo.</p>
                ) : notificationStatus === 'denied' ? (
                  <p className="cadastro-notification-prompt__status">Permissão bloqueada. Você pode liberá-la nas configurações do navegador.</p>
                ) : notificationStatus === 'unsupported' ? (
                  <p className="cadastro-notification-prompt__status">Este navegador não oferece suporte a notificações.</p>
                ) : null}
                {notificationStatus === 'idle' ? (
                  <button type="button" className="cadastro-notification-skip" onClick={() => setNotificationStatus('skipped')}>Agora não</button>
                ) : null}
              </div>
              <Button block size="lg" onClick={() => navigate('/login', { replace: true })}>
                Entrar
              </Button>
            </div>
          ) : (
            <>
              <div className="login-card__mobile-logo">
                <Logo />
              </div>
              <span className="login-eyebrow">Cadastro</span>
              <h2>Criar conta</h2>
              <p className="login-subtitle">Preencha os dados abaixo e comece seu teste grátis de 3 dias.</p>

              <form onSubmit={handleSubmit} className="cadastro-form">
                <Field label="Nome completo" required htmlFor="cad-nome">
                  <div className="input-with-icon">
                    <User size={17} />
                    <Input
                      id="cad-nome"
                      type="text"
                      autoComplete="name"
                      value={nome}
                      onChange={(event) => setNome(event.target.value)}
                      placeholder="Maria Oliveira"
                    />
                  </div>
                </Field>

                <Field label="E-mail" required htmlFor="cad-email">
                  <div className="input-with-icon">
                    <Mail size={17} />
                    <Input
                      id="cad-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="seu@email.com"
                    />
                  </div>
                </Field>

                <Field label="WhatsApp" required htmlFor="cad-whatsapp" hint="Somente números, com DDD.">
                  <div className="input-with-icon">
                    <Phone size={17} />
                    <Input
                      id="cad-whatsapp"
                      type="tel"
                      autoComplete="tel"
                      value={whatsapp}
                      onChange={(event) => setWhatsapp(event.target.value)}
                      placeholder="11999999999"
                    />
                  </div>
                </Field>

                <Field label="Senha" required htmlFor="cad-senha" hint="Mínimo de 8 caracteres.">
                  <div className="input-with-icon">
                    <LockKeyhole size={17} />
                    <Input
                      id="cad-senha"
                      type="password"
                      autoComplete="new-password"
                      value={senha}
                      onChange={(event) => setSenha(event.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                </Field>

                {error ? <p className="login-error">{error}</p> : null}

                <Button type="submit" block size="lg" disabled={busy} iconRight={<ArrowRight size={17} />}>
                  {busy ? 'Criando conta...' : 'Criar conta'}
                </Button>
              </form>

              <div className="login-divider">
                <span>ou</span>
              </div>

              <Button
                type="button"
                block
                variant="secondary"
                size="lg"
                onClick={() => navigate('/login', { replace: true })}
              >
                Já tenho uma conta — entrar
              </Button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
