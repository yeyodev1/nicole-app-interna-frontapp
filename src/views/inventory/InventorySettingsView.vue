<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import {
  inventoryService,
  type InventoryCatalog,
  type InventoryCompany,
  type InventoryProductBlock,
  type InventoryProductMeta,
  type CatalogDifferences,
  type CatalogDifference,
  type MasterSwitchState,
} from '@/services/inventory.service'

/**
 * Ajustes generales (solo el Jefe de Operaciones): el catálogo general de productos por empresa.
 * "Producto terminado" es la lista de la toma de inventario y también la del Ingreso de producción
 * (tablet); sus códigos deben existir en Contífico (el servidor lo revisa al guardar).
 * Los cambios se guardan con "Guardar cambios". Lo que ya se contó o se ingresó no cambia.
 *
 * Lista maestra P1c (Operaciones, 30/11/2026), solo en Producto terminado:
 * - ▲▼ ordenan categorías y productos (el orden de la lista es el que verán las demás pantallas).
 * - Activo / Desactivado: un producto desactivado deja de ofrecerse, pero no se borra.
 * - "Es entero" (torta entera, panettone…) con "rinde N porciones de" otro producto de la lista.
 * - El código de un producto ya guardado no se edita; uno nuevo pide su código de Contífico.
 * - No se guarda solo al salir: si hay cambios sin guardar, se pregunta.
 */

const BLOCK_KEYS: InventoryProductBlock[] = ['pt', 'pp', 'mp']
const DEFAULT_UNIT: Record<InventoryProductBlock, string> = { pt: 'unid.', pp: 'kg', mp: 'kg' }

const company = ref<InventoryCompany>('nicole')
const blockKey = ref<InventoryProductBlock>('pt')
const catalog = ref<InventoryCatalog | null>(null)
const original = ref('')
const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const saveMsg = ref('')
const saveError = ref('')

const newCategory = ref('')
const newUnit = ref('')
const newProduct = ref<Record<number, string>>({})
const newCode = ref<Record<number, string>>({})

// Buscador de Contífico para agregar en Producto terminado: se elige el producto en vez de copiar el código.
type Found = { code: string; name: string; active: boolean; inList: boolean }
const finder = ref<{ ci: number; q: string; results: Found[]; loading: boolean; fresh: boolean; error: string; manual: boolean } | null>(null)
let finderTimer: ReturnType<typeof setTimeout> | undefined
function openFinder(ci: number) {
  if (finder.value?.ci !== ci) finder.value = { ci, q: '', results: [], loading: false, fresh: false, error: '', manual: false }
}
async function runSearch(fresh = false) {
  const f = finder.value
  if (!f) return
  const q = f.q.trim()
  if (q.length < 2) {
    f.results = []
    return
  }
  f.loading = true
  f.error = ''
  try {
    f.results = await inventoryService.searchContificoProducts(company.value, q, fresh)
    f.fresh = fresh
  } catch (e: any) {
    f.error = e?.message || 'No se pudo buscar en Contífico.'
  } finally {
    f.loading = false
  }
}
function onFinderInput() {
  clearTimeout(finderTimer)
  finderTimer = setTimeout(() => runSearch(false), 350)
}
function pick(ci: number, r: Found) {
  newProduct.value[ci] = r.name
  newCode.value[ci] = r.code
  finder.value = null
  addProduct(ci)
}

// Fichas aparte de Producto terminado (activo, entero, rendimiento), por código en minúsculas.
type Meta = { active: boolean; whole: boolean; portions: number | null; portionCode: string }
const meta = ref<Record<string, Meta>>({})
const savedCodes = ref<Set<string>>(new Set()) // códigos ya guardados: no se editan
const showAllWhole = ref(false)
const ck = (code: string) => code.trim().toLowerCase()
const metaOf = (code: string): Meta =>
  meta.value[ck(code)] || (meta.value[ck(code)] = { active: true, whole: false, portions: null, portionCode: '' })
const isActive = (code: string) => meta.value[ck(code)]?.active !== false
const isWhole = (code: string) => !!meta.value[ck(code)]?.whole
/** Sugerido para tortas enteras (código CAKE-) y panettones enteros; Ricardo puede marcar otros. */
const suggestedWhole = (p: { code: string; name: string }) => /^cake-/i.test(p.code) || /^panettone/i.test(p.name.trim())
const showWholeBox = (p: { code: string; name: string }) => showAllWhole.value || suggestedWhole(p) || isWhole(p.code)

