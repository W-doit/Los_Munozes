import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { emptyFamily, type FamilyData } from '../types'
import { normalizeFamily } from './localStore'

const url = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '')
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
const schema = import.meta.env.VITE_SUPABASE_SCHEMA || 'los_munozes'

export const isSupabaseConfigured = Boolean(url && key)

export const supabase: SupabaseClient<any, string, string> | null = isSupabaseConfigured
  ? createClient(url, key, { db: { schema } })
  : null

function familyTable() {
  if (!supabase) return null
  return supabase.from('family_state')
}

export async function loadRemoteFamily(): Promise<FamilyData | null> {
  const table = familyTable()
  if (!table) return null
  const { data, error } = await table
    .select('payload')
    .eq('id', 'los-munozes')
    .maybeSingle()
  if (error) throw error
  if (!data?.payload) return emptyFamily()
  return normalizeFamily(data.payload as FamilyData)
}

export async function saveRemoteFamily(family: FamilyData): Promise<void> {
  const table = familyTable()
  if (!table) return
  const { error } = await table.upsert({
    id: 'los-munozes',
    payload: family,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export function subscribeRemoteFamily(onChange: (family: FamilyData) => void): () => void {
  if (!supabase) return () => undefined
  const client = supabase
  const channel = client
    .channel('los-munozes-family-state')
    .on(
      'postgres_changes',
      { event: '*', schema, table: 'family_state' },
      (payload) => {
        const next = (payload.new as { payload?: FamilyData } | null)?.payload
        if (next) onChange(normalizeFamily(next))
      },
    )
    .subscribe()
  return () => {
    void client.removeChannel(channel)
  }
}
