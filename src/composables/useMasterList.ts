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

const cache = new Map<string, MasterInfo>()
/** Sube cada vez que llegan respuestas nuevas: las vistas que lo leen se recalculan. */
export const masterVersion = ref(0)

const companyOf = (c?: string | null) => (String(c || '').toLowerCase() === 'sucree' ? 'sucree' : 'nicole')
const cacheKey = (q: MasterQuery) => `${companyOf(q.company)}|${q.code || ''}|${q.contificoId || ''}|${(q.name || '').trim().toLowerCase()}`

/** Lo ya traducido de un producto (undefined si todavía no se consultó o el servidor falló). */
export function masterOf(q: MasterQuery): MasterInfo | undefined {
  return cache.get(cacheKey(q))
}

/** Pide al servidor lo que falte (en tandas). Devuelve true si todo quedó traducido. */
export async function resolveMaster(items: MasterQuery[]): Promise<boolean> {
  const missing = new Map<string, MasterQuery>()
  for (const q of items) {
    if (!q?.name && !q?.code) continue
    const k = cacheKey(q)
    if (!cache.has(k)) missing.set(k, { name: q.name, contificoId: q.contificoId || null, code: q.code || null, company: companyOf(q.company) })
  }
  if (!missing.size) return true
  try {
    const entries = [...missing.entries()]
    for (let i = 0; i < entries.length; i += 1500) {
      const chunk = entries.slice(i, i + 1500)
      const rows = await api.resolve(chunk.map(([, q]) => q))
      chunk.forEach(([k], j) => { if (rows[j]) cache.set(k, rows[j]) })
    }
    masterVersion.value++
    return true
  } catch (err) {
    console.warn('Lista maestra: no se pudo traducir; la pantalla se ve como antes.', err)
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
