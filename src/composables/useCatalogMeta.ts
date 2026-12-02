import { ref, type Ref } from 'vue'
import type { InventoryCatalog, InventoryProductMeta } from '@/services/inventory.service'

/**
 * Fichas aparte de Producto terminado en Ajustes (lista maestra P1c): activo, "es entero" y rendimiento.
 * Se guardan por código (ck) y se mandan con el catálogo al guardar.
 */
/** Llave por código (mismo criterio de siempre en Ajustes). */
export const ck = (code: string) => code.trim().toLowerCase()
const codeKey = ck

export type CatalogMeta = { active: boolean; whole: boolean; portions: number | null; portionCode: string }

export function useCatalogMeta(catalog: Ref<InventoryCatalog | null>) {
  const meta = ref<Record<string, CatalogMeta>>({})

  const metaOf = (code: string): CatalogMeta =>
    meta.value[codeKey(code)] || (meta.value[codeKey(code)] = { active: true, whole: false, portions: null, portionCode: '' })
  const isActive = (code: string) => meta.value[codeKey(code)]?.active !== false
  const isWhole = (code: string) => !!meta.value[codeKey(code)]?.whole
  const ptCategories = () => catalog.value?.blocks.find(b => b.key === 'pt')?.categories || []

  function loadMeta(c: InventoryCatalog) {
    const m: Record<string, CatalogMeta> = {}
    for (const x of c.productMeta || [])
      m[codeKey(x.code)] = { active: x.active !== false, whole: !!x.whole, portions: x.yield?.portions ?? null, portionCode: x.yield?.portionCode ?? '' }
    meta.value = m
  }

  function toggleActive(code: string) {
    const m = metaOf(code)
    m.active = !m.active
  }

  function setWhole(code: string, on: boolean) {
    const m = metaOf(code)
    m.whole = on
    if (!on) {
      m.portions = null
      m.portionCode = ''
    }
  }

  /** Productos que pueden ser "la porción": activos, de Producto terminado, que no sean enteros ni el mismo. */
  function portionOptions(code: string) {
    return ptCategories()
      .map(c => ({ name: c.name, products: c.products.filter(p => codeKey(p.code) !== codeKey(code) && isActive(p.code) && !isWhole(p.code)) }))
      .filter(c => c.products.length)
  }

  /** Nombre del primer entero marcado sin rendimiento completo (no se guarda a medias), o ''. */
  function incompleteWhole(): string {
    for (const c of ptCategories())
      for (const p of c.products) {
        const m = meta.value[codeKey(p.code)]
        if (m?.whole && (!m.portions || !m.portionCode)) return p.name
      }
    return ''
  }

  function metaPayload(): InventoryProductMeta[] {
    const out: InventoryProductMeta[] = []
    for (const c of ptCategories())
      for (const p of c.products) {
        const m = meta.value[codeKey(p.code)]
        if (!m || (m.active && !m.whole)) continue
        out.push({
          code: p.code,
          active: m.active,
          whole: m.whole,
          yield: m.whole && m.portions && m.portionCode ? { portions: Number(m.portions), portionCode: m.portionCode } : null,
        })
      }
    return out
  }

  return { meta, metaOf, isActive, isWhole, loadMeta, toggleActive, setWhole, portionOptions, incompleteWhole, metaPayload }
}