function snapshot() {
  return JSON.stringify({ catalog: catalog.value, meta: meta.value })
}
function setLoaded(c: InventoryCatalog) {
  catalog.value = c
  const m: Record<string, Meta> = {}
  for (const x of c.productMeta || [])
    m[ck(x.code)] = { active: x.active !== false, whole: !!x.whole, portions: x.yield?.portions ?? null, portionCode: x.yield?.portionCode ?? '' }
  meta.value = m
  savedCodes.value = new Set(c.blocks.flatMap(b => b.categories.flatMap(cat => cat.products.map(p => ck(p.code)))))
  original.value = snapshot()
}

const dirty = computed(() => !!catalog.value && snapshot() !== original.value)
const block = computed(() => catalog.value?.blocks.find(b => b.key === blockKey.value))

async function load() {
  loading.value = true
  loadError.value = ''
  saveMsg.value = ''
  try {
    setLoaded(await inventoryService.getCatalog(company.value))
  } catch (e: any) {
    loadError.value = e?.message || 'No se pudieron cargar los ajustes.'
  } finally {
    loading.value = false
  }
}

// Cambiar de empresa con cambios sin guardar pide confirmar dentro de la página.
const pendingCompany = ref<InventoryCompany | null>(null)
function changeCompany(c: InventoryCompany) {
  if (c === company.value) return
  if (dirty.value) {
    pendingCompany.value = c
    return
  }
  company.value = c
}
async function saveAndSwitch() {
  const c = pendingCompany.value
  await save()
  if (saveError.value || !c) return
  pendingCompany.value = null
  company.value = c
}
function discardAndSwitch() {
  const c = pendingCompany.value
  pendingCompany.value = null
  if (c) company.value = c
}
watch(company, load)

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
    saveError.value = `Ya existe la categoría "${name}".`
    return
  }
  block.value.categories.push({ name, products: [] })
  newCategory.value = ''
  saveError.value = ''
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

function removeCategory(ci: number) {
  block.value!.categories.splice(ci, 1)
}

function addProduct(ci: number) {
  const name = (newProduct.value[ci] || '').trim()
  if (!name) return
  // Producto terminado: el código es el de Contífico (el servidor lo revisa al guardar). Nada de PT-00N.
  const code = blockKey.value === 'pt' ? (newCode.value[ci] || '').trim() : nextCode()
  if (!code) {
    saveError.value = `Escribe el código de Contífico de "${name}".`
    return
  }
  const taken = catalog.value!.blocks.some(b => b.categories.some(c => c.products.some(p => ck(p.code) === ck(code))))
  if (taken) {
    saveError.value = `El código ${code} ya está en la lista.`
    return
  }
  block.value!.categories[ci]!.products.push({ code, name, unit: DEFAULT_UNIT[blockKey.value] })
  newProduct.value[ci] = ''
  newCode.value[ci] = ''
  saveError.value = ''
}

function move<T>(list: T[], i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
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
  const pt = catalog.value?.blocks.find(b => b.key === 'pt')
  return (pt?.categories || [])
    .map(c => ({ name: c.name, products: c.products.filter(p => ck(p.code) !== ck(code) && isActive(p.code) && !isWhole(p.code)) }))
    .filter(c => c.products.length)
}

