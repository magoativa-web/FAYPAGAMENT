import { useState, type ReactNode } from 'react'
import { Copy, Check, Users, Gift, Link as LinkIcon } from 'lucide-react'
import { Button, Card, CardHeading, PageTitle } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export function PainelMaster(): ReactNode {
  const { referralCode } = useAuth()
  const [copied, setCopied] = useState(false)
  const OFFICIAL_SITE_URL = 'https://faypagament.site'
  const link = `${OFFICIAL_SITE_URL}/cadastro?ref=${referralCode ?? ''}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 1800) } catch { setCopied(false) }
  }
  return <>
    <PageTitle eyebrow="Administração" title="Painel Master" subtitle="Gerencie convites e acompanhe os cadastros que chegam pelo seu link." />
    <div className="master-intro"><Gift size={20}/><div><strong>Indicação com 3 dias grátis</strong><span>Quem criar uma conta pelo seu link começa automaticamente um período de teste de três dias.</span></div></div>
    <Card className="master-referral-card">
      <CardHeading title="Seu link de indicação" subtitle="Compartilhe este endereço para novos usuários criarem uma conta." />
      <div className="master-link-row"><LinkIcon size={18}/><span>{link}</span></div>
      <Button onClick={copy} icon={copied ? <Check size={16}/> : <Copy size={16}/>}>{copied ? 'Link copiado' : 'Copiar link de cadastro'}</Button>
    </Card>
    <div className="master-info-grid">
      <Card><div className="master-info-icon"><Users size={20}/></div><strong>Cadastro por indicação</strong><p>O código de indicação é associado ao novo perfil durante o cadastro.</p></Card>
      <Card><div className="master-info-icon"><Gift size={20}/></div><strong>Teste grátis</strong><p>O período de teste começa no cadastro e dura três dias corridos.</p></Card>
    </div>
  </>
}
