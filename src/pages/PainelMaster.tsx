import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, Clock3, MessageCircle, Pencil, RefreshCw, Trash2, UserCheck, UserX, Users, X } from 'lucide-react'
import { Button, Card, CardHeading, PageTitle, StatCard } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

type Subscriber = { id:string; nome:string|null; email:string|null; whatsapp:string|null; created_at:string; plan_status:string; trial_started_at:string|null; trial_ends_at:string|null; plan_expires_at:string|null; plan_months:number|null; is_master:boolean }
type Plan = { months:number; name:string; price:string; term:string }

const plans:Plan[] = [
  {months:1,name:'Mensal',price:'R$ 40,00',term:'1 mês'},
  {months:3,name:'Trimestral',price:'R$ 110,00',term:'3 meses'},
  {months:6,name:'Semestral',price:'R$ 190,00',term:'6 meses'},
  {months:12,name:'Anual',price:'R$ 320,00',term:'12 meses'},
]
const date = (v:string|null) => v ? new Date(v).toLocaleDateString('pt-BR') : '—'
const dateTime = (v:string|null) => v ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(v)) : '—'
const dateInputValue = (v:string|null) => { if(!v)return ''; const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(v)); const part=(type:string)=>parts.find(item=>item.type===type)?.value??''; return part('year')+'-'+part('month')+'-'+part('day') }

function subscriberStatus(row:Subscriber):{label:string; tone:'active'|'attention'|'expired'|'inactive'} {
  const inactiveStatuses=['inactive','inativo','cancelled','canceled','suspended','suspenso','disabled','blocked','bloqueado']
  if(inactiveStatuses.includes((row.plan_status??'').toLowerCase())) return {label:'Inativo',tone:'inactive'}
  const now=Date.now()
  const trial=row.plan_status==='trial'
  const expiryValue=trial ? row.trial_ends_at : row.plan_expires_at
  const expiry=expiryValue ? new Date(expiryValue).getTime() : 0
  if(row.plan_status==='expired' || !expiry || expiry<=now) return {label:'Vencido',tone:'expired'}
  if(trial || expiry-now<=3*24*60*60*1000) return {label:trial?'Em teste':'A vencer',tone:'attention'}
  return {label:'Ativo',tone:'active'}
}

