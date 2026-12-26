import type { SupabaseClient } from '@supabase/supabase-js'

const API = (import.meta.env.VITE_FAY_API_URL || 'https://api.faypagament.site').replace(/\/+$/, '')
const TOKEN_KEY = 'faypagament.local.access_token'
type AnyRow = Record<string, any>
type Result = { data: any; error: { message: string } | null }
type Listener = (event: string, session: any) => void
let currentSession: any = null
const listeners = new Set<Listener>()
const notify = (event: string, session: any) => { currentSession = session; listeners.forEach((fn) => fn(event, session)) }
const token = () => localStorage.getItem(TOKEN_KEY) || ''
async function request(path: string, init: RequestInit = {}): Promise<any> {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  const t = token()
  if (t) headers.set('Authorization', `Bearer ${t}`)
  const response = await fetch(`${API}${path}`, { ...init, headers })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || `Erro HTTP ${response.status}`)
  return body
}
function makeSession(result: any) {
  const user = { ...result.user, app_metadata: {}, aud: 'authenticated', created_at: new Date().toISOString() }
  return { access_token: result.token, token_type: 'bearer', expires_in: 2592000, expires_at: Math.floor(Date.now()/1000)+2592000, refresh_token: '', user }
}
class Query {
  private filters: Record<string, any> = {}
  private operation = 'select'
  private payload: AnyRow | null = null
  private wantsSingle = false
  private ordering: { column: string; ascending: boolean } | null = null
  private table: string
  constructor(table: string) { this.table = table }
  select(_columns = '*') { return this }
  eq(column: string, value: any) { this.filters[column] = value; return this }
  order(column: string, options?: { ascending?: boolean }) { this.ordering = { column, ascending: options?.ascending !== false }; return this }
  maybeSingle() { this.wantsSingle = true; return this.execute() }
  single() { this.wantsSingle = true; return this.execute() }
  upsert(payload: AnyRow, _options?: any) { this.operation = 'upsert'; this.payload = payload; return this }
  update(payload: AnyRow) { this.operation = 'update'; this.payload = payload; return this }
  delete() { this.operation = 'delete'; return this }
  then(resolve: (value: Result) => any, reject?: (reason: any) => any) { return this.execute().then(resolve, reject) }
  private async execute(): Promise<Result> {
    try {
      const suffix = this.table === 'user_data' ? '/api/data/user_data' : this.table === 'clientes' ? '/api/data/clientes' : this.table === 'profiles' ? '/api/data/profiles' : ''
      if (!suffix) throw new Error('Tabela não suportada pela API local: ' + this.table)
      let data: any
      if (this.operation === 'upsert') {
        if (this.table === 'user_data') data = (await request(suffix, { method: 'PUT', body: JSON.stringify({ data: this.payload?.data }) })).data
        else if (this.table === 'clientes') data = (await request(suffix, { method: 'POST', body: JSON.stringify(this.payload) })).data
        else throw new Error('Operação não permitida.')
      } else if (this.operation === 'update') {
        if (this.table !== 'clientes') throw new Error('Atualização não permitida nesta tabela.')
        const id = this.filters.id
        if (!id) throw new Error('ID do cliente não informado.')
        data = (await request(`${suffix}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(this.payload) })).data
      } else if (this.operation === 'delete') {
        if (this.table !== 'clientes') throw new Error('Exclusão não permitida.')
        const id = this.filters.id
        if (!id) throw new Error('ID do cliente não informado.')
        await request(`${suffix}/${encodeURIComponent(id)}`, { method: 'DELETE' }); data = null
      } else {
        const response = await request(suffix)
        data = response.data
        if (Array.isArray(data)) { for (const [column, value] of Object.entries(this.filters)) data = data.filter((row: AnyRow) => row[column] === value) }
        if (this.wantsSingle && Array.isArray(data)) data = data[0] || null
        if (Array.isArray(data) && this.ordering) data.sort((a,b) => String(a[this.ordering!.column] || '').localeCompare(String(b[this.ordering!.column] || '')) * (this.ordering!.ascending ? 1 : -1))
      }
      if (this.wantsSingle && Array.isArray(data)) data = data[0] || null
      return { data, error: null }
    } catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : 'Falha na API local' } } }
  }
}
const auth = {
  async getSession() {
    try {
      if (!token()) return { data: { session: null }, error: null }
      if (!currentSession) {
        const data = await request('/api/auth/me')
        currentSession = { access_token: token(), token_type: 'bearer', user: { ...data.user, app_metadata: {}, aud: 'authenticated' } }
      }
      return { data: { session: currentSession }, error: null }
    } catch { localStorage.removeItem(TOKEN_KEY); currentSession = null; return { data: { session: null }, error: null } }
  },
  onAuthStateChange(callback: Listener) {
    listeners.add(callback)
    return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }
  },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    try { const result = await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier: email, password }) }); localStorage.setItem(TOKEN_KEY, result.token); notify('SIGNED_IN', makeSession(result)); return { data: { user: currentSession.user, session: currentSession }, error: null } }
    catch (error) { return { data: { user: null, session: null }, error: { message: error instanceof Error ? error.message : 'Falha no login' } } }
  },
  async signUp({ email, password, options }: any) {
    try { const meta = options?.data || {}; const result = await request('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, nome: meta.nome, whatsapp: meta.whatsapp, referral_code: meta.referral_code }) }); localStorage.setItem(TOKEN_KEY, result.token); notify('SIGNED_IN', makeSession(result)); return { data: { user: currentSession.user, session: currentSession }, error: null } }
    catch (error) { return { data: { user: null, session: null }, error: { message: error instanceof Error ? error.message : 'Falha no cadastro' } } }
  },
  async signOut() { localStorage.removeItem(TOKEN_KEY); notify('SIGNED_OUT', null); return { error: null } },
  async updateUser({ password }: { password?: string }) {
    try { await request('/api/auth/password', { method: 'PATCH', body: JSON.stringify({ password }) }); return { data: { user: currentSession?.user }, error: null } }
    catch (error) { return { data: { user: null }, error: { message: error instanceof Error ? error.message : 'Falha ao atualizar senha' } } }
  },
  async signInWithOAuth() { return { data: null, error: { message: 'Login Google/Apple ainda não foi migrado para a autenticação local.' } } },
  async resetPasswordForEmail() { return { data: null, error: { message: 'Recuperação de senha por e-mail ainda não está disponível na autenticação local.' } } },
}
const client = {
  auth,
  from: (table: string) => new Query(table),
  channel: () => ({ on() { return this }, subscribe(callback?: (status: string) => void) { callback?.('SUBSCRIBED'); return this } }),
  async removeChannel() { return 'ok' },
  async rpc(name: string, args: AnyRow = {}) { try { const endpoint = name === 'get_referrer_name' ? '/api/public/referrer-name' : `/api/rpc/${encodeURIComponent(name)}`; return { data: (await request(endpoint, { method: 'POST', body: JSON.stringify(args) })).data, error: null } } catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : 'Falha na função local.' } } } },
  functions: { async invoke(name: string, options: AnyRow = {}) { try { return { data: (await request(`/api/functions/${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify(options.body || {}) })).data, error: null } } catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : 'Falha na função local.' } } } } },
}
export const supabase = client as unknown as SupabaseClient
export const supabaseEnabled = true
export const supabaseInitError: string | null = null
export const url = API
export const anonKey = ''