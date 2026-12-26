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
    if(!/^\d{10,11}$/.test(digits)||nome.split(/\s+/).length<2||password.length<8) return res.status(400).json({error:'Confira nome, WhatsApp com DDD e senha de pelo menos 8 caracteres.'})
    try {
      const id=crypto.randomUUID(), hash=await bcrypt.hash(password,10), referral=crypto.randomBytes(6).toString('hex')
      const client=await db().connect()
      try {
        await client.query('begin')
        await client.query("insert into auth.users(id,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values($1,$2,$3,now(),$4::jsonb,now(),now())",[id,email,hash,JSON.stringify({nome,whatsapp:digits})])
        await client.query("insert into public.profiles(id,nome,email,whatsapp,is_master,plan_status,created_at,trial_started_at,trial_ends_at,referral_code) values($1,$2,$3,$4,false,'trial',now(),now(),now()+interval '7 days',$5)",[id,nome,email,digits,referral])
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
  app.delete('/api/data/clientes/:id', async(req,res)=>withUser(req,res,async(id)=>{await db().query('delete from public.clientes where id=$1 and user_id=$2',[req.params.id,id]);res.json({ok:true})}))
  app.get('/api/data/profiles', async(req,res)=>withUser(req,res,async(id)=>{const me=await db().query('select is_master from public.profiles where id=$1',[id]);if(me.rows[0]?.is_master){const r=await db().query('select * from public.profiles order by created_at desc');return res.json({data:r.rows})}const r=await db().query('select * from public.profiles where id=$1',[id]);res.json({data:r.rows})}))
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

[executed on device: NEXOSGESTOR (ab0218b6-bf38-404a-bcd8-9c6fc9924df2)]