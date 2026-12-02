import { ref } from 'vue'
import APIBase from '@/services/httpBase'

/**
 * Lista maestra de producto terminado (Operaciones, 30/11/2026 · pasos P4).
 *
 * Traduce cada producto (nombre + contificoId + empresa) al nombre, la categoría y el orden de la lista de
 * Ricardo (Ajustes generales › Producto terminado), con el grupo ya armado: "Fuera de la lista" para lo que no
 * está y "Suministros · informativo" para los suministros de las islas. Solo lee: lo que se guarda (pedidos,
 * cierres, despachos) conserva su nombre. Si el servidor no responde, `masterOf` devuelve undefined y cada
 * pantalla se ve como antes.
 */
export interface MasterInfo {
  code: string | null
  name: string
  category: string
  categoryIndex: number
  position: number
  inList: boolean
  active: boolean
  company: 'nicole' | 'sucree'
  supply: boolean
  key: string
  group: string
  groupIndex: number
}

export interface MasterQuery {
  name: string
  contificoId?: string | null
  code?: string | null
  company?: string | null
}

class MasterListApi extends APIBase {
  async resolve(items: MasterQuery[]): Promise<MasterInfo[]> {
    const { data } = await this.post<{ data: MasterInfo[] }>('products/master-resolve', { items })
    return data.data
  }
}
const api = new MasterListApi()

/**
 * Cuánto vale lo traducido (revisión de Diego, #205): pasado este tiempo se vuelve a pedir, así un cambio de
 * Ricardo en Ajustes se ve sin recargar. Al guardar en Ajustes se borra todo (`clearMasterCache`).
 */
export const MASTER_TTL_MS = 5 * 60 * 1000
/** Filas por llamada a /products/master-resolve (el servidor acepta hasta 3000: MASTER_RESOLVE_MAX). */
export const MASTER_RESOLVE_BATCH = 1500

const cache = new Map<string, { at: number; info: MasterInfo }>()
/** Sube cada vez que llegan respuestas nuevas: las vistas que lo leen se recalculan. */
export const masterVersion = ref(0)
/** true si la última traducción falló: las pantallas avisan "lista no disponible" y se ven como antes. */
export const masterUnavailable = ref(false)

/** Borra lo traducido (al guardar la lista en Ajustes). */
export function clearMasterCache() {
  cache.clear()
  masterVersion.value++
}

const companyOf = (c?: string | null) => (String(c || '').toLowerCase() === 'sucree' ? 'sucree' : 'nicole')
const cacheKey = (q: MasterQuery) => `${companyOf(q.company)}|${q.code || ''}|${q.contificoId || ''}|${(q.name || '').trim().toLowerCase()}`

/** Lo ya traducido de un producto (undefined si todavía no se consultó o el servidor falló). */
export function masterOf(q: MasterQuery): MasterInfo | undefined {
  const hit = cache.get(cacheKey(q))
  return hit && Date.now() - hit.at < MASTER_TTL_MS ? hit.info : undefined
}

/** Pide al servidor lo que falte (en tandas). Devuelve true si todo quedó traducido. */
export async function resolveMaster(items: MasterQuery[]): Promise<boolean> {
  const missing = new Map<string, MasterQuery>()
  for (const q of items) {
    if (!q?.name && !q?.code) continue
    const k = cacheKey(q)
    const hit = cache.get(k)
    if (!hit || Date.now() - hit.at >= MASTER_TTL_MS) missing.set(k, { name: q.name, contificoId: q.contificoId || null, code: q.code || null, company: companyOf(q.company) })
  }
  if (!missing.size) return true
  try {
    const entries = [...missing.entries()]
    const now = Date.now()
    for (let i = 0; i < entries.length; i += MASTER_RESOLVE_BATCH) {
      const chunk = entries.slice(i, i + MASTER_RESOLVE_BATCH)
      const rows = await api.resolve(chunk.map(([, q]) => q))
      chunk.forEach(([k], j) => { if (rows[j]) cache.set(k, { at: now, info: rows[j] }) })
    }
    masterUnavailable.value = false
    masterVersion.value++
    return true
  } catch (err) {
    console.warn('Lista maestra: no se pudo traducir; la pantalla se ve como antes.', err)
    masterUnavailable.value = true
    return false
  }
}

/** Nombre de la lista de Ricardo para MOSTRAR (solo si el producto está en la lista); si no, undefined. */
export function listNameOf(q: MasterQuery): string | undefined {
  void masterVersion.value
  const info = masterOf(q)
  return info && info.inList && !info.supply ? info.name : undefined
}

/** Compara dos productos por el orden de la lista (grupo, posición, nombre). */
export const compareMasterInfo = (a: MasterInfo, b: MasterInfo) =>
  a.groupIndex - b.groupIndex || a.position - b.position || a.name.localeCompare(b.name, 'es')
