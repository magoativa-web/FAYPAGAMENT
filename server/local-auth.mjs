import pg from 'pg'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'
import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '.env') })

const { Pool } = pg
let pool
const secret = process.env.FAY_JWT_SECRET
function db() {
  if (!pool) {
    if (!process.env.FAY_DATABASE_URL || !secret) throw new Error('Banco local não configurado.')
    pool = new Pool({ connectionString: process.env.FAY_DATABASE_URL, max: 10, idleTimeoutMillis: 30000 })
  }
  return pool
}
export function getLocalPool() { return db() }
function tokenFor(user) {
  return jwt.sign({ sub: user.id }, secret, { expiresIn: '30d', issuer: 'faypagament' })
}
function publicUser(row) {
  return { id: row.id, email: row.email, user_metadata: row.raw_user_meta_data || {} }
}
function profile(row) {
  return { id: row.id, nome: row.nome, email: row.email, whatsapp: row.whatsapp, is_master: !!row.is_master, plan_status: row.plan_status, trial_ends_at: row.trial_ends_at, plan_expires_at: row.plan_expires_at, referral_code: row.referral_code }
}
export function installLocalAuth(app) {
  app.post('/api/auth/login', async (req,res) => {
    try {
      const identifier=String(req.body?.identifier||'').trim()
      const password=String(req.body?.password||'')
      const digits=identifier.replace(/\D/g,'')
      const email=/^\d{10,11}$/.test(digits)?digits+'@contas.faypagament.site':identifier.toLowerCase()
      const result=await db().query('select id,email,encrypted_password,raw_user_meta_data from auth.users where lower(email)=lower($1)',[email])
      const user=result.rows[0]
      if(!user || !user.encrypted_password || !(await bcrypt.compare(password,user.encrypted_password))) return res.status(401).json({error:'WhatsApp/e-mail ou senha incorretos.'})
      const p=await db().query('select * from public.profiles where id=$1',[user.id])
      if(!p.rows[0]) return res.status(403).json({error:'Perfil não encontrado.'})
      const token=tokenFor(user)
      return res.json({token,user:publicUser(user),profile:profile(p.rows[0])})
    } catch(e) { console.error('[local-auth] login:',e.message); return res.status(503).json({error:'Não foi possível acessar o banco local.'}) }
  })
  app.post('/api/auth/register', async(req,res)=>{
    const digits=String(req.body?.whatsapp||'').replace(/\D/g,'')
    const nome=String(req.body?.nome||'').trim()
    const password=String(req.body?.password||'')
    const typedEmail=String(req.body?.email||'').trim().toLowerCase()
    const email=typedEmail||digits+'@contas.faypagament.site'
    const referralCode=String(req.body?.referral_code||'').trim()
    if(!/^\d{10,11}$/.test(digits)||nome.split(/\s+/).length<2||password.length<8) return res.status(400).json({error:'Confira nome, WhatsApp com DDD e senha de pelo menos 8 caracteres.'})
    try {
      const id=crypto.randomUUID(), hash=await bcrypt.hash(password,10), referral=crypto.randomBytes(6).toString('hex')
      const client=await db().connect()
      try {
        await client.query('begin')
        await client.query("insert into auth.users(id,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values($1,$2,$3,now(),$4::jsonb,now(),now())",[id,email,hash,JSON.stringify({nome,whatsapp:digits})])
        const referrer=referralCode ? (await client.query('select id from public.profiles where referral_code=$1',[referralCode])).rows[0]?.id || null : null
        await client.query("insert into public.profiles(id,nome,email,whatsapp,is_master,plan_status,created_at,trial_started_at,trial_ends_at,referral_code,referred_by) values($1,$2,$3,$4,false,'trial',now(),now(),now()+interval '7 days',$5,$6)",[id,nome,email,digits,referral,referrer])
        await client.query("insert into public.user_data(user_id,data) values($1,'{}'::jsonb)",[id])
        await client.query('commit')
      } catch(e) { await client.query('rollback'); if(e.code==='23505') return res.status(409).json({error:'Já existe uma conta com esse WhatsApp ou e-mail.'}); throw e } finally { client.release() }
      const user={id,email,raw_user_meta_data:{nome,whatsapp:digits}}
      const p=(await db().query('select * from public.profiles where id=$1',[id])).rows[0]
      return res.status(201).json({token:tokenFor(user),user:publicUser(user),profile:profile(p)})
    } catch(e) { console.error('[local-auth] register:',e.message); return res.status(503).json({error:'Não foi possível concluir o cadastro.'}) }
  })
  app.get('/api/auth/me', async(req,res)=>{
    try { const h=String(req.headers.authorization||'').replace(/^Bearer\s+/i,''); const claims=jwt.verify(h,secret,{issuer:'faypagament'}); const r=await db().query('select u.id,u.email,u.raw_user_meta_data,p.* from auth.users u join public.profiles p on p.id=u.id where u.id=$1',[claims.sub]); if(!r.rows[0]) return res.status(401).json({error:'Sessão inválida.'}); return res.json({user:publicUser(r.rows[0]),profile:profile(r.rows[0])}) } catch { return res.status(401).json({error:'Sessão inválida ou expirada.'}) }
  })
  app.patch('/api/auth/password', async(req,res)=>{
    try { const claims=jwt.verify(String(req.headers.authorization||'').replace(/^Bearer\s+/i,''),secret,{issuer:'faypagament'}); const password=String(req.body?.password||''); if(password.length<8) return res.status(400).json({error:'A senha deve ter no mínimo 8 caracteres.'}); await db().query('update auth.users set encrypted_password=$1,updated_at=now() where id=$2',[await bcrypt.hash(password,10),claims.sub]); return res.json({ok:true}) } catch { return res.status(401).json({error:'Sessão inválida.'}) }
  })
  app.get('/api/data/user_data', async(req,res)=>withUser(req,res,async(id)=>{const r=await db().query('select user_id,data,updated_at from public.user_data where user_id=$1',[id]);res.json({data:r.rows[0]||null})}))
  app.put('/api/data/user_data', async(req,res)=>withUser(req,res,async(id)=>{const data=req.body?.data;if(!data||typeof data!=='object') return res.status(400).json({error:'Dados inválidos.'});const r=await db().query('insert into public.user_data(user_id,data,updated_at) values($1,$2::jsonb,now()) on conflict(user_id) do update set data=excluded.data,updated_at=now() returning user_id,data,updated_at',[id,JSON.stringify(data)]);res.json({data:r.rows[0]})}))
  app.get('/api/data/clientes', async(req,res)=>withUser(req,res,async(id)=>{const r=await db().query('select * from public.clientes where user_id=$1 order by created_at desc',[id]);res.json({data:r.rows})}))
  app.post('/api/data/clientes', async(req,res)=>withUser(req,res,async(id)=>{const x=req.body||{};const r=await db().query('insert into public.clientes(id,user_id,nome,cpf,telefone,email,endereco,observacoes,created_at,updated_at) values(coalesce($1::uuid,gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8,coalesce($9::timestamptz,now()),now()) on conflict(id) do update set nome=excluded.nome,cpf=excluded.cpf,telefone=excluded.telefone,email=excluded.email,endereco=excluded.endereco,observacoes=excluded.observacoes,updated_at=now() where public.clientes.user_id=$2 returning *',[x.id||null,id,x.nome||'',x.cpf||'',x.telefone||'',x.email||'',x.endereco||'',x.observacoes||'',x.created_at||null]);if(!r.rows[0]) return res.status(403).json({error:'Cliente não pertence a esta conta.'});res.json({data:r.rows[0]})}))
  app.patch('/api/data/clientes/:id', async(req,res)=>withUser(req,res,async(id)=>{const allowed={nome:'nome',cpf:'cpf',telefone:'telefone',email:'email',endereco:'endereco',observacoes:'observacoes',cidade:'cidade',arquivado_em:'arquivado_em',excluido_em:'excluido_em'};const fields=Object.keys(allowed).filter(k=>Object.prototype.hasOwnProperty.call(req.body||{},k));if(!fields.length)return res.status(400).json({error:'Nenhum campo válido informado.'});const values=fields.map(k=>req.body[k]);const sets=fields.map((k,i)=>`${allowed[k]}=$${i+1}`).concat('updated_at=now()');values.push(req.params.id,id);const r=await db().query(`update public.clientes set ${sets.join(',')} where id=$${values.length-1} and user_id=$${values.length} returning *`,values);if(!r.rows[0])return res.status(404).json({error:'Cliente não encontrado.'});res.json({data:r.rows[0]})}))
  app.delete('/api/data/clientes/:id', async(req,res)=>withUser(req,res,async(id)=>{await db().query('delete from public.clientes where id=$1 and user_id=$2',[req.params.id,id]);res.json({ok:true})}))
  app.get('/api/data/profiles', async(req,res)=>withUser(req,res,async(id)=>{const me=await db().query('select is_master from public.profiles where id=$1',[id]);if(me.rows[0]?.is_master){const r=await db().query('select * from public.profiles order by created_at desc');return res.json({data:r.rows})}const r=await db().query('select * from public.profiles where id=$1',[id]);res.json({data:r.rows})}))
  app.post('/api/public/referrer-name', async(req,res)=>{try{const code=String(req.body?.p_referral_code||'').trim();if(code.length<4||code.length>64)return res.json({data:null});const r=await db().query("select nullif(btrim(nome),'') as nome from public.profiles where referral_code=$1 limit 1",[code]);return res.json({data:r.rows[0]?.nome??null})}catch(e){console.error('[local-api] referrer lookup:',e.message);return res.status(503).json({error:'Não foi possível validar o código de indicação.'})}})
  app.post('/api/rpc/:name', async(req,res)=>withUser(req,res,async(id)=>{
    const args=req.body||{}
    if(req.params.name==='get_referrer_name'){const code=String(args.p_referral_code||'').trim();const r=await db().query("select nullif(btrim(nome),'') as nome from public.profiles where referral_code=$1 and length($1) between 4 and 64 limit 1",[code]);return res.json({data:r.rows[0]?.nome??null})}
    if(req.params.name==='get_referral_dashboard'){const r=await db().query(`select p.referral_code,(select count(*)::int from public.profiles x where x.referred_by=p.id) as invited_count,(select count(*)::int from public.profiles x where x.referred_by=p.id and x.plan_status='active' and x.plan_expires_at>now()) as active_count,(select coalesce(sum(months_rewarded),0)::int from public.referral_rewards where referrer_user_id=p.id) as months_earned,coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',coalesce(nullif(x.nome,''),'Indicação'),'created_at',x.created_at,'status',case when x.plan_status='active' and x.plan_expires_at>now() then 'active' when x.trial_ends_at>now() then 'trial' else 'inactive' end,'rewarded',exists(select 1 from public.referral_rewards rr where rr.referred_user_id=x.id)) order by x.created_at desc) from public.profiles x where x.referred_by=p.id),'[]'::jsonb) as referrals from public.profiles p where p.id=$1`,[id]);return res.json({data:r.rows[0]||null})}
    if(!['master_renew_profile','master_delete_profile'].includes(req.params.name))return res.status(404).json({error:'Função não encontrada.'})
    const master=await db().query('select is_master from public.profiles where id=$1',[id]);if(!master.rows[0]?.is_master)return res.status(403).json({error:'Acesso negado.'})
    const target=String(args.target_user||'');if(!target)return res.status(400).json({error:'Conta de destino não informada.'})
    if(req.params.name==='master_delete_profile'){const client=await db().connect();try{await client.query('begin');const exists=await client.query('select id from public.profiles where id=$1 and is_master=false for update',[target]);if(!exists.rowCount){await client.query('rollback');return res.status(404).json({error:'Conta não encontrada ou não pode ser excluída.'})}await client.query('delete from public.referral_rewards where referrer_user_id=$1 or referred_user_id=$1',[target]);await client.query('update public.profiles set referred_by=null where referred_by=$1',[target]);await client.query('delete from public.profiles where id=$1 and is_master=false',[target]);await client.query('commit');return res.json({data:null})}catch(e){await client.query('rollback');throw e}finally{client.release()}}
    const months=Number(args.months_to_add);if(![1,3,6,12].includes(months))return res.status(400).json({error:'Período inválido.'})
    const r=await db().query(`update public.profiles set plan_status='active',plan_expires_at=(((greatest(coalesce(plan_expires_at,now()),now()) at time zone 'America/Sao_Paulo')::date + make_interval(months=>$2))::date + time '23:59:59.999') at time zone 'America/Sao_Paulo',trial_ends_at=null,plan_months=$2 where id=$1 and is_master=false returning plan_expires_at`,[target,months]);if(!r.rows[0])return res.status(404).json({error:'Conta não encontrada.'});return res.json({data:r.rows[0].plan_expires_at})
  }))
  app.post('/api/functions/:name', async(req,res)=>withUser(req,res,async(id)=>{
    if(req.params.name!=='master-update-client')return res.status(404).json({error:'Função não encontrada.'})
    const master=await db().query('select is_master from public.profiles where id=$1',[id]);if(!master.rows[0]?.is_master)return res.status(403).json({error:'Acesso negado.'})
    const b=req.body||{}, target=String(b.targetUser||'');if(!target)return res.status(400).json({error:'Conta não informada.'})
    const nome=String(b.nome||'').trim(),whatsapp=String(b.whatsapp||'').replace(/\D/g,''),email=String(b.email||'').trim().toLowerCase()
    if(!nome||!/^\d{10,11}$/.test(whatsapp)||!email.includes('@'))return res.status(400).json({error:'Confira nome, WhatsApp e e-mail.'})
    const client=await db().connect();try{await client.query('begin');const r=await client.query('update public.profiles set nome=$2,whatsapp=$3,email=$4 where id=$1 and is_master=false returning id',[target,nome,whatsapp,email]);if(!r.rowCount){await client.query('rollback');return res.status(404).json({error:'Conta não encontrada.'})}await client.query("update auth.users set email=$2,raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('nome',$3,'whatsapp',$4),updated_at=now() where id=$1",[target,email,nome,whatsapp]);if(b.expirationDate){const d=String(b.expirationDate);if(!/^\d{4}-\d{2}-\d{2}$/.test(d))throw new Error('Data de vencimento inválida.');await client.query(`update public.profiles set plan_expires_at=($2::date + time '23:59:59.999') at time zone 'America/Sao_Paulo',plan_status='active',trial_ends_at=null where id=$1`,[target,d])}await client.query('commit');return res.json({data:{ok:true}})}catch(e){await client.query('rollback');throw e}finally{client.release()}
  }))
}
async function withUser(req,res,fn) {
  try { const claims=jwt.verify(String(req.headers.authorization||'').replace(/^Bearer\s+/i,''),secret,{issuer:'faypagament'}); await fn(claims.sub) }
  catch(e) { if(e.name==='JsonWebTokenError'||e.name==='TokenExpiredError') return res.status(401).json({error:'Sessão inválida.'}); console.error('[local-api]',e.message); if(!res.headersSent) res.status(503).json({error:'Falha no banco local.'}) }
}

export async function authenticateLocalToken(req,res,next) {
  try {
    const header=String(req.headers.authorization||'')
    const token=header.replace(/^Bearer\s+/i,'')
    const claims=jwt.verify(token,secret,{issuer:'faypagament'})
    const r=await db().query('select id,email,raw_user_meta_data from auth.users where id=$1',[claims.sub])
    if(!r.rows[0]) return res.status(401).json({ok:false,error:'Sessão inválida.'})
    const p=await db().query('select is_master from public.profiles where id=$1',[claims.sub])
    if(!p.rows[0]) return res.status(403).json({ok:false,error:'Perfil não encontrado.'})
    req.user={...publicUser(r.rows[0]),is_master:!!p.rows[0].is_master}
    return next()
  } catch { return res.status(401).json({ok:false,error:'Sessão inválida ou expirada.'}) }
}