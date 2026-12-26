import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Building2, ImagePlus, LogOut, Plug, Save, ShieldCheck, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { Badge, Button, Card, CardHeading, Field, Input, PageTitle } from '../components/ui'
import { useData } from '../store/DataContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { NotificationPreferences } from '../components/NotificationPreferences'

const MAX_PROFILE_IMAGE_SIZE = 10 * 1024 * 1024

export function Configuracoes(): ReactNode {
  const { db, saveSettings } = useData()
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
  const profileDirty = useRef(false)
  const updateUser = (next: typeof user | ((current: typeof user) => typeof user)) => {
    profileDirty.current = true
    setUser(next)
  }

  // O perfil só é hidratado após o DataContext carregar o registro remoto.
  // Sem isso, a tela podia abrir com valores vazios do cache inicial e sobrescrever os dados persistidos no servidor.
  useEffect(() => {
    if (!profileDirty.current) setUser(getSavedProfile())
  }, [db.settings, userName, userEmail, authUser])
  const cancelProfileChanges = () => {
    profileDirty.current = false
    setUser(getSavedProfile())
    setError('')
    setSuccess('')
    if (imageInput.current) imageInput.current.value = ''
  }
  const [activeModule, setActiveModule] = useState('empresa')
  const [constructionModule, setConstructionModule] = useState<string | null>(null)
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
      await saveSettings({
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
      profileDirty.current = false
      setUser(getSavedProfile())
      setSuccess('Alterações salvas com sucesso.')
      setError('')
      push('Dados do perfil salvos com sucesso.', 'success')
    } catch (saveError) {
      const info = saveError && typeof saveError === 'object'
        ? saveError as { code?: string; message?: string; details?: string; hint?: string }
        : null
      const message = [
        info?.message ?? (saveError instanceof Error ? saveError.message : 'Não foi possível salvar os dados do perfil.'),
        info?.code ? `Código: ${info.code}` : '',
        info?.details ?? '',
        info?.hint ?? '',
      ].filter(Boolean).join(' • ')
      setError(message)
      setSuccess('')
      push(message, 'danger')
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
        updateUser((current) => ({ ...current, profileImage: reader.result as string }))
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

  const modules = [
    { id: 'empresa', label: 'Empresa', description: 'Dados e identificação da empresa', icon: Building2 },
    { id: 'notificacoes', label: 'Notificações', description: 'Alertas neste dispositivo', icon: Bell },
    { id: 'seguranca', label: 'Segurança', description: 'Senha e acesso à conta', icon: ShieldCheck },
    { id: 'preferencias', label: 'Preferências', description: 'Personalização do sistema', icon: SlidersHorizontal },
    { id: 'integracoes', label: 'Integrações', description: 'Serviços conectados', icon: Plug },
  ]

  return (
    <>
      <PageTitle eyebrow="Sistema" title="Configurações" subtitle="Gerencie os dados da empresa, sua conta e as preferências do FAYPAGAMENT." />

      <div className="settings-modules">
        <nav className="settings-modules__nav" aria-label="Módulos de configurações">
          {modules.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                className={`settings-module-tab ${activeModule === item.id ? 'is-active' : ''}`}
                onClick={() => item.id === 'preferencias' || item.id === 'integracoes' ? setConstructionModule(item.label) : setActiveModule(item.id)}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <section className="settings-module-panel">
          {activeModule === 'empresa' ? (
            <Card>
              <CardHeading title="Informações da empresa" subtitle="Dados exibidos nos contratos, cobranças e mensagens." />
              <form onSubmit={saveProfile}>
                <div className="profile-image-field">
                  <div className="profile-image-field__preview">
                    {user.profileImage ? <img src={user.profileImage} alt="Imagem da empresa" /> : <ImagePlus size={25} />}
                  </div>
                  <div className="profile-image-field__actions">
                    <strong>Logo ou imagem da empresa</strong>
                    <span>Imagem usada para identificar sua empresa no painel.</span>
                    <div className="form-actions">
                      <Button type="button" variant="secondary" icon={<ImagePlus size={15} />} onClick={() => imageInput.current?.click()}>Enviar imagem</Button>
                      {user.profileImage ? <Button type="button" variant="ghost" icon={<Trash2 size={15} />} onClick={() => updateUser((current) => ({ ...current, profileImage: '' }))}>Remover</Button> : null}
                    </div>
                    <input ref={imageInput} type="file" accept="image/*" hidden onChange={handleImage} />
                  </div>
                </div>
                <div className="form-grid form-grid--2">
                  <Field label="Nome completo" htmlFor="settings-owner">
                    <Input id="settings-owner" value={user.ownerName} onChange={(event) => updateUser({ ...user, ownerName: event.target.value })} placeholder="Seu nome completo" />
                  </Field>
                  <Field label="E-mail da conta" required htmlFor="settings-email">
                    <Input id="settings-email" type="email" value={user.email} onChange={(event) => updateUser({ ...user, email: event.target.value })} placeholder="seu@email.com" />
                  </Field>
                  <Field label="Nome da empresa" required htmlFor="settings-company">
                    <Input id="settings-company" value={user.companyName} onChange={(event) => updateUser({ ...user, companyName: event.target.value })} placeholder="Nome da empresa" />
                  </Field>
                  <Field label="CPF / CNPJ" htmlFor="settings-document">
                    <Input id="settings-document" value={user.document} onChange={(event) => updateUser({ ...user, document: event.target.value })} placeholder="Documento da empresa" />
                  </Field>
                  <Field label="Chave Pix" htmlFor="settings-pix" hint="Opcional. Será usada nos modelos de mensagem.">
                    <Input id="settings-pix" value={user.pixKey} onChange={(event) => updateUser({ ...user, pixKey: event.target.value })} placeholder="Sua chave Pix" />
                  </Field>
                  <Field label="Telefone / WhatsApp" htmlFor="settings-phone">
                    <Input id="settings-phone" type="tel" value={user.phone} onChange={(event) => updateUser({ ...user, phone: event.target.value })} placeholder="(00) 00000-0000" />
                  </Field>
                  <Field label="Cidade" htmlFor="settings-city">
                    <Input id="settings-city" value={user.city} onChange={(event) => updateUser({ ...user, city: event.target.value })} placeholder="Sua cidade" />
                  </Field>
                  <Field label="Endereço completo" htmlFor="settings-address">
                    <Input id="settings-address" value={user.address} onChange={(event) => updateUser({ ...user, address: event.target.value })} placeholder="Rua, número, bairro, CEP" />
                  </Field>
                </div>
                <div className="form-actions form-actions--end settings-module-actions">
                  <Button type="button" variant="secondary" icon={<X size={15} />} onClick={cancelProfileChanges} disabled={busy}>Cancelar</Button>
                  <Button type="submit" variant="primary" icon={<Save size={15} />} loading={busy}>{busy ? 'Salvando...' : 'Salvar alterações'}</Button>
                </div>
                {error ? <p className="field__error">{error}</p> : null}
                {success ? <p className="field__hint">{success}</p> : null}
              </form>
            </Card>
          ) : null}

          {activeModule === 'notificacoes' ? <NotificationPreferences /> : null}

          {activeModule === 'seguranca' ? (
            <>
              <Card>
                <CardHeading title="Alterar senha" subtitle="Mantenha sua conta protegida." />
                <form onSubmit={changePassword}>
                  <div className="form-grid form-grid--2">
                    <Field label="Nova senha" required htmlFor="settings-password">
                      <Input id="settings-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" />
                    </Field>
                    <Field label="Confirmar nova senha" required htmlFor="settings-confirm-password">
                      <Input id="settings-confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Repita a nova senha" />
                    </Field>
                  </div>
                  <div className="form-actions settings-module-actions">
                    <Button type="submit" disabled={busy || password.length < 6 || password !== confirmPassword}>Alterar senha</Button>
                    {error ? <span className="field__error">{error}</span> : null}
                  </div>
                </form>
                <p className="settings-security-hint">Para redefinir a senha, utilize a opção “Esqueci minha senha” na tela de entrada.</p>
              </Card>
              <Card className="danger-zone">
                <CardHeading title="Sair da conta" subtitle="Encerre sua sessão neste dispositivo." action={<Badge tone="red" dot>Área de segurança</Badge>} />
                <div className="form-actions form-actions--end">
                  <Button variant="danger" icon={<LogOut size={15} />} onClick={() => void handleLogout()} disabled={busy}>Sair da conta</Button>
                </div>
              </Card>
            </>
          ) : null}

        </section>
      </div>
      {constructionModule ? (
        <div className="settings-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConstructionModule(null) }}>
          <section className="settings-construction-modal" role="dialog" aria-modal="true" aria-labelledby="settings-construction-title">
            <button className="settings-construction-modal__close" type="button" aria-label="Fechar" onClick={() => setConstructionModule(null)}><X size={18} /></button>
            <div className="settings-construction-modal__icon"><SlidersHorizontal size={24} /></div>
            <h2 id="settings-construction-title">{constructionModule}</h2>
            <p>Este recurso ainda está em construção. Estamos preparando esta área para disponibilizá-la em uma próxima atualização.</p>
            <Button type="button" variant="primary" onClick={() => setConstructionModule(null)}>Entendi</Button>
          </section>
        </div>
      ) : null}
    </>
  )
}