import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BellRing,
  CheckCircle2,
  FileText,
  LockKeyhole,
  MessageCircle,
  Phone,
  Users,
  User,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { Button, Field, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { requestBrowserNotifications } from '../lib/browserNotifications'
import { supabase } from '../lib/supabase'

const INTRO_STEP_MS = 900

const introCards = [
  { icon: Users, title: 'Clientes', text: 'Cadastre seus clientes com contato e histórico completo.' },
  { icon: FileText, title: 'Contratos', text: 'Crie contratos e parcelas em poucos cliques.' },
  { icon: MessageCircle, title: 'Cobranças', text: 'Envie lembretes automáticos pelo WhatsApp.' },
  { icon: BarChart3, title: 'Resultados', text: 'Acompanhe cada real da sua operação em tempo real.' },
]

type Phase = 'form' | 'intro' | 'done'

export function Cadastro(): ReactNode {
  const { register, authed, loading } = useAuth()
  const navigate = useNavigate()
  const referralCode = new URLSearchParams(window.location.search).get('ref')?.trim() ?? ''
  const [referrerName, setReferrerName] = useState('')
  const [nome, setNome] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<Phase>('form')
  const [introStep, setIntroStep] = useState(0)
  const signupInProgress = useRef(false)
  const [notificationStatus, setNotificationStatus] = useState<'idle' | 'enabled' | 'denied' | 'unsupported' | 'skipped'>(
    typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'enabled' : 'idle',
  )
  const [notificationBusy, setNotificationBusy] = useState(false)

  // Quem já está logado e não está no meio do cadastro vai direto para o painel.
  useEffect(() => {
    if (!loading && authed && !signupInProgress.current) navigate('/', { replace: true })
  }, [authed, loading, navigate])

  // Sequência de apresentação após o cadastro.
  useEffect(() => {
    if (phase !== 'intro') return
    if (introStep >= introCards.length - 1) {
      const timer = window.setTimeout(() => setPhase('done'), INTRO_STEP_MS)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => setIntroStep((step) => step + 1), INTRO_STEP_MS)
    return () => window.clearTimeout(timer)
  }, [phase, introStep])

  useEffect(() => {
    if (!referralCode) return
    let cancelled = false
    void (async () => {
      const { data, error } = supabase ? await supabase.rpc('get_referrer_name', { p_referral_code: referralCode }) : { data: null, error: null }
      if (!cancelled && !error && typeof data === 'string') setReferrerName(data)
    })()
    return () => { cancelled = true }
  }, [referralCode])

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

  const validDdds = new Set(['11','12','13','14','15','16','17','18','19','21','22','24','27','28','31','32','33','34','35','37','38','41','42','43','44','45','46','47','48','49','51','53','54','55','61','62','63','64','65','66','67','68','69','71','73','74','75','77','79','81','87','82','83','84','85','88','86','89','91','93','94','92','97','95','96','98','99'])
  const isValidWhatsApp = (value: string) => {
    const digits = value.replace(/\D/g, '')
    return (digits.length === 10 || digits.length === 11) && validDdds.has(digits.slice(0, 2)) && !/^([0-9])\1+$/.test(digits)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    const nameParts = nome.trim().split(/\s+/).filter(Boolean)
    if (nameParts.length < 2) {
      setError('Informe seu nome e sobrenome.')
      return
    }
    const digits = whatsapp.replace(/\D/g, '')
    if (!isValidWhatsApp(digits)) {
      setError('Informe um WhatsApp válido, com DDD correto (10 ou 11 dígitos).')
      return
    }
    const emailTyped = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTyped)) {
      setError('Informe um e-mail válido.')
      return
    }
    if (senha.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.')
      return
    }

    setBusy(true)
    setError('')
    signupInProgress.current = true
    const result = await register(digits, senha, nome.trim(), emailTyped)
    setBusy(false)
    if (result.error) {
      signupInProgress.current = false
      setError(result.error)
      return
    }
    setIntroStep(0)
    setPhase('intro')
  }

  const finishSignup = () => {
    signupInProgress.current = false
    navigate('/', { replace: true })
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
        <div className="login-card cadastro-panel">
          {phase === 'intro' || phase === 'done' ? (
            <div className="cadastro-intro">
              <span className="login-eyebrow">Estamos criando seu cadastro</span>
              <h2>Conheça o FayPagament</h2>
              <p className="cadastro-intro__lead">O app que resolve tudo em um só lugar.</p>
              <div className="cadastro-intro__card" key={introStep}>
                {(() => {
                  const card = introCards[introStep]
                  const Icon = card.icon
                  return (
                    <>
                      <div className="cadastro-intro__icon"><Icon size={26} /></div>
                      <strong>{card.title}</strong>
                      <span>{card.text}</span>
                    </>
                  )
                })()}
              </div>
              <div className="cadastro-intro__dots" aria-hidden="true">
                {introCards.map((card, index) => (
                  <span key={card.title} className={index === introStep ? 'is-active' : ''} />
                ))}
              </div>
              {phase === 'intro' ? (
                <button type="button" className="cadastro-notification-skip" onClick={() => setPhase('done')}>Pular</button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="login-card__mobile-logo">
                <Logo />
              </div>
              <span className="login-eyebrow">Cadastro</span>
              <h2>Criar conta</h2>
              <p className="login-subtitle">Preencha seus dados e comece seu teste grátis de 3 dias.</p>
              {referralCode ? (
                <div className="cadastro-referral-banner">
                  <strong>{referrerName ? `Aproveite a indicação de ${referrerName}!` : 'Você recebeu uma indicação especial!'}</strong>
                  <span>Crie sua conta e aproveite seus 3 dias grátis no FayPagament.</span>
                </div>
              ) : null}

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
                      required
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
                      required
                    />
                  </div>
                </Field>

                <Field label="E-mail" required htmlFor="cad-email" hint="Você vai entrar com este e-mail.">
                  <div className="input-with-icon">
                    <Input
                      id="cad-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="voce@exemplo.com"
                      required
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
                      required
                      minLength={8}
                    />
                  </div>
                </Field>

                {error ? <p className="login-error">{error}</p> : null}

                <Button type="submit" block size="lg" disabled={busy} iconRight={<ArrowRight size={17} />}>
                  {busy ? 'Criando conta...' : 'Criar conta'}
                </Button>
              </form>

              <p className="cadastro-switch">
                Já tem uma conta?
                <button type="button" onClick={() => navigate('/login', { replace: true })}>Entrar</button>
              </p>
            </>
          )}
        </div>
      </section>

      {phase === 'done' ? (
        <div className="cadastro-modal" role="dialog" aria-modal="true" aria-labelledby="cadastro-modal-title">
          <div className="cadastro-modal__box">
            <CheckCircle2 size={42} className="success-icon" />
            <h2 id="cadastro-modal-title">Parabéns, sua conta foi criada!</h2>
            <ul className="cadastro-modal__list">
              <li><strong>3 dias de teste grátis.</strong> Durante o período, use o painel à vontade, sem restrições.</li>
              <li>Quando quiser, você decide se contrata um plano em <strong>Meu plano</strong>.</li>
            </ul>
            <div className="cadastro-notification-prompt">
              <div className="cadastro-notification-prompt__icon"><BellRing size={20} /></div>
              <div className="cadastro-notification-prompt__copy">
                <strong>Deseja receber notificações?</strong>
                <span>Avisos sobre cobranças próximas, vencimentos e pagamentos.</span>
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
            <Button block size="lg" onClick={finishSignup}>
              Acessar o painel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
