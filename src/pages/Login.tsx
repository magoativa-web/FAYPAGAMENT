import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  LockKeyhole,
  Phone,
  ShieldCheck,
  AlertCircle,
  Eye,
  EyeOff,
  Zap,
  CheckCircle2,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { GoogleIcon } from '../components/icons/GoogleIcon'
import { AppleIcon } from '../components/icons/AppleIcon'
import { Button, Field, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'

export function Login(): ReactNode {
  const { login, loginWithProvider, resetPassword } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [whatsapp, setWhatsapp] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [socialBusy, setSocialBusy] = useState<'google' | 'apple' | null>(null)
  const [error, setError] = useState('')
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotBusy, setForgotBusy] = useState(false)
  const [forgotSent, setForgotSent] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!whatsapp.trim() || !password.trim()) {
      setError('Informe seu WhatsApp e sua senha para continuar.')
      return
    }
    setBusy(true)
    setError('')
    const result = await login(whatsapp.replace(/\D/g, ''), password)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    push('Bem-vindo de volta!', 'success')
    navigate('/', { replace: true })
  }

  const handleSocialLogin = async (provider: 'google' | 'apple') => {
    setSocialBusy(provider)
    setError('')
    const result = await loginWithProvider(provider)
    if (result.error) {
      setError(result.error)
      setSocialBusy(null)
    }
  }

  const handleForgot = async (event: FormEvent) => {
    event.preventDefault()
    if (!forgotEmail.trim()) {
      setError('Informe seu e-mail para redefinir a senha.')
      return
    }
    setForgotBusy(true)
    setError('')
    const result = await resetPassword(forgotEmail.trim())
    setForgotBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setForgotSent(true)
    setForgotOpen(false)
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
              Gestão e cobrança
            </span>
            <h1>
              Sua carteira sob controle.
              <span> Sua cobrança no automático.</span>
            </h1>
            <p>
              Organize clientes, contratos e parcelas em um só lugar. Envie lembretes pelo
              WhatsApp e acompanhe cada real da sua operação em tempo real.
            </p>
            <ul className="login-features">
              <li><ShieldCheck size={17} /> Controle total de contratos e parcelas</li>
              <li><Zap size={17} /> Cobranças e QR Code integrados ao WhatsApp</li>
              <li><AlertCircle size={17} /> Relatórios claros para decidir melhor</li>
            </ul>
          </div>

          <div className="login-preview">
            <div className="login-preview__head">
              <div>
                <span>Total a receber</span>
                <strong>R$ 0,00</strong>
              </div>
              <span className="login-preview__badge">
                <CheckCircle2 size={13} /> 0,0%
              </span>
            </div>
            <div className="login-preview__chart" aria-hidden="true">
              {[34, 48, 42, 62, 54, 76, 68, 88, 79, 96].map((height, index) => (
                <span key={index} style={{ height: `${height}%` }} />
              ))}
            </div>
            <div className="login-preview__foot">
              <span><CheckCircle2 size={14} /> 0 pagamentos este mês</span>
            </div>
          </div>

          <footer className="login-hero__footer">
            <span>© 2026 FayPagament</span>
            <span>Feito para quem vive de crédito.</span>
          </footer>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-card__mobile-logo">
            <Logo />
          </div>
          <span className="login-eyebrow">Área do gestor</span>
          <h2>Bem-vindo de volta</h2>
          <p className="login-subtitle">Acesse seu painel e continue de onde parou.</p>

          <form onSubmit={handleSubmit} className="login-form">
            <Field label="WhatsApp" htmlFor="login-whatsapp">
              <div className="input-with-icon">
                <Phone size={17} />
                <Input
                  id="login-whatsapp"
                  type="tel"
                  autoComplete="tel"
                  value={whatsapp}
                  onChange={(event) => setWhatsapp(event.target.value)}
                  placeholder="DDD + número"
                />
              </div>
            </Field>
            <Field label="Senha" htmlFor="login-password">
              <div className="input-with-icon">
                <LockKeyhole size={17} />
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Sua senha"
                />
                <button
                  type="button"
                  className="input-with-icon__action"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>

            {error ? <p className="login-error">{error}</p> : null}

            <div className="login-options">
              <label className="checkbox">
                <input type="checkbox" defaultChecked />
                <span>Manter conectado</span>
              </label>
              <button
                type="button"
                className="link-button"
                onClick={() => setForgotOpen(true)}
              >
                Esqueci minha senha
              </button>
            </div>

            <Button type="submit" block size="lg" disabled={busy} iconRight={<ArrowRight size={17} />}>
              {busy ? 'Aguarde...' : 'Entrar no painel'}
            </Button>

            <div className="login-divider">
              <span>ou entre com sua conta cadastrada</span>
            </div>

            <Button
              type="button"
              block
              variant="secondary"
              size="lg"
              disabled={busy || socialBusy !== null}
              onClick={() => handleSocialLogin('google')}
              icon={<GoogleIcon size={20} />}
            >
              {socialBusy === 'google' ? 'Conectando ao Google...' : 'Continuar com Google'}
            </Button>
            <Button
              type="button"
              block
              variant="secondary"
              size="lg"
              disabled={busy || socialBusy !== null}
              onClick={() => handleSocialLogin('apple')}
              icon={<AppleIcon size={20} />}
            >
              {socialBusy === 'apple' ? 'Conectando à Apple...' : 'Continuar com Apple'}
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
            onClick={() => navigate('/cadastro', { replace: true })}
          >
            Criar sua conta
          </Button>
        </div>
      </section>

      <ModalForgot
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        email={forgotEmail}
        setEmail={setForgotEmail}
        busy={forgotBusy}
        sent={forgotSent}
        onSend={handleForgot}
        onSent={() => setForgotSent(false)}
      />
    </div>
  )
}

function ModalForgot({
  open,
  onClose,
  email,
  setEmail,
  busy,
  sent,
  onSend,
  onSent,
}: {
  open: boolean
  onClose: () => void
  email: string
  setEmail: (value: string) => void
  busy: boolean
  sent: boolean
  onSend: (event: FormEvent) => void
  onSent: () => void
}): ReactNode {
  if (!open && !sent) return null
  return (
    <Modal
      open={open || sent}
      onClose={onClose}
      title={sent ? 'E-mail enviado' : 'Redefinir senha'}
      description={
        sent
          ? 'Verifique sua caixa de entrada e clique no link para criar uma nova senha.'
          : 'A recuperação por e-mail está desativada. Entre em contato com o administrador para redefinir sua senha.'
      }
      size="md"
    >
      {!sent ? (
        <form onSubmit={onSend} className="form-grid">
          <Field label="E-mail" required htmlFor="forgot-email">
            <Input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="seu@email.com"
            />
          </Field>
          {busy ? (
            <Button type="submit" block disabled>Aguarde...</Button>
          ) : (
            <Button type="submit" block>Enviar instruções</Button>
          )}
        </form>
      ) : (
        <div className="forgot-success">
          <CheckCircle2 size={28} className="success-icon" />
          <p>
            Enviamos um e-mail de verificação. Clique no botão <strong>Verificar site</strong> dentro do e-mail.
          </p>
          <Button variant="ghost" block onClick={onSent}>
            Fechar
          </Button>
        </div>
      )}
    </Modal>
  )
}

function Modal({
  open,
  onClose,
  title,
  description,
  size,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  children: ReactNode
}): ReactNode {
  if (!open) return null
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <div
        className={`modal modal--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title}
      >
        <header className="modal__header">
          <div className="modal__title-wrap">
            <h2 id={title}>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Fechar">
            <span className="close-x">×</span>
          </button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  )
}