export function PainelMaster(): ReactNode {
  const { referralCode } = useAuth()
  const [copied, setCopied] = useState(false)
  const [rows,setRows]=useState<Subscriber[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState<string|null>(null)
  const [renewTarget,setRenewTarget]=useState<Subscriber|null>(null)
  const [editTarget,setEditTarget]=useState<Subscriber|null>(null)
  const [editNome,setEditNome]=useState('')
  const [editWhatsapp,setEditWhatsapp]=useState('')
  const [editEmail,setEditEmail]=useState('')
  const [editExpiryDate,setEditExpiryDate]=useState('')
  const [editPlanMonths,setEditPlanMonths]=useState<number|null>(null)
  const [deleteTarget,setDeleteTarget]=useState<Subscriber|null>(null)
  const [selectedPlan,setSelectedPlan]=useState<number>(1)
  const OFFICIAL_SITE_URL = 'https://faypagament.site'
  const link = `${OFFICIAL_SITE_URL}/cadastro?ref=${referralCode ?? ''}`

  // A consulta da tabela profiles não filtra referral_code: inclui todos os cadastros
  // do site, independentemente de terem usado o link de indicação.
  const metrics = rows.reduce((totals,row)=>{
    const status=subscriberStatus(row)
    totals.total+=1
    if(status.tone==='active') totals.active+=1
    if(row.plan_status==='trial' && status.tone==='attention') totals.trial+=1
    if(status.tone==='inactive') totals.inactive+=1
    if(status.tone==='expired') totals.expired+=1
    return totals
  },{total:0,active:0,trial:0,inactive:0,expired:0})

  const load=useCallback(async(silent=false)=>{
    if(!supabase){setError('Banco de dados indisponível.');if(!silent)setLoading(false);return}
    if(!silent){setLoading(true);setError('')}
    const {data,error}=await supabase.from('profiles').select('id,nome,email,whatsapp,created_at,plan_status,trial_started_at,trial_ends_at,plan_expires_at,plan_months,is_master').eq('is_master',false).order('created_at',{ascending:false})
    if(error)setError(error.message);else setRows((data??[]) as Subscriber[])
    if(!silent)setLoading(false)
  },[])
  useEffect(()=>{void load()},[load])
  useEffect(()=>{
    const refreshWhenReturning=()=>{if(document.visibilityState==='visible')void load(true)}
    window.addEventListener('focus',refreshWhenReturning)
    document.addEventListener('visibilitychange',refreshWhenReturning)
    return ()=>{
      window.removeEventListener('focus',refreshWhenReturning)
      document.removeEventListener('visibilitychange',refreshWhenReturning)
    }
  },[load])

  const copy = async () => {try { await navigator.clipboard.writeText(link);setCopied(true);window.setTimeout(()=>setCopied(false),1800)}catch{setCopied(false)}}
  const edit = (row:Subscriber)=>{
    setEditNome(row.nome??'')
    setEditWhatsapp(row.whatsapp??'')
    setEditEmail(row.email??'')
    setEditExpiryDate(dateInputValue(row.plan_expires_at??row.trial_ends_at))
    setEditPlanMonths(null)
    setEditTarget(row)
  }
  const updateClientDetails = async()=>{
    if(!supabase||!editTarget)return null
    const {data,error}=await supabase.functions.invoke('master-update-client',{body:{
      targetUser:editTarget.id,
      nome:editNome.trim(),
      whatsapp:editWhatsapp.trim(),
      email:editEmail.trim(),
      expirationDate:editExpiryDate,
    }})
    if(error)throw new Error(error.message||'Não foi possível atualizar o cadastro.')
    if(data?.error)throw new Error(data.error)
    return data
  }
  const saveEdit = async()=>{
    if(!supabase||!editTarget)return
    setBusy(editTarget.id)
    try{
      await updateClientDetails()
      setEditTarget(null)
      await load()
    }catch(error){
      window.alert(error instanceof Error?error.message:'Não foi possível salvar os dados do cliente.')
    }finally{setBusy(null)}
  }
  const saveEditAndRenew = async()=>{
    if(!supabase||!editTarget)return
    if(!editPlanMonths){window.alert('Selecione o período de renovação.');return}
    setBusy(editTarget.id)
    try{
      await updateClientDetails()
      const renewalResult=await supabase.rpc('master_renew_profile',{target_user:editTarget.id,months_to_add:editPlanMonths})
      if(renewalResult.error)throw new Error('Os dados do cliente foram salvos, mas a renovação não foi concluída: '+renewalResult.error.message)
      setEditTarget(null)
      await load()
    }catch(error){
      window.alert(error instanceof Error?error.message:'Não foi possível salvar os dados do cliente.')
      await load()
    }finally{setBusy(null)}
  }
  const renew = async()=>{
    if(!supabase||!renewTarget)return
    setBusy(renewTarget.id)
    const {error}=await supabase.rpc('master_renew_profile',{target_user:renewTarget.id,months_to_add:selectedPlan})
    setBusy(null)
    if(error){window.alert(error.message);return}
    setRenewTarget(null)
    await load()
  }
  const removeProfile = async()=>{
    if(!supabase||!deleteTarget)return
    setBusy(deleteTarget.id)
    const {error}=await supabase.rpc('master_delete_profile',{target_user:deleteTarget.id})
    setBusy(null)
    if(error){window.alert(error.message);return}
    setDeleteTarget(null)
    await load()
  }
  const message = (row:Subscriber)=>{
    const phone=(row.whatsapp??'').replace(/\D/g,'')
    if(!phone){window.alert('Este cadastro não possui WhatsApp.');return}
    const fullPhone=phone.startsWith('55')?phone:`55${phone}`
    window.open(`https://wa.me/${fullPhone}`,'_blank','noopener,noreferrer')
  }

  return <>
    <PageTitle eyebrow="Administração" title="Painel Master" subtitle="Gerencie convites, cadastros e assinaturas dos clientes." />
    <Card className="master-referral-card master-referral-combined">
      <div className="master-intro"><Users size={20}/><div><strong>Indicação com 3 dias grátis</strong><span>Quem criar uma conta pelo seu link começa automaticamente um período de teste de três dias.</span></div></div>
      <CardHeading title="Seu link de indicação" subtitle="Compartilhe este endereço para novos usuários criarem uma conta." />
      <div className="master-link-row"><span>{link}</span><Button variant="primary" size="sm" onClick={copy}>{copied?'Link copiado':'Copiar link de cadastro'}</Button></div>
    </Card>
    <div className="master-metrics" aria-label="Resumo de todos os cadastros">
      <StatCard label="Total de clientes" value={loading?'—':String(metrics.total)} icon={<Users size={17}/>} tone="blue" hint="Todos os cadastros do site"/>
      <StatCard label="Clientes ativos" value={loading?'—':String(metrics.active)} icon={<UserCheck size={17}/>} tone="emerald" hint="Assinaturas ativas"/>
      <StatCard label="Em teste" value={loading?'—':String(metrics.trial)} icon={<Clock3 size={17}/>} tone="gold" hint="Período gratuito"/>
      <StatCard label="Inativos" value={loading?'—':String(metrics.inactive)} icon={<UserX size={17}/>} tone="violet" hint="Contas desativadas"/>
      <StatCard label="Vencidos" value={loading?'—':String(metrics.expired)} icon={<AlertTriangle size={17}/>} tone="red" hint="Teste ou plano vencido"/>
    </div>
    <Card className="master-subscribers">
      <CardHeading title="Clientes e assinaturas" subtitle="Contas cadastradas, períodos de teste e vencimentos." />
      {error?<p className="master-error">{error}</p>:null}
      {loading?<p className="master-empty">Carregando cadastros...</p>:rows.length===0?<p className="master-empty">Ainda não há clientes cadastrados. Os novos cadastros aparecerão aqui.</p>:(
        <div className="table-wrap"><table className="table master-table"><thead><tr><th>Nome</th><th>WhatsApp</th><th>E-mail</th><th>Cadastro</th><th>Vencimento</th><th>Status</th><th>Ações</th></tr></thead>
          <tbody>{rows.map(row=><tr key={row.id}>
            <td><strong>{row.nome||'—'}</strong></td><td>{row.whatsapp||'—'}</td><td>{row.email||'—'}</td><td>{date(row.created_at)}</td><td>{date(row.plan_expires_at??row.trial_ends_at)}</td>
            <td><span className={`master-status master-status--${subscriberStatus(row).tone}`}>{subscriberStatus(row).label}</span></td>
            <td className="master-actions-cell">
              <div className="master-action-icons">
                <button type="button" className="master-action-icon master-action-icon--edit" title="Editar" aria-label="Editar" disabled={busy===row.id} onClick={()=>void edit(row)}><Pencil size={17}/></button>
                <button type="button" className="master-action-icon master-action-icon--renew" title="Renovar" aria-label="Renovar" disabled={busy===row.id} onClick={()=>{setSelectedPlan(1);setRenewTarget(row)}}><RefreshCw size={17}/></button>
                <button type="button" className="master-action-icon master-action-icon--message" title="Enviar mensagem" aria-label="Enviar mensagem" disabled={busy===row.id} onClick={()=>message(row)}><MessageCircle size={17}/></button>
                <button type="button" className="master-action-icon master-action-icon--delete" title="Apagar perfil" aria-label="Apagar perfil" disabled={busy===row.id} onClick={()=>setDeleteTarget(row)}><Trash2 size={17}/></button>
              </div>
            </td>
          </tr>)}</tbody>
        </table></div>
      )}
      <div className="master-table-footer"><Button variant="secondary" size="sm" onClick={()=>void load()}>Atualizar lista</Button></div>
    </Card>

    {editTarget&&<div className="modal-backdrop master-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&busy!==editTarget.id)setEditTarget(null)}}>
      <section className="modal master-action-modal master-edit-modal" role="dialog" aria-modal="true" aria-labelledby="master-edit-title">
        <header className="modal__header"><div><h2 id="master-edit-title">Editar cliente e assinatura</h2><p>{editTarget.email||'Cadastro sem e-mail informado'}</p></div><button type="button" className="modal__close" aria-label="Fechar" disabled={busy===editTarget.id} onClick={()=>setEditTarget(null)}><X size={20}/></button></header>
        <div className="modal__body">
          <div className="master-edit-grid">
            <label className="master-edit-field"><span>Nome do cliente</span><input value={editNome} onChange={e=>setEditNome(e.target.value)} placeholder="Nome completo"/></label>
            <label className="master-edit-field"><span>WhatsApp com DDD</span><input value={editWhatsapp} onChange={e=>setEditWhatsapp(e.target.value)} placeholder="(00) 00000-0000"/></label>
            <label className="master-edit-field"><span>E-mail de acesso</span><input type="email" value={editEmail} onChange={e=>setEditEmail(e.target.value)} placeholder="cliente@exemplo.com" required autoComplete="email"/><small>Atualiza também o e-mail usado para entrar na conta.</small></label>
            <label className="master-edit-field"><span>Data de vencimento</span><input type="date" value={editExpiryDate} onChange={e=>setEditExpiryDate(e.target.value)}/><small>O vencimento será definido para 23h59 (horário de Brasília). Deixe em branco para manter a data atual.</small></label>
          </div>
          <div className="master-edit-details">
            <div><span>Identificador do cadastro</span><strong>{editTarget.id}</strong></div>
            <div><span>Data de cadastro</span><strong>{dateTime(editTarget.created_at)}</strong></div>
            <div><span>Início do teste</span><strong>{dateTime(editTarget.trial_started_at)}</strong></div>
            <div><span>Vencimento atual (até 23h59)</span><strong>{dateTime(editTarget.plan_expires_at??editTarget.trial_ends_at)}</strong></div>
            <div><span>Status da assinatura</span><strong>{subscriberStatus(editTarget).label}</strong></div>
          </div>
          <div className="master-edit-renew">
            <div><strong>Renovar plano</strong><small>O novo vencimento será calculado pelo período selecionado e encerrará às 23h59.</small></div>
            <div className="master-plan-options">{plans.map(plan=><button type="button" key={plan.months} className={`master-plan-option ${editPlanMonths===plan.months?'is-selected':''} ${editTarget.plan_months===plan.months?'is-current':''}`} onClick={()=>setEditPlanMonths(plan.months)}>
              <span className="master-plan-radio">{editPlanMonths===plan.months?'✓':''}</span><span><strong>{plan.name}</strong><small>{plan.term}</small>{editTarget.plan_months===plan.months?<em className="master-plan-current">Plano atual</em>:null}</span><b>{plan.price}</b>
            </button>)}</div>
          </div>
        </div>
        <footer className="modal__footer"><Button variant="secondary" onClick={()=>setEditTarget(null)} disabled={busy===editTarget.id}>Cancelar</Button><Button variant="secondary" onClick={()=>void saveEdit()} disabled={busy===editTarget.id}>{busy===editTarget.id?'Salvando...':'Salvar dados'}</Button><Button onClick={()=>void saveEditAndRenew()} disabled={busy===editTarget.id||editPlanMonths===null}>{busy===editTarget.id?'Processando...':'Salvar e renovar'}</Button></footer>
      </section>
    </div>}
    {renewTarget&&<div className="modal-backdrop master-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setRenewTarget(null)}}>
      <section className="modal master-action-modal" role="dialog" aria-modal="true" aria-labelledby="master-renew-title">
        <header className="modal__header"><div><h2 id="master-renew-title">Renovar assinatura</h2><p>Cliente: {renewTarget.nome||renewTarget.email}</p></div><button type="button" className="modal__close" aria-label="Fechar" onClick={()=>setRenewTarget(null)}><X size={20}/></button></header>
        <div className="modal__body">
          <div className="master-renew-notice"><RefreshCw size={18}/><span><strong>Renovação administrativa</strong>Esta ação libera o período escolhido sem gerar cobrança ou exigir pagamento do cliente. Use somente quando desejar conceder a renovação.</span></div>
          <div className="master-plan-options">{plans.map(plan=><button type="button" key={plan.months} className={`master-plan-option ${selectedPlan===plan.months?'is-selected':''}`} onClick={()=>setSelectedPlan(plan.months)}>
            <span className="master-plan-radio">{selectedPlan===plan.months?'✓':''}</span><span><strong>{plan.name}</strong><small>{plan.term}</small></span><b>{plan.price}</b>
          </button>)}</div>
        </div>
        <footer className="modal__footer"><Button variant="secondary" onClick={()=>setRenewTarget(null)}>Cancelar</Button><Button onClick={()=>void renew()} disabled={busy===renewTarget.id}>{busy===renewTarget.id?'Renovando...':'Confirmar renovação'}</Button></footer>
      </section>
    </div>}

    {deleteTarget&&<div className="modal-backdrop master-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDeleteTarget(null)}}>
      <section className="modal master-action-modal master-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="master-delete-title">
        <header className="modal__header"><div><h2 id="master-delete-title">Confirmar exclusão</h2><p>Esta ação exige sua confirmação.</p></div><button type="button" className="modal__close" aria-label="Fechar" onClick={()=>setDeleteTarget(null)}><X size={20}/></button></header>
        <div className="modal__body"><p>Tem certeza de que deseja apagar o perfil de <strong>{deleteTarget.nome||deleteTarget.email}</strong>?</p><p className="master-delete-warning">Atenção: esta ação apaga o perfil no FayPagament, mas não remove a conta de autenticação do usuário.</p></div>
        <footer className="modal__footer"><Button variant="secondary" onClick={()=>setDeleteTarget(null)}>Cancelar</Button><Button variant="danger" onClick={()=>void removeProfile()} disabled={busy===deleteTarget.id}>{busy===deleteTarget.id?'Apagando...':'Sim, apagar perfil'}</Button></footer>
      </section>
    </div>}
  </>
}
