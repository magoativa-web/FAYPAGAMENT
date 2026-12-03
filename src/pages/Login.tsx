import { useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  MessageCircle,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { Button, Field, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'

export function Login(): ReactNode {
  const { login, register, mode } = useAuth()
  const { push } = useToast()
  const isSupabase = mode === 'supabase'
  const [email, setEmail] = useState(isSupabase ? '' : 'admin@faypagament.com.br')
  const [password, setPassword] = useState(isSupabase ? '' : 'fay2026')
  const [showPassword, setShowPassword] = useState(false)
  const [isRegister, setIsRegister] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!email.trim() || !password.trim()) {
      setError('Informe seu e-mail e sua senha para continuar.')
      return
    }
    if (password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.')
      return
    }
    setBusy(true)
    setError('')
    setInfo('')
    const result = isRegister
      ? await register(email.trim(), password)
      : await login(email.trim(), password)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    if (result.needsConfirmation) {
      setInfo('Conta criada! Confirme seu e-mail no Supabase antes de entrar.')
      return
    }
    push(isRegister ? 'Conta criada com sucesso!' : 'Bem-vindo de volta!', 'success')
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
              Gestão de empréstimos inteligente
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
              <li><MessageCircle size={17} /> Cobranças e QR Code integrados ao WhatsApp</li>
              <li><BarChart3 size={17} /> Relatórios claros para decidir melhor</li>
            </ul>
          </div>

          <div className="login-preview">
            <div className="login-preview__head">
              <div>
                <span>Total a receber</span>
                <strong>R$ 0,00</strong>
              </div>
              <span className="login-preview__badge">
                <TrendingUp size={13} /> 0,0%
              </span>
            </div>
            <div className="login-preview__chart" aria-hidden="true">
              {[34, 48, 42, 62, 54, 76, 68, 88, 79, 96].map((height, index) => (
                <span key={index} style={{ height: `${height}%` }} />
              ))}
            </div>
            <div className="login-preview__foot">
              <span><Zap size={14} /> WhatsApp conectado</span>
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
          <h2>{isRegister ? 'Crie sua conta' : 'Bem-vindo de volta'}</h2>
          <p className="login-subtitle">
            {isSupabase
              ? 'Acesse com sua conta FayPagament para sincronizar seus dados na nuvem.'
              : 'Acesse seu painel e continue de onde parou.'}
          </p>

          <form onSubmit={handleSubmit} className="login-form">
            <Field label="E-mail" htmlFor="login-email">
              <div className="input-with-icon">
                <Mail size={17} />
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="seu@email.com"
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
            {info ? <p className="login-info">{info}</p> : null}

            <div className="login-options">
              <label className="checkbox">
                <input type="checkbox" defaultChecked />
                <span>Manter conectado</span>
              </label>
              <button type="button" className="link-button" onClick={() => push('Fale com o suporte para redefinir sua senha.', 'info')}>
                Esqueci minha senha
              </button>
            </div>

            <Button type="submit" block size="lg" disabled={busy} iconRight={<ArrowRight size={17} />}>
              {busy ? 'Aguarde...' : isRegister ? 'Criar conta' : 'Entrar no painel'}
            </Button>
            {isSupabase ? (
              <button
                type="button"
                className="link-button login-register"
                onClick={() => {
                  setIsRegister((value) => !value)
                  setError('')
                  setInfo('')
                }}
              >
                {isRegister ? 'Já tenho uma conta — entrar' : 'Não tem conta? Criar agora'}
              </button>
            ) : null}
          </form>

          <div className="login-demo">
            <span className="login-demo__dot" />
            <div>
              <strong>{isSupabase ? 'Conectado ao Supabase' : 'Ambiente de demonstração'}</strong>
              <p>
                {isSupabase
                  ? 'Seus clientes, contratos e pagamentos ficam salvos na nuvem, vinculados ao seu usuário.'
                  : 'Use as credenciais preenchidas ou clique em entrar para explorar o sistema.'}
              </p>
            </div>
          </div>

          <div className="login-secure">
            <ShieldCheck size={15} />
            {isSupabase
              ? 'Autenticação e dados protegidos pelas regras de acesso do Supabase.'
              : 'Seus dados ficam salvos apenas neste dispositivo.'}
          </div>
        </div>
      </section>
    </div>
  )
}
