import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LockKeyhole,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { Button, Field, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export function RedefinirSenha(): ReactNode {
  const { updatePassword } = useAuth()
  const navigate = useNavigate()
  const [senha, setSenha] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [concluido, setConcluido] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    if (senha.length < 8) {
      setError('A nova senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (senha !== confirmar) {
      setError('As senhas não coincidem.')
      return
    }

    setBusy(true)
    setError('')
    const result = await updatePassword(senha)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setConcluido(true)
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
              Redefinição de senha
            </span>
            <h1>
              Crie uma nova senha.
              <span> Acesse novamente sua conta.</span>
            </h1>
          </div>

          <footer className="login-hero__footer">
            <span>© 2026 FayPagament</span>
            <span>Feito para quem vive de crédito.</span>
          </footer>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          {concluido ? (
            <div className="cadastro-sucesso">
              <CheckCircle2 size={40} className="success-icon" />
              <h2>Senha redefinida com sucesso!</h2>
              <p>Sua senha foi atualizada. Você já pode entrar com a nova senha.</p>
              <Button block size="lg" onClick={() => navigate('/login', { replace: true })}>
                Entrar
              </Button>
            </div>
          ) : (
            <>
              <div className="login-card__mobile-logo">
                <Logo />
              </div>
              <span className="login-eyebrow">Redefinir senha</span>
              <h2>Nova senha</h2>
              <p className="login-subtitle">Informe a nova senha para acessar sua conta.</p>

              <form onSubmit={handleSubmit} className="redefinir-form">
                <Field label="Nova senha" required htmlFor="nova-senha">
                  <div className="input-with-icon">
                    <LockKeyhole size={17} />
                    <Input
                      id="nova-senha"
                      type="password"
                      autoComplete="new-password"
                      value={senha}
                      onChange={(event) => setSenha(event.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                </Field>

                <Field label="Confirmar senha" required htmlFor="confirmar-senha">
                  <div className="input-with-icon">
                    <LockKeyhole size={17} />
                    <Input
                      id="confirmar-senha"
                      type="password"
                      autoComplete="new-password"
                      value={confirmar}
                      onChange={(event) => setConfirmar(event.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                </Field>

                {error ? <p className="login-error">{error}</p> : null}

                <Button type="submit" block size="lg" disabled={busy} iconRight={<ArrowRight size={17} />}>
                  {busy ? 'Atualizando...' : 'Redefinir senha'}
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
                Voltar ao login
              </Button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
