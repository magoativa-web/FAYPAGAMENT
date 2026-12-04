import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Save } from 'lucide-react'
import { Badge, Button, Card, CardHeading, Field, Input, PageTitle, Toggle } from '../components/ui'
import { Select } from '../components/ui'
import { useData } from '../store/DataContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { classNames } from '../lib/format'

type LembreteTipo = 'antecipado' | 'vencimento' | 'atrasado'

interface LembreteForm {
  tipo: LembreteTipo
  ativo: boolean
  dias: number
  horario: string
  mensagem: string
  id?: string
}

export function Configuracoes(): ReactNode {
  const { db, updateSettings } = useData()
  const { logout, userName, userEmail } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()

  const [user, setUser] = useState({
    name: userName ?? '',
    email: userEmail ?? '',
    phone: db.settings.phone || '',
  })
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [lembrete, setLembrete] = useState<LembreteForm>({
    tipo: 'antecipado',
    ativo: db.settings.lembretes?.[0]?.ativo ?? false,
    dias: db.settings.lembretes?.[0]?.dias ?? 3,
    horario: db.settings.lembretes?.[0]?.horario ?? '09:00',
    mensagem: db.settings.lembretes?.[0]?.mensagem ?? '',
  })

  const [lembretes, setLembretes] = useState<LembreteForm[]>(db.settings.lembretes ?? [])

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      await updateSettings({
        companyName: user.name,
        ownerName: user.name,
        email: user.email,
        phone: user.phone,
      })
      setSuccess('Perfil atualizado com sucesso.')
    } catch {
      setError('Não foi possível salvar o perfil.')
    } finally {
      setBusy(false)
    }
  }

  const changePassword = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }
    setBusy(true)
    try {
      push('Use a opção "Esqueci minha senha" para redefinir sua senha.', 'info')
    } catch {
      setError('Não foi possível alterar a senha.')
    } finally {
      setBusy(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const saveLembrete = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      const index = lembretes.findIndex((l) => l.tipo === lembrete.tipo)
      const existente = index >= 0 ? lembretes[index] : null
      const novoLembrete = {
        ...lembrete,
        id: existente?.id,
      }

      await updateSettings({
        lembretes:
          index >= 0
            ? lembretes.map((l, i) => (i === index ? novoLembrete : l))
            : [...lembretes, novoLembrete],
      })
      setSuccess('Lembrete salvo com sucesso.')
      // Atualizar estado local
      setLembretes((prev) => {
        const i = prev.findIndex((l) => l.tipo === lembrete.tipo)
        if (i >= 0) {
          return [...prev.slice(0, i), novoLembrete, ...prev.slice(i + 1)]
        }
        return [novoLembrete, ...prev]
      })
    } catch {
      setError('Não foi possível salvar o lembrete.')
    } finally {
      setBusy(false)
    }
  }

  // Efeito para atualizar o formulário quando o tipo mudar
  useState(null) // dummy hook to trigger re-render logic

  return (
    <>
      <PageTitle
        eyebrow="Sistema"
        title="Configurações"
        subtitle="Seus dados pessoais e preferências."
      />

      <div className="settings-layout">
        <aside className="settings-nav">
          <button
            key="perfil"
            type="button"
            className="settings-nav__item settings-nav__item--active"
          >
            <span>Perfil</span>
          </button>
          <div className="settings-nav__status">
            <span className={classNames('sync-dot', `sync-dot--${db.settings.theme === 'dark' ? 'dark' : 'light'}`)} />
            <div>
              <strong>{userName ?? 'Usuário'}</strong>
              <span>{userEmail ?? ''}</span>
            </div>
          </div>
        </aside>

        <div className="settings-content">
          <Card>
            <CardHeading title="Meus dados" subtitle="Informações do seu perfil." />
            <form onSubmit={saveProfile}>
              <div className="form-grid form-grid--2">
                <Field label="Nome" required htmlFor="settings-name">
                  <Input
                    id="settings-name"
                    value={user.name}
                    onChange={(event) => setUser({ ...user, name: event.target.value })}
                  />
                </Field>
                <Field label="E-mail" required htmlFor="settings-email">
                  <Input
                    id="settings-email"
                    type="email"
                    value={user.email}
                    onChange={(event) => setUser({ ...user, email: event.target.value })}
                  />
                </Field>
                <Field label="WhatsApp" htmlFor="settings-phone">
                  <Input
                    id="settings-phone"
                    type="tel"
                    value={user.phone}
                    onChange={(event) => setUser({ ...user, phone: event.target.value })}
                    placeholder="11999999999"
                  />
                </Field>
              </div>
              <div className="form-actions">
                <Button type="submit" icon={<Save size={15} />} disabled={busy}>
                  {busy ? 'Salvando...' : 'Salvar alterações'}
                </Button>
                {error ? <span className="field__error">{error}</span> : null}
                {success ? <span className="field__hint">{success}</span> : null}
              </div>
            </form>
          </Card>

          <Card className="settings-card-gap">
            <CardHeading title="Alterar senha" subtitle="Defina uma nova senha para sua conta." />
            <form onSubmit={changePassword}>
              <div className="form-grid form-grid--2">
                <Field label="Nova senha" required htmlFor="settings-password">
                  <Input
                    id="settings-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                  />
                </Field>
                <Field label="Confirmar senha" required htmlFor="settings-confirm-password">
                  <Input
                    id="settings-confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="••••••••"
                  />
                </Field>
              </div>
              <div className="form-actions">
                <Button type="submit" disabled={busy || password.length < 6 || password !== confirmPassword}>
                  Alterar senha
                </Button>
                {error ? <span className="field__error">{error}</span> : null}
              </div>
            </form>
          </Card>

          <Card className="settings-card-gap">
            <CardHeading title="Lembretes automáticos" subtitle="Configure quando e como as mensagens serão enviadas." />
            <form onSubmit={saveLembrete}>
              <div className="form-grid form-grid--2">
                <Field label="Tipo" htmlFor="lembrete-tipo">
                  <Select
                    id="lembrete-tipo"
                    value={lembrete.tipo}
                    onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
                      setLembrete({ ...lembrete, tipo: event.target.value as LembreteTipo })
                    }
                  >
                    <option value="antecipado">Antecipado</option>
                    <option value="vencimento">No vencimento</option>
                    <option value="atrasado">Em atraso</option>
                  </Select>
                </Field>
                <Field label="Ativo" htmlFor="lembrete-ativo">
                  <Toggle
                    checked={lembrete.ativo}
                    onChange={(checked: boolean) => setLembrete({ ...lembrete, ativo: checked })}
                    label="Ativo"
                  />
                </Field>
                <Field label="Dias" htmlFor="lembrete-dias">
                  <Input
                    id="lembrete-dias"
                    type="number"
                    value={lembrete.dias}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                      setLembrete({ ...lembrete, dias: Number(event.target.value) })}
                    min={0}
                    max={30}
                    step={1}
                  />
                </Field>
                <Field label="Horário" htmlFor="lembrete-horario">
                  <Input
                    id="lembrete-horario"
                    type="time"
                    value={lembrete.horario}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                      setLembrete({ ...lembrete, horario: event.target.value })}
                  />
                </Field>
              </div>
              <div className="form-actions">
                <Button type="submit" disabled={busy}>
                  {busy ? 'Salvando...' : 'Salvar lembrete'}
                </Button>
                {error ? <span className="field__error">{error}</span> : null}
              </div>
            </form>
          </Card>

          <Card className="settings-card-gap danger-zone">
            <CardHeading title="Sair da conta" subtitle="Encerrar a sessão atual." action={<Badge tone="red" dot>Perigo</Badge>} />
            <form onSubmit={(e) => { e.preventDefault(); handleLogout() }}>
              <div className="form-actions form-actions--end">
                <Button variant="danger" type="submit" disabled={busy}>
                  Sair da conta
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </>
  )
}