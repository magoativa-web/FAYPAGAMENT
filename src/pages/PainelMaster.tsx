import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { MessageCircle, MoreHorizontal, Pencil, RefreshCw, Trash2, Users } from 'lucide-react'
import { Button, Card, CardHeading, PageTitle } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

type Subscriber = { id:string; nome:string|null; email:string|null; whatsapp:string|null; created_at:string; plan_status:string; trial_ends_at:string|null; plan_expires_at:string|null; is_master:boolean }

const date = (v:string|null) => v ? new Date(v).toLocaleDateString('pt-BR') : '—'

export function PainelMaster(): ReactNode {
  const { referralCode } = useAuth()
  const [copied, setCopied] = useState(false)
  const [rows,setRows]=useState<Subscriber[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState<string|null>(null)
  const OFFICIAL_SITE_URL = 'https://faypagament.site'
  const link = `${OFFICIAL_SITE_URL}/cadastro?ref=${referralCode ?? ''}`

  const load=useCallback(async()=>{
    if(!supabase){setError('Banco de dados indisponível.');setLoading(false);return}
    setLoading(true);setError('')
    const {data,error}=await supabase.from('profiles').select('id,nome,email,whatsapp,created_at,plan_status,trial_ends_at,plan_expires_at,is_master').eq('is_master',false).order('created_at',{ascending:false})
    if(error)setError(error.message);else setRows((data??[]) as Subscriber[])
    setLoading(false)
  },[])
  useEffect(()=>{void load()},[load])

  const copy = async () => {try { await navigator.clipboard.writeText(link);setCopied(true);window.setTimeout(()=>setCopied(false),1800)}catch{setCopied(false)}}
  const act=async(row:Subscriber,action:string)=>{
    if(!supabase)return
    if(action==='edit'){
      const nome=window.prompt('Nome do cliente:',row.nome??'');if(nome===null)return
      const whatsapp=window.prompt('WhatsApp com DDD:',row.whatsapp??'');if(whatsapp===null)return
      const {error}=await supabase.from('profiles').update({nome,whatsapp}).eq('id',row.id)
      if(error)window.alert(error.message);else await load()
    }
    if(action==='renew'){
      const months=Number(window.prompt('Quantos meses deseja acrescentar? Digite 1, 3, 6 ou 12:', '1'))
      if(![1,3,6,12].includes(months))return
      setBusy(row.id)
      const {error}=await supabase.rpc('master_renew_profile',{target_user:row.id,months_to_add:months})
      setBusy(null)
      if(error)window.alert(error.message);else await load()
    }
    if(action==='delete'){
      if(!window.confirm(`Apagar o perfil de ${row.nome||row.email}? A conta de autenticação não será apagada por esta ação.`))return
      const {error}=await supabase.rpc('master_delete_profile',{target_user:row.id})
      if(error)window.alert(error.message);else await load()
    }
    if(action==='message'){
      const phone=(row.whatsapp??'').replace(/\D/g,'')
      if(!phone){window.alert('Este cadastro não possui WhatsApp.');return}
      window.open(`https://wa.me/55${phone}`,'_blank','noopener,noreferrer')
    }
  }

  return <>
    <PageTitle eyebrow="Administração" title="Painel Master" subtitle="Gerencie convites, cadastros e assinaturas dos clientes." />
    <div className="master-intro"><Users size={20}/><div><strong>Indicação com 3 dias grátis</strong><span>Quem criar uma conta pelo seu link começa automaticamente um período de teste de três dias.</span></div></div>
    <Card className="master-referral-card">
      <CardHeading title="Seu link de indicação" subtitle="Compartilhe este endereço para novos usuários criarem uma conta." />
      <div className="master-link-row"><span>{link}</span></div>
      <Button onClick={copy}>{copied?'Link copiado':'Copiar link de cadastro'}</Button>
    </Card>
    <Card className="master-subscribers">
      <CardHeading title="Clientes e assinaturas" subtitle="Contas cadastradas, períodos de teste e vencimentos." />
      {error?<p className="master-error">{error}</p>:null}
      {loading?<p className="master-empty">Carregando cadastros...</p>:rows.length===0?<p className="master-empty">Ainda não há clientes cadastrados. Os novos cadastros aparecerão aqui.</p>:(
        <div className="table-wrap"><table className="table master-table"><thead><tr><th>Nome</th><th>WhatsApp</th><th>E-mail</th><th>Cadastro</th><th>Vencimento</th><th>Ações</th></tr></thead>
          <tbody>{rows.map(row=><tr key={row.id}>
            <td><strong>{row.nome||'—'}</strong></td><td>{row.whatsapp||'—'}</td><td>{row.email||'—'}</td><td>{date(row.created_at)}</td><td>{date(row.plan_expires_at??row.trial_ends_at)}</td>
            <td><select className="input master-action-select" aria-label={`Ações para ${row.nome||row.email}`} value="" disabled={busy===row.id} onChange={e=>{const v=e.target.value;e.target.value='';if(v)void act(row,v)}}>
              <option value="">Ações</option><option value="edit">Editar</option><option value="renew">Renovar</option><option value="delete">Apagar perfil</option><option value="message">Enviar mensagem</option>
            </select></td>
          </tr>)}</tbody>
        </table></div>
      )}
      <div className="master-table-footer"><Button variant="secondary" size="sm" onClick={()=>void load()}>Atualizar lista</Button></div>
    </Card>
  </>
}
