import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ImagePlus, Save, Trash2, X } from 'lucide-react'
import { Badge, Button, Card, CardHeading, Field, Input, PageTitle } from '../components/ui'
import { useData } from '../store/DataContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { classNames } from '../lib/format'
import { NotificationPreferences } from '../components/NotificationPreferences'

const MAX_PROFILE_IMAGE_SIZE = 10 * 1024 * 1024

export function Configuracoes(): ReactNode {
  const { db, updateSettings } = useData()
  const { logout, userName, userEmail, user: authUser } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const imageInput = useRef<HTMLInputElement>(null)

  const getSavedProfile = () => ({
    companyName: db.settings.companyName || '',
    pixKey: db.settings.pixKey || '',
    ownerName: db.settings.ownerName || userName || authUser?.user_metadata?.nome || '',
    document: db.settings.document || '',
    email: db.settings.email || userEmail || authUser?.email || '',
    phone: db.settings.phone || authUser?.user_metadata?.whatsapp || '',
    city: db.settings.city || '',
    address: db.settings.address || '',
    profileImage: db.settings.profileImage || '',
  })

  const [user, setUser] = useState(getSavedProfile)
  const cancelProfileChanges = () => {
    setUser(getSavedProfile())
    setError('')
    setSuccess('')
    if (imageInput.current) imageInput.current.value = ''
  }
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      await updateSettings({
        companyName: user.companyName,
        pixKey: user.pixKey.trim(),
        ownerName: user.ownerName,
        document: user.document,
        email: user.email,
        phone: user.phone,
        city: user.city,
        address: user.address,
        profileImage: user.profileImage,
      })
      push('Dados do perfil salvos com sucesso.', 'success')
    } catch {
      push('Não foi possível salvar os dados do perfil.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  const handleImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Selecione um arquivo de imagem válido.')
      event.target.value = ''
      return
    }
    if (file.size > MAX_PROFILE_IMAGE_SIZE) {
      setError('A imagem deve ter no máximo 10 MB.')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUser((current) => ({ ...current, profileImage: reader.result as string }))
        setError('')
      }
    }
    reader.onerror = () => setError('Não foi possível carregar a imagem.')
    reader.readAsDataURL(file)
    event.target.value = ''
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

  return (
    <>
      <PageTitle eyebrow="Sistema" title="Configurações" subtitle="Dados da empresa, perfil e preferências da conta." />

      <div className="settings-layout">
        <aside className="settings-nav">
          <button key="perfil" type="button" className="settings-nav__item settings-nav__item--active">
            <span>Perfil</span>
          </button>
          <div className="settings-nav__status">
            <span className={classNames('sync-dot', `sync-dot--${db.settings.theme === 'dark' ? 'dark' : 'light'}`)} />
            <div>
              <strong>{user.ownerName || user.companyName || 'Usuário'}</strong>
              <span>{user.email}</span>
            </div>
          </div>
        </aside>

        <div className="settings-content">
          <Card>
            <CardHeading title="Meus dados" subtitle="Informações da empresa e do responsável pela conta." />
            <form onSubmit={saveProfile}>
              <div className="profile-image-field">
                <div className="profile-image-field__preview">
                  {user.profileImage
                    ? <img src={user.profileImage} alt="Imagem do perfil" />
                    : <ImagePlus size={25} />}
                </div>
                <div className="profile-image-field__actions">
                  <strong>Imagem do perfil</strong>
                  <span>Essa imagem aparecerá no ícone de perfil ao lado do sino.</span>
                  <div className="form-actions">
                    <Button type="button" variant="secondary" icon={<ImagePlus size={15} />} onClick={() => imageInput.current?.click()}>
                      Escolher imagem
                    </Button>
                    {user.profileImage ? (
                      <Button type="button" variant="ghost" icon={<Trash2 size={15} />} onClick={() => setUser((current) => ({ ...current, profileImage: '' }))}>
                        Remover
                      </Button>
                    ) : null}
                  </div>
                  <input ref={imageInput} type="file" accept="image/*" hidden onChange={handleImage} />
                </div>
              </div>

              <div className="form-grid form-grid--2">
                <Field label="Nome da empresa" required htmlFor="settings-company">
                  <Input id="settings-company" value={user.companyName} onChange={(event) => setUser({ ...user, companyName: event.target.value })} placeholder="Nome da empresa" />
                </Field>
                <Field label="Chave Pix" htmlFor="settings-pix" hint="Informe sua chave Pix para incluí-la nos modelos de mensagem. Deixe vazio para não exibir.">
                  <Input id="settings-pix" value={user.pixKey} onChange={(event) => setUser({ ...user, pixKey: event.target.value })} placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória" />
                </Field>
                <Field label="Nome do responsável" htmlFor="settings-owner">
                  <Input id="settings-owner" value={user.ownerName} onChange={(event) => setUser({ ...user, ownerName: event.target.value })} placeholder="Seu nome completo" />
                </Field>
                <Field label="CPF ou CNPJ" htmlFor="settings-document">
                  <Input id="settings-document" value={user.document} onChange={(event) => setUser({ ...user, document: event.target.value })} placeholder="Documento da empresa ou responsável" />
                </Field>
                <Field label="E-mail" required htmlFor="settings-email">
                  <Input id="settings-email" type="email" value={user.email} onChange={(event) => setUser({ ...user, email: event.target.value })} />
                </Field>
                <Field label="WhatsApp" htmlFor="settings-phone">
                  <Input id="settings-phone" type="tel" value={user.phone} onChange={(event) => setUser({ ...user, phone: event.target.value })} placeholder="(00) 00000-0000" />
                </Field>
                <Field label="Cidade" htmlFor="settings-city">
                  <Input id="settings-city" value={user.city} onChange={(event) => setUser({ ...user, city: event.target.value })} placeholder="Sua cidade" />
                </Field>
                <Field label="Endereço completo" htmlFor="settings-address">
                  <Input id="settings-address" value={user.address} onChange={(event) => setUser({ ...user, address: event.target.value })} placeholder="Rua, número, bairro, CEP" />
                </Field>
              </div>
              <div className="form-actions form-actions--end">
                <Button type="button" variant="secondary" icon={<X size={15} />} onClick={cancelProfileChanges} disabled={busy}>Cancelar</Button>
                <Button type="submit" variant="primary" icon={<Save size={15} />} loading={busy}>Salvar alterações</Button>
                {error ? <span className="field__error">{error}</span> : null}
                {success ? <span className="field__hint">{success}</span> : null}
              </div>
            </form>
          </Card>

          <NotificationPreferences />

          <Card className="settings-card-gap">
            <CardHeading title="Alterar senha" subtitle="Defina uma nova senha para sua conta." />
            <form onSubmit={changePassword}>
              <div className="form-grid form-grid--2">
                <Field label="Nova senha" required htmlFor="settings-password">
                  <Input id="settings-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" />
                </Field>
                <Field label="Confirmar senha" required htmlFor="settings-confirm-password">
                  <Input id="settings-confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="••••••••" />
                </Field>
              </div>
              <div className="form-actions">
                <Button type="submit" disabled={busy || password.length < 6 || password !== confirmPassword}>Alterar senha</Button>
                {error ? <span className="field__error">{error}</span> : null}
              </div>
            </form>
          </Card>

          <Card className="settings-card-gap danger-zone">
            <CardHeading title="Sair da conta" subtitle="Encerrar a sessão atual." action={<Badge tone="red" dot>Perigo</Badge>} />
            <form onSubmit={(event) => { event.preventDefault(); void handleLogout() }}>
              <div className="form-actions form-actions--end">
                <Button variant="danger" type="submit" disabled={busy}>Sair da conta</Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </>
  )
}
