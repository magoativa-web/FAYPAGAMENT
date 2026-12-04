import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

let supabaseInstance: SupabaseClient | null = null
let initError: string | null = null

if (url && anonKey) {
  try {
    supabaseInstance = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  } catch (error) {
    initError = error instanceof Error ? error.message : 'Erro ao criar cliente Supabase'
  }
} else if (url && !anonKey) {
  initError = 'VITE_SUPABASE_PUBLISHABLE_KEY não configurada'
} else if (!url && anonKey) {
  initError = 'VITE_SUPABASE_URL não configurada'
}

export const supabase: SupabaseClient | null = supabaseInstance
export const supabaseEnabled = Boolean(supabaseInstance)
export const supabaseInitError = initError
export { url, anonKey }
