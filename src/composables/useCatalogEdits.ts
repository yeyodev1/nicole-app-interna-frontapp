import { ref, computed, type Ref, type ComputedRef } from 'vue'
import type { InventoryCatalog, InventoryCatalogBlock, InventoryProductBlock } from '@/services/inventory.service'
import { ck } from './useCatalogMeta'

/**
 * Ediciones del catálogo en Ajustes (categorías, productos, unidades y borrar con confirmación). Todo queda en
 * memoria hasta "Guardar cambios". `fail` muestra el aviso en la barra de guardar ('' lo limpia).
 */
export type PendingDelete = { kind: 'product' | 'category'; ci: number; pi: number; name: string; code: string }

const DEFAULT_UNIT: Record<InventoryProductBlock, string> = { pt: 'unid.', pp: 'kg', mp: 'kg' }

export function useCatalogEdits(o: {
  catalog: Ref<InventoryCatalog | null>
  block: ComputedRef<InventoryCatalogBlock | undefined>
  blockKey: Ref<InventoryProductBlock>
  isActive: (code: string) => boolean
  toggleActive: (code: string) => void
  fail: (msg: string) => void
}) {
  const { catalog, block, blockKey, isActive, toggleActive, fail } = o
  const newCategory = ref('')
  const newUnit = ref('')
  const newProduct = ref<Record<number, string>>({})
  const newCode = ref<Record<number, string>>({})

  function nextCode(): string {
    const prefix = `${blockKey.value.toUpperCase()}-`
    let max = 0
    for (const c of block.value?.categories || [])
      for (const p of c.products) {
        const m = p.code.match(/(\d+)$/)
        if (p.code.toUpperCase().startsWith(prefix) && m) max = Math.max(max, Number(m[1]))
      }
    return prefix + String(max + 1).padStart(3, '0')
  }

  function addCategory() {
    const name = newCategory.value.trim()
    if (!name || !block.value) return
    if (block.value.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
      fail(`Ya existe la categoría "${name}".`)
      return
    }
    block.value.categories.push({ name, products: [] })
    newCategory.value = ''
    fail('')
  }

  function renameCategory(ci: number, ev: Event) {
    const input = ev.target as HTMLInputElement
    const name = input.value.trim()
    const cats = block.value!.categories
    if (!name || cats.some((c, i) => i !== ci && c.name.toLowerCase() === name.toLowerCase())) {
      input.value = cats[ci]!.name
      return
    }
    cats[ci]!.name = name
  }

  // Borrar pide confirmación (Operaciones, 02/12/2026); se aplica al tocar "Guardar cambios".
  const pendingDelete = ref<PendingDelete | null>(null)
  const canDeactivate = computed(
    () => pendingDelete.value?.kind === 'product' && blockKey.value === 'pt' && isActive(pendingDelete.value.code),
  )
  function removeCategory(ci: number) {
    const c = block.value!.categories[ci]
    if (c) pendingDelete.value = { kind: 'category', ci, pi: -1, name: c.name, code: '' }
  }
  function removeProduct(ci: number, pi: number) {
    const p = block.value!.categories[ci]?.products[pi]
    if (p) pendingDelete.value = { kind: 'product', ci, pi, name: p.name, code: p.code }
  }
  function confirmDelete() {
    const d = pendingDelete.value
    pendingDelete.value = null
    if (!d || !block.value) return
    if (d.kind === 'category') block.value.categories.splice(d.ci, 1)
    else block.value.categories[d.ci]?.products.splice(d.pi, 1)
  }
  function deactivateInstead() {
    const d = pendingDelete.value
    pendingDelete.value = null
    if (d?.kind === 'product' && isActive(d.code)) toggleActive(d.code)
  }

  function addProduct(ci: number) {
    const name = (newProduct.value[ci] || '').trim()
    if (!name) return
    // Producto terminado: el código es el de Contífico (el servidor lo revisa al guardar). Nada de PT-00N.
    const code = blockKey.value === 'pt' ? (newCode.value[ci] || '').trim() : nextCode()
    if (!code) {
      fail(`Escribe el código de Contífico de "${name}".`)
      return
    }
    const taken = catalog.value!.blocks.some(b => b.categories.some(c => c.products.some(p => ck(p.code) === ck(code))))
    if (taken) {
      fail(`El código ${code} ya está en la lista.`)
      return
    }
    block.value!.categories[ci]!.products.push({ code, name, unit: DEFAULT_UNIT[blockKey.value] })
    newProduct.value[ci] = ''
    newCode.value[ci] = ''
    fail('')
  }
  function pick(ci: number, r: { code: string; name: string }) {
    newProduct.value[ci] = r.name
    newCode.value[ci] = r.code
    addProduct(ci)
  }

  function move<T>(list: T[], i: number, d: -1 | 1) {
    const j = i + d
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }

  function addUnit() {
    const u = newUnit.value.trim()
    if (!u || !catalog.value) return
    if (!catalog.value.units.some(x => x.toLowerCase() === u.toLowerCase())) catalog.value.units.push(u)
    newUnit.value = ''
  }
  function removeUnit(i: number) {
    const units = catalog.value!.units
    if (units.length < 2) return
    const [gone] = units.splice(i, 1)
    // Los productos que usaban esa unidad pasan a la primera de la lista
    for (const b of catalog.value!.blocks)
      for (const c of b.categories) for (const p of c.products) if (p.unit === gone) p.unit = units[0]!
  }

  return {
    newCategory, newUnit, newProduct, newCode, pendingDelete, canDeactivate,
    addCategory, renameCategory, removeCategory, removeProduct, confirmDelete, deactivateInstead,
    addProduct, pick, move, addUnit, removeUnit,
  }
}