function metaPayload(): InventoryProductMeta[] {
  const pt = catalog.value?.blocks.find(b => b.key === 'pt')
  const out: InventoryProductMeta[] = []
  for (const c of pt?.categories || [])
    for (const p of c.products) {
      const m = meta.value[ck(p.code)]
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

function renameProduct(ci: number, pi: number, field: 'name' | 'code', ev: Event) {
  const input = ev.target as HTMLInputElement
  const v = input.value.trim()
  const p = block.value!.categories[ci]!.products[pi]!
  if (field === 'code' && savedCodes.value.has(ck(p.code))) {
    input.value = p.code // un código ya guardado no se cambia
    return
  }
  if (!v) {
    input.value = p[field]
    return
  }
  p[field] = v
}

function removeProduct(ci: number, pi: number) {
  block.value!.categories[ci]!.products.splice(pi, 1)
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

async function save() {
  if (!catalog.value) return
  saving.value = true
  saveError.value = ''
  saveMsg.value = ''
  try {
    // Un entero marcado sin rendimiento completo no se puede guardar a medias.
    const pt = catalog.value.blocks.find(b => b.key === 'pt')
    for (const c of pt?.categories || [])
      for (const p of c.products) {
        const m = meta.value[ck(p.code)]
        if (m?.whole && (!m.portions || !m.portionCode)) {
          saveError.value = `Completa el rendimiento de "${p.name}" (cuántas porciones y de qué producto) o desmarca "Es entero".`
          saving.value = false
          return
        }
      }
    const { catalog: saved, aviso } = await inventoryService.saveCatalog({
      company: company.value,
      blocks: catalog.value.blocks,
      units: catalog.value.units,
      productMeta: metaPayload(),
      baseUpdatedAt: catalog.value.updatedAt ?? null,
    })
    setLoaded(saved)
    saveMsg.value = aviso ? `✓ Cambios guardados. ${aviso}` : '✓ Cambios guardados'
  } catch (e: any) {
    saveError.value = e?.message || 'No se pudieron guardar los cambios.'
  } finally {
    saving.value = false
  }
}

// Ya no se guarda solo al salir (el último en guardar pisaba al otro): se pregunta.
onBeforeRouteLeave(() => {
  if (dirty.value && !saving.value) return window.confirm('Tienes cambios sin guardar en Ajustes generales. ¿Salir sin guardar?')
  return true
})

// ---- Revisar diferencias (lista maestra P1e, solo lectura) ----
const view = ref<'productos' | 'diferencias' | 'islas'>('productos')

// ---- Lista en las islas (lista maestra P3h): interruptor por isla ----
const islands = ref<MasterSwitchState | null>(null)
const islandsLoading = ref(false)
const islandsError = ref('')
const switching = ref('')
async function loadIslands() {
  islandsLoading.value = true
  islandsError.value = ''
  try {
    islands.value = await inventoryService.getMasterSwitch(company.value)
  } catch (e: any) {
    islandsError.value = e?.message || 'No se pudo leer el estado de las islas.'
  } finally {
    islandsLoading.value = false
  }
}
async function toggleIsland(branch: string, on: boolean) {
  switching.value = branch
  islandsError.value = ''
  try {
    islands.value = await inventoryService.setMasterSwitch({ company: company.value, branch, on })
  } catch (e: any) {
    islandsError.value = e?.message || 'No se pudo cambiar la isla.'
  } finally {
    switching.value = ''
  }
}
const fmtWhen = (iso: string) => new Date(iso).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })
watch(view, v => { if (v === 'islas') loadIslands() })
watch(company, () => { islands.value = null; if (view.value === 'islas') loadIslands() })
const diffs = ref<CatalogDifferences | null>(null)
const diffsLoading = ref(false)
const diffsError = ref('')
const marking = ref('')
async function loadDiffs() {
  diffsLoading.value = true
  diffsError.value = ''
  try {
    diffs.value = await inventoryService.getCatalogDifferences(company.value)
  } catch (e: any) {
    diffsError.value = e?.message || 'No se pudieron revisar las diferencias.'
  } finally {
    diffsLoading.value = false
  }
}
async function mark(d: CatalogDifference, ignore: boolean) {
  marking.value = d.key
  try {
    diffs.value = await inventoryService.markCatalogDifference({ company: company.value, key: d.key, label: d.name, ignore })
  } catch (e: any) {
    diffsError.value = e?.message || 'No se pudo guardar la marca.'
  } finally {
    marking.value = ''
  }
}
function whyText(d: CatalogDifference) {
  const parts: string[] = []
  if (d.branches.length) parts.push(`Configurado en ${d.branches.join(' y ')}`)
  if (d.sold) parts.push(`${d.sold} vendidos en 30 días`)
  return parts.join(' · ')
}
function todo(d: CatalogDifference) {
  if (d.kind === 'desactivado') return 'Está desactivado en tu lista pero la isla lo sigue pidiendo: actívalo o pide que lo quiten de la isla.'
  if (d.kind === 'sin-codigo') return 'No tiene código de Contífico: si se produce y se vende, créalo en Contífico y agrégalo a la lista; si no, márcalo.'
  if (d.contificoInactive) return 'En Contífico está inactivo: si ya no se hace, que la isla lo quite; si se volvió a hacer, reactívalo en Contífico.'
  return 'Si se produce en la planta, agrégalo en su categoría con este código. Si no, márcalo.'
}
watch(view, v => { if (v === 'diferencias' && !diffs.value) loadDiffs() })
watch(company, () => { diffs.value = null; if (view.value === 'diferencias') loadDiffs() })

onMounted(load)
</script>

<template>
  <div class="inv-page">
    <header class="inv-head">
      <div class="ic"><i class="fa-solid fa-gear"></i></div>
      <div class="ht"><h1>Ajustes generales</h1></div>
    </header>
    <p class="sub">Aquí se arma la lista general de productos de cada empresa: bloques, categorías, productos y unidades. Lo que agregues en <b>Producto terminado</b> aparece en la <b>toma de inventario</b> y en el <b>Ingreso de producción</b>. Lo que ya se contó o se ingresó no cambia.</p>

    <div class="field">
      <span class="lab">Empresa</span>
      <div class="seg">
        <button :class="{ sel: company === 'nicole' }" @click="changeCompany('nicole')">Nicole</button>
        <button :class="{ sel: company === 'sucree' }" @click="changeCompany('sucree')">Sucrée</button>
      </div>
    </div>
    <div v-if="pendingCompany" class="error">
      Tienes cambios sin guardar.
      <button class="btn sm" @click="saveAndSwitch">Guardar y cambiar</button>
      <button class="btn sm ghost" @click="discardAndSwitch">Descartar</button>
    </div>

    <div v-if="loading" class="panel muted">Cargando…</div>
    <div v-else-if="loadError" class="panel">
      <p class="error">{{ loadError }}</p>
      <div><button class="btn" @click="load">Reintentar</button></div>
    </div>

    <div v-if="catalog" class="seg">
      <button :class="{ sel: view === 'productos' }" @click="view = 'productos'">Productos</button>
      <button :class="{ sel: view === 'diferencias' }" @click="view = 'diferencias'">
        Revisar diferencias<span v-if="diffs?.pending.length" class="dcount">{{ diffs.pending.length }}</span>
      </button>
      <button :class="{ sel: view === 'islas' }" @click="view = 'islas'">Lista en las islas</button>
    </div>

    <section v-if="view === 'islas'" class="panel">
      <h2>Lista en las islas · Producto terminado</h2>
      <p class="sub" style="margin: 0">
        Con la isla encendida, su <b>Configuración Stock</b> y su <b>Cierre de Producción</b> muestran los productos con el
        nombre, el código y el orden de tu lista. Lo que la isla tiene y no está en la lista sale en "Fuera de la lista":
        no se borra nada y los nombres guardados no cambian. Para encender una isla, <b>Revisar diferencias</b> debe estar
        en cero para ella. Enciende una isla al empezar el día, revísala al día siguiente y después la otra.
        Si algo no cuadra, apágala: la isla vuelve a como estaba.
      </p>
      <div v-if="islandsLoading" class="muted">Cargando…</div>
      <p v-if="islandsError" class="error">{{ islandsError }}</p>
      <template v-if="islands">
        <div v-if="!islands.islands.length" class="muted">Esta empresa no tiene islas activas.</div>
        <div v-else class="tbl-wrap">
          <table>
            <thead><tr><th>Isla</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              <tr v-for="i in islands.islands" :key="i.branch">
                <td><b>{{ i.branch }}</b></td>
                <td><span class="pill" :class="i.on ? 'closed' : 'locked'">{{ i.on ? 'Usa la lista' : 'Como antes' }}</span></td>
                <td>
                  <button v-if="!i.on" class="btn sm" :disabled="switching === i.branch" @click="toggleIsland(i.branch, true)">
                    {{ switching === i.branch ? 'Revisando…' : 'Encender' }}
                  </button>
                  <button v-else class="btn sm ghost" :disabled="switching === i.branch" @click="toggleIsland(i.branch, false)">Apagar</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <details v-if="islands.history.length">
          <summary>Historial</summary>
          <ul class="marked">
            <li v-for="(h, n) in islands.history" :key="n">
              {{ fmtWhen(h.at) }} · {{ h.branch }} · {{ h.on ? 'encendida' : 'apagada' }} <span class="muted">por {{ h.by }}</span>
            </li>
          </ul>
        </details>
      </template>
    </section>

    <section v-else-if="view === 'diferencias'" class="panel">
      <h2>Revisar diferencias · Producto terminado</h2>
      <p class="sub" style="margin: 0">
        Productos que las islas tienen configurados como Producción (sin suministros) o que se vendieron en los últimos
        30 días, y que no están en tu lista. Cada uno se decide una sola vez: si se produce en la planta, agrégalo en
        <b>Productos</b> con su código; si no, márcalo como <b>No se produce en planta</b>. Esta pantalla no cambia nada
        en las islas.
      </p>
      <div v-if="diffsLoading" class="muted">Revisando… puede tardar unos segundos.</div>
      <p v-else-if="diffsError" class="error">{{ diffsError }} <button class="btn sm ghost" @click="loadDiffs">Reintentar</button></p>
      <template v-else-if="diffs">
        <p v-if="!diffs.contificoOk" class="error">Contífico no respondió: el cruce se hizo solo por nombre y puede faltar algo. Vuelve a revisar en unos minutos.</p>
        <div class="dk">
          <div class="dkp ok"><b>{{ diffs.matched }}</b><span>Productos de las islas que ya coinciden</span></div>
          <div class="dkp warn"><b>{{ diffs.pending.length }}</b><span>Por decidir</span></div>
          <div class="dkp"><b>{{ diffs.marked.length }}</b><span>Marcados "no se produce en planta"</span></div>
        </div>
        <p class="sub" style="margin: 0">Islas revisadas: {{ diffs.branches.join(', ') || 'ninguna' }}.</p>
        <div v-if="!diffs.pending.length" class="okbox">✓ No hay diferencias por decidir.</div>
        <div v-else class="tbl-wrap">
          <table>
            <thead><tr><th>Producto</th><th>Código</th><th>Por qué aparece</th><th>Qué hacer</th><th></th></tr></thead>
            <tbody>
              <tr v-for="d in diffs.pending" :key="d.key">
                <td><b>{{ d.name }}</b></td>
                <td>{{ d.code || '—' }}</td>
                <td class="why">{{ whyText(d) }}<span v-if="d.contificoInactive" class="pill locked">Inactivo en Contífico</span></td>
                <td class="why">{{ todo(d) }}</td>
                <td><button v-if="d.kind !== 'desactivado'" class="btn sm ghost" :disabled="marking === d.key" @click="mark(d, true)">No se produce en planta</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <details v-if="diffs.marked.length">
          <summary>Ver marcados como "no se produce en planta" ({{ diffs.marked.length }})</summary>
          <ul class="marked">
            <li v-for="d in diffs.marked" :key="d.key">
              {{ d.name }} <span class="muted">{{ d.code || 'sin código' }}<template v-if="d.markedBy"> · lo marcó {{ d.markedBy }}</template></span>
              <button class="btn sm ghost" :disabled="marking === d.key" @click="mark(d, false)">Volver a revisar</button>
            </li>
          </ul>
        </details>
        <div><button class="btn sm ghost" @click="loadDiffs">↻ Revisar de nuevo</button></div>
      </template>
    </section>

    <template v-else-if="catalog && block">
      <section class="panel">
        <h2>Productos</h2>
        <div class="seg">
          <button v-for="k in BLOCK_KEYS" :key="k" :class="{ sel: blockKey === k }" @click="blockKey = k">
            {{ catalog.blocks.find(b => b.key === k)?.title }}
          </button>
        </div>

        <div class="field">
          <label for="aj-title">Nombre del bloque</label>
          <input id="aj-title" v-model.trim="block.title" class="aj-in strong" style="max-width: 360px" maxlength="60" />
        </div>

        <p v-if="blockKey === 'pt'" class="sub">
          Esta lista es la del Ingreso de producción y la de la toma de inventario. Crea primero el producto en
          Contífico y copia aquí su código tal cual: al guardar se revisa que exista en Contífico.
        </p>
        <div v-if="blockKey === 'pt'" class="aj-help">
          <b>▲ ▼</b> ordenan categorías y productos. <b>Activo / Desactivado</b>: un producto desactivado no se
          borra; deja de ofrecerse para producir y contar. Un producto que ya tiene fichas o tomas no se puede
          borrar ni cambiar de código. <b>Es entero</b> (tortas enteras y panettones): indica cuántas porciones rinde
          y de qué producto de la lista.
          <label class="aj-all"><input v-model="showAllWhole" type="checkbox" /> Mostrar "Es entero" en todos los productos</label>
        </div>

        <div class="field">
          <span class="lab">Categorías y productos · nombre, código y unidad</span>
          <div class="ajcats">
            <div v-for="(c, ci) in block.categories" :key="`${blockKey}-${ci}`" class="ajcat">
              <div class="ajcat-h">
                <span class="ord">
                  <button :disabled="ci === 0" :aria-label="`Subir categoría ${c.name}`" @click="move(block.categories, ci, -1)">▲</button>
                  <button :disabled="ci === block.categories.length - 1" :aria-label="`Bajar categoría ${c.name}`" @click="move(block.categories, ci, 1)">▼</button>
                </span>
                <input
                  :id="`aj-cat-${blockKey}-${ci}`"
                  class="aj-in strong"
                  :value="c.name"
                  maxlength="80"
                  aria-label="Nombre de la categoría"
                  @change="renameCategory(ci, $event)"
                />
                <span class="old">{{ c.products.length }} productos</span>
                <button
                  class="rm"
                  :disabled="c.products.length > 0"
                  :title="c.products.length ? 'Primero quita sus productos' : 'Borrar categoría'"
                  :aria-label="`Borrar categoría ${c.name}`"
                  @click="removeCategory(ci)"
                >✕</button>
              </div>
              <div v-for="(p, pi) in c.products" :key="`${p.code}-${pi}`" class="ajrow" :class="{ pt: blockKey === 'pt', off: blockKey === 'pt' && !isActive(p.code) }">
                <span v-if="blockKey === 'pt'" class="ord">
                  <button :disabled="pi === 0" :aria-label="`Subir ${p.name}`" @click="move(c.products, pi, -1)">▲</button>
                  <button :disabled="pi === c.products.length - 1" :aria-label="`Bajar ${p.name}`" @click="move(c.products, pi, 1)">▼</button>
                </span>
                <input :id="`aj-pn-${blockKey}-${ci}-${pi}`" class="aj-in" :value="p.name" maxlength="80" aria-label="Nombre del producto" @change="renameProduct(ci, pi, 'name', $event)" />
                <input
                  :id="`aj-pc-${blockKey}-${ci}-${pi}`"
                  class="aj-in code"
                  :value="p.code"
                  maxlength="30"
                  aria-label="Código"
                  :readonly="savedCodes.has(ck(p.code))"
                  :title="savedCodes.has(ck(p.code)) ? 'El código de un producto guardado no se cambia' : ''"
                  @change="renameProduct(ci, pi, 'code', $event)"
                />
                <select :id="`aj-pu-${blockKey}-${ci}-${pi}`" v-model="p.unit" aria-label="Unidad">
                  <option v-for="u in catalog.units" :key="u" :value="u">{{ u }}</option>
                </select>
                <button
                  v-if="blockKey === 'pt'"
                  class="tog"
                  :class="{ offb: !isActive(p.code) }"
                  :aria-pressed="isActive(p.code)"
                  @click="toggleActive(p.code)"
                >{{ isActive(p.code) ? '● Activo' : '○ Desactivado' }}</button>
                <button class="rm" :aria-label="`Borrar ${p.name}`" @click="removeProduct(ci, pi)">✕</button>
                <template v-if="blockKey === 'pt' && isActive(p.code) && showWholeBox(p)">
                  <label class="whole">
                    <input type="checkbox" :checked="isWhole(p.code)" @change="setWhole(p.code, ($event.target as HTMLInputElement).checked)" />
                    Es entero: tiene rendimiento en porciones
                  </label>
                  <div v-if="isWhole(p.code)" class="rinde" :class="{ pend: !metaOf(p.code).portions || !metaOf(p.code).portionCode }">
                    <span>1 {{ p.name }} rinde</span>
                    <input
                      v-model.number="metaOf(p.code).portions"
                      type="number"
                      min="1"
                      max="500"
                      step="1"
                      inputmode="numeric"
                      :aria-label="`Porciones que rinde ${p.name}`"
                    />
                    <span>porciones de</span>
                    <select v-model="metaOf(p.code).portionCode" :aria-label="`Producto porción de ${p.name}`">
                      <option value="">Elige la porción…</option>
                      <optgroup v-for="g in portionOptions(p.code)" :key="g.name" :label="g.name">
                        <option v-for="o in g.products" :key="o.code" :value="o.code">{{ o.name }} · {{ o.code }}</option>
                      </optgroup>
                    </select>
                  </div>
                  <p v-if="isWhole(p.code)" class="rhelp">
                    Solo aparecen productos activos que ya están en esta lista. Si la porción no aparece, agrégala primero
                    en su categoría con su código de Contífico.
                  </p>
                </template>
              </div>
              <div v-if="blockKey === 'pt' && !(finder?.ci === ci && finder.manual)" class="finder">
                <input
                  :id="`aj-find-${ci}`"
                  class="aj-in"
                  maxlength="80"
                  :placeholder="`Agregar a ${c.name}: busca en Contífico por nombre o código…`"
                  :value="finder?.ci === ci ? finder.q : ''"
                  autocomplete="off"
                  @focus="openFinder(ci)"
                  @input="openFinder(ci); finder!.q = ($event.target as HTMLInputElement).value; onFinderInput()"
                />
                <div v-if="finder?.ci === ci && finder.q.trim().length >= 2" class="finder-res">
                  <div v-if="finder.loading" class="fr-msg">Buscando en Contífico…</div>
                  <div v-else-if="finder.error" class="fr-msg err">{{ finder.error }}</div>
                  <template v-else>
                    <button
                      v-for="r in finder.results"
                      :key="r.code"
                      class="fr-item"
                      :disabled="r.inList"
                      @click="pick(ci, r)"
                    >
                      <span><b>{{ r.name }}</b> · {{ r.code }}</span>
                      <span v-if="r.inList" class="pill locked">Ya está en la lista</span>
                      <span v-else-if="!r.active" class="pill">Inactivo en Contífico</span>
                    </button>
                    <div v-if="!finder.results.length" class="fr-msg">No aparece en la copia del catálogo de Contífico.</div>
                    <div class="fr-foot">
                      <button class="btn sm ghost" @click="runSearch(true)">¿No aparece? Buscar en Contífico ahora</button>
                      <button class="btn sm ghost" @click="finder!.manual = true">Escribir el código a mano</button>
                    </div>
                  </template>
                </div>
              </div>
              <div v-else class="ajrow new" :class="{ withcode: blockKey === 'pt' }">
                <input
                  :id="`aj-np-${blockKey}-${ci}`"
                  v-model="newProduct[ci]"
                  class="aj-in"
                  maxlength="80"
                  :placeholder="`Nuevo producto en ${c.name}…`"
                  @keydown.enter="addProduct(ci)"
                />
                <input
                  v-if="blockKey === 'pt'"
                  :id="`aj-nc-${blockKey}-${ci}`"
                  v-model="newCode[ci]"
                  class="aj-in code"
                  maxlength="30"
                  placeholder="Código Contífico"
                  aria-label="Código de Contífico del nuevo producto"
                  @keydown.enter="addProduct(ci)"
                />
                <button class="btn sm" @click="addProduct(ci)">＋ Agregar producto</button>
              </div>
            </div>
            <div v-if="!block.categories.length" class="empty">Este bloque no tiene categorías. Crea la primera aquí abajo.</div>
          </div>
        </div>

        <div class="addline">
          <input id="aj-newcat" v-model="newCategory" class="aj-in" maxlength="80" placeholder="Nombre de la nueva categoría" @keydown.enter="addCategory" />
          <button class="btn sm" @click="addCategory">＋ Nueva categoría</button>
        </div>

        <div class="field">
          <span class="lab">Unidades de medida</span>
          <div class="chips">
            <span v-for="(u, i) in catalog.units" :key="u" class="chip">
              {{ u }}<button :disabled="catalog.units.length < 2" :aria-label="`Quitar ${u}`" @click="removeUnit(i)">✕</button>
            </span>
          </div>
          <div class="addline" style="max-width: 340px">
            <input id="aj-newunit" v-model="newUnit" class="aj-in" maxlength="20" placeholder="Nueva unidad (ej.: caja)" @keydown.enter="addUnit" />
            <button class="btn sm" @click="addUnit">＋ Agregar</button>
          </div>
        </div>
      </section>

      <div class="sticky-save">
        <span class="tot">
          <template v-if="saveError"><span class="error">{{ saveError }}</span></template>
          <template v-else-if="dirty">Tienes cambios sin guardar.</template>
          <template v-else>{{ saveMsg || 'Todo guardado.' }}</template>
        </span>
        <button class="btn" :disabled="!dirty || saving" @click="save">
          <i v-if="saving" class="fa-solid fa-spinner fa-spin"></i> Guardar cambios
        </button>
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
@use './inventory.scss';

.ord {
  display: inline-flex;
  flex-direction: column;
  gap: 2px;
  button {
    width: 26px;
    height: 18px;
    padding: 0;
    border: 1px solid #e8ecf2;
    border-radius: 6px;
    background: #fff;
    color: #64748b;
    font-size: 0.6rem;
    line-height: 1;
    cursor: pointer;
    &:disabled { opacity: 0.35; cursor: default; }
  }
}
.ajrow.pt {
  grid-template-columns: 28px 1fr 130px 110px 120px 42px;
}
.ajrow.off .aj-in { color: #94a3b8; text-decoration: line-through; }
.ajrow.new.withcode { grid-template-columns: 1fr 150px auto; }
.aj-in.code[readonly] { background: #f8fafc; cursor: not-allowed; }
.tog {
  height: 42px;
  border-radius: 10px;
  border: 1px solid #a7f3d0;
  background: #ecfdf5;
  color: #15803d;
  font-size: 0.78rem;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  &.offb { border-color: #cbd5e1; background: #f1f5f9; color: #475569; }
}
.whole {
  grid-column: 2 / -1;
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 0.85rem;
  font-weight: 600;
  color: #334155;
  input { width: 18px; height: 18px; accent-color: #7c3aed; }
}
.rinde {
  grid-column: 2 / -1;
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 0.85rem;
  color: #4c1d95;
  background: #f5f3ff;
  border: 1px dashed #ddd6fe;
  border-radius: 10px;
  padding: 6px 10px;
  input { width: 70px; height: 36px; text-align: center; }
  select { height: 36px; max-width: 100%; min-width: 0; }
  &.pend { background: #fffbeb; border-color: #fde68a; color: #92400e; }
}
.rhelp {
  grid-column: 2 / -1;
  margin: -2px 0 0;
  font-size: 0.76rem;
  color: #64748b;
}
.finder {
  padding: 8px 12px;
  background: #fbf9ff;
  .finder-res {
    margin-top: 6px;
    border: 1px solid #e8ecf2;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 12px 28px -14px rgba(15, 23, 42, 0.3);
    overflow: hidden;
  }
  .fr-item {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border: 0;
    border-top: 1px solid #f1f5f9;
    background: #fff;
    text-align: left;
    cursor: pointer;
    font: inherit;
    &:first-child { border-top: 0; }
    &:hover:not(:disabled) { background: #f5f3ff; }
    &:disabled { cursor: default; opacity: 0.6; }
  }
  .fr-msg { padding: 10px 12px; color: #64748b; font-size: 0.88rem; }
  .fr-msg.err { color: #b91c1c; }
  .fr-foot { display: flex; gap: 8px; flex-wrap: wrap; padding: 8px 12px; border-top: 1px solid #f1f5f9; background: #f8fafc; }
}
.aj-help {
  font-size: 0.88rem;
  color: #4c1d95;
  background: #f5f3ff;
  border: 1px solid #ddd6fe;
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.aj-all {
  display: flex;
  gap: 8px;
  align-items: center;
  color: #334155;
  font-weight: 600;
  input { width: 18px; height: 18px; accent-color: #7c3aed; }
}
.dcount {
  margin-left: 6px;
  background: #b91c1c;
  color: #fff;
  border-radius: 999px;
  font-size: 0.7rem;
  padding: 1px 7px;
}
.dk {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  .dkp {
    border: 1px solid #e8ecf2;
    border-radius: 12px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    b { font-size: 1.5rem; font-weight: 800; }
    span { font-size: 0.78rem; color: #64748b; font-weight: 600; }
    &.ok b { color: #15803d; }
    &.warn b { color: #b45309; }
  }
}
.why { font-size: 0.85rem; color: #475569; max-width: 360px; }
.okbox { color: #15803d; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px 12px; font-weight: 700; }
.marked { display: flex; flex-direction: column; gap: 6px; padding-left: 18px; }
@media (max-width: 860px) {
  .dk { grid-template-columns: 1fr; }
  .ajrow.pt { grid-template-columns: 1fr 1fr; }
  .ajrow.pt > .ord { grid-column: 1 / -1; flex-direction: row; }
  .ajrow.pt > .aj-in:not(.code) { grid-column: 1 / -1; }
  .ajrow.pt > .whole, .ajrow.pt > .rinde, .ajrow.pt > .rhelp { grid-column: 1 / -1; }
  .ajrow.new.withcode { grid-template-columns: 1fr 1fr; }
  .ajrow.new.withcode > .btn { grid-column: 1 / -1; }
}
</style>
