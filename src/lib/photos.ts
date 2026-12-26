import { createId } from './ids'
import { fileToCompressedDataUrl } from './images'
import { isSupabaseConfigured, supabase } from './supabase'

const BUCKET = 'los-munozes-fotos'

export async function storeFamilyImage(file: File, folder = 'fotos'): Promise<string> {
  const dataUrl = await fileToCompressedDataUrl(file)
  if (!isSupabaseConfigured || !supabase) return dataUrl

  const blob = await (await fetch(dataUrl)).blob()
  const path = `${folder}/${createId()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  })
  if (error) throw error
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

export function taggedIds(item: {
  personId: string
  personIds?: string[]
  sharedWith?: string[]
}): string[] {
  const ids = item.personIds?.length
    ? item.personIds
    : [item.personId, ...(item.sharedWith ?? [])]
  return [...new Set(ids.filter(Boolean))]
}
