<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import {
  inventoryService,
  type InventoryCatalog,
  type InventoryCompany,
  type InventoryProductBlock,
} from '@/services/inventory.service'
import { clearMasterCache } from '@/composables/useMasterList'
import { useCatalogMeta, ck } from '@/composables/useCatalogMeta'
import MoveButtons from '@/components/inventory-settings/MoveButtons.vue'
import ProductRow from '@/components/inventory-settings/ProductRow.vue'
import ContificoProductPicker from '@/components/inventory-settings/ContificoProductPicker.vue'
import CatalogDifferencesPanel from '@/components/inventory-settings/CatalogDifferencesPanel.vue'
import DeleteConfirmDialog from '@/components/inventory-settings/DeleteConfirmDialog.vue'
import { useCatalogEdits } from '@/composables/useCatalogEdits'

/**
 * Ajustes generales (solo el Jefe de Operaciones): el catálogo general de productos por empresa.
 * "Producto terminado" es la lista de la toma de inventario y también la del Ingreso de producción
 * (tablet); sus códigos deben existir en Contífico (el servidor lo revisa al guardar).
 * Los cambios se guardan con "Guardar cambios". Lo que ya se contó o se ingresó no cambia.
 *
 * Lista maestra P1c (Operaciones, 30/11/2026), solo en Producto terminado: ▲▼ ordenan, Activo/Desactivado,
 * "Es entero" con su rendimiento (useCatalogMeta), el código guardado no se edita y uno nuevo se elige en
 * Contífico (ContificoProductPicker). Si hay cambios sin guardar, se pregunta al salir o al cerrar la pestaña.
 */

const BLOCK_KEYS: InventoryProductBlock[] = ['pt', 'pp', 'mp']

const company = ref<InventoryCompany>('nicole')
const blockKey = ref<InventoryProductBlock>('pt')
const catalog = ref<InventoryCatalog | null>(null)
const original = ref('')
const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const saveMsg = ref('')
const saveError = ref('')

const manualCi = ref<number | null>(null) // categoría donde se escribe el código a mano

const { meta, metaOf, isActive, isWhole, loadMeta, toggleActive, setWhole, portionOptions, incompleteWhole, metaPayload } = useCatalogMeta(catalog)
const savedCodes = ref<Set<string>>(new Set()) // códigos ya guardados: no se editan
const showAllWhole = ref(false)
/** Sugerido para tortas enteras (código CAKE-) y panettones enteros; Ricardo puede marcar otros. */
const suggestedWhole = (p: { code: string; name: string }) => /^cake-/i.test(p.code) || /^panettone/i.test(p.name.trim())
const showWholeBox = (p: { code: string; name: string }) => showAllWhole.value || suggestedWhole(p) || isWhole(p.code)

const snapshot = () => JSON.stringify({ catalog: catalog.value, meta: meta.value })
function setLoaded(c: InventoryCatalog) {
  catalog.value = c
  loadMeta(c)
  savedCodes.value = new Set(c.blocks.flatMap(b => b.categories.flatMap(cat => cat.products.map(p => ck(p.code)))))
  original.value = snapshot()
}

const dirty = computed(() => !!catalog.value && snapshot() !== original.value)
const block = computed(() => catalog.value?.blocks.find(b => b.key === blockKey.value))
const {
  newCategory, newUnit, newProduct, newCode, pendingDelete, canDeactivate,
  addCategory, renameCategory, removeCategory, removeProduct, confirmDelete, deactivateInstead,
  addProduct, pick, move, addUnit, removeUnit,
} = useCatalogEdits({ catalog, block, blockKey, isActive, toggleActive, fail: (m: string) => (saveError.value = m) })

async function load() {
  loading.value = true
  loadError.value = ''
  saveMsg.value = ''
  manualCi.value = null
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

async function save() {
  if (!catalog.value) return
  saveError.value = ''
  saveMsg.value = ''
  // Un entero marcado sin rendimiento completo no se puede guardar a medias.
  const missing = incompleteWhole()
  if (missing) {
    saveError.value = `Completa el rendimiento de "${missing}" (cuántas porciones y de qué producto) o desmarca "Es entero".`
    return
  }
  saving.value = true
  try {
    const { catalog: saved, aviso } = await inventoryService.saveCatalog({
      company: company.value,
      blocks: catalog.value.blocks,
      units: catalog.value.units,
      productMeta: metaPayload(),
      baseUpdatedAt: catalog.value.updatedAt ?? null,
    })
    setLoaded(saved)
    clearMasterCache()
    saveMsg.value = aviso ? `✓ Cambios guardados. ${aviso}` : '✓ Cambios guardados'
  } catch (e: any) {
    saveError.value = e?.message || 'No se pudieron guardar los cambios.'
  } finally {
    saving.value = false
  }
}

// Ya no se guarda solo al salir (el último en guardar pisaba al otro): se pregunta, también al cerrar la pestaña.
onBeforeRouteLeave(() => {
  if (dirty.value && !saving.value) return window.confirm('Tienes cambios sin guardar en Ajustes generales. ¿Salir sin guardar?')
  return true
})
const onBeforeUnload = (e: BeforeUnloadEvent) => {
  if (dirty.value && !saving.value) e.preventDefault()
}

// Revisar diferencias (lista maestra P1e): el panel se monta la primera vez que se abre y queda vivo.
const view = ref<'productos' | 'diferencias'>('productos')
const diffsOpened = ref(false)
const diffsCount = ref(0)
watch(view, v => { if (v === 'diferencias') diffsOpened.value = true })

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
  load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))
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
    <template v-else-if="catalog && block">
      <div class="seg">
        <button :class="{ sel: view === 'productos' }" @click="view = 'productos'">Productos</button>
        <button :class="{ sel: view === 'diferencias' }" @click="view = 'diferencias'">
          Revisar diferencias<span v-if="diffsCount" class="dcount">{{ diffsCount }}</span>
        </button>
      </div>

      <CatalogDifferencesPanel v-if="diffsOpened" v-show="view === 'diferencias'" :company="company" @count="n => (diffsCount = n)" />

      <template v-if="view === 'productos'">
        <section class="panel">
          <h2>Productos</h2>
          <div class="seg">
            <button v-for="k in BLOCK_KEYS" :key="k" :class="{ sel: blockKey === k }" @click="blockKey = k; manualCi = null">
              {{ catalog.blocks.find(b => b.key === k)?.title }}
            </button>
          </div>

          <div class="field">
            <label for="aj-title">Nombre del bloque</label>
            <input id="aj-title" v-model.trim="block.title" class="aj-in strong" style="max-width: 360px" maxlength="60" />
          </div>

          <template v-if="blockKey === 'pt'">
            <p class="sub">
              Esta lista es la del Ingreso de producción y la de la toma de inventario. Crea primero el producto en
              Contífico y copia aquí su código tal cual: al guardar se revisa que exista en Contífico.
            </p>
            <div class="aj-help">
              <span>
                <b>▲ ▼</b> ordenan categorías y productos. <b>Activo / Desactivado</b>: un producto desactivado no se
                borra; deja de ofrecerse para producir y contar. Un producto que ya tiene fichas o tomas no se puede
                borrar ni cambiar de código. <b>Es entero</b> (tortas enteras y panettones): indica cuántas porciones
                rinde y de qué producto de la lista.
              </span>
              <label class="aj-all"><input v-model="showAllWhole" type="checkbox" /> Mostrar "Es entero" en todos los productos</label>
            </div>
          </template>

          <div class="field">
            <span class="lab">Categorías y productos · nombre, código y unidad</span>
            <div class="ajcats">
              <div v-for="(c, ci) in block.categories" :key="`${blockKey}-${ci}`" class="ajcat">
                <div class="ajcat-h">
                  <MoveButtons :first="ci === 0" :last="ci === block.categories.length - 1" :label="`categoría ${c.name}`" @move="d => move(block!.categories, ci, d)" />
                  <input class="aj-in strong" :value="c.name" maxlength="80" aria-label="Nombre de la categoría" @change="renameCategory(ci, $event)" />
                  <span class="old">{{ c.products.length }} productos</span>
                  <button
                    class="rm"
                    :disabled="c.products.length > 0"
                    :title="c.products.length ? 'Primero quita sus productos' : 'Borrar categoría'"
                    :aria-label="`Borrar categoría ${c.name}`"
                    @click="removeCategory(ci)"
                  >✕</button>
                </div>
                <ProductRow
                  v-for="(p, pi) in c.products"
                  :key="`${p.code}-${pi}`"
                  :product="p"
                  :units="catalog.units"
                  :pt="blockKey === 'pt'"
                  :first="pi === 0"
                  :last="pi === c.products.length - 1"
                  :code-locked="savedCodes.has(ck(p.code))"
                  :active="isActive(p.code)"
                  :show-whole="showWholeBox(p)"
                  :meta="isWhole(p.code) ? metaOf(p.code) : null"
                  :portion-groups="isWhole(p.code) ? portionOptions(p.code) : []"
                  @move="d => move(c.products, pi, d)"
                  @rename="(field, v) => (p[field] = v)"
                  @unit="v => (p.unit = v)"
                  @toggle="toggleActive(p.code)"
                  @remove="removeProduct(ci, pi)"
                  @whole="on => setWhole(p.code, on)"
                  @yield="patch => Object.assign(metaOf(p.code), patch)"
                />
                <ContificoProductPicker
                  v-if="blockKey === 'pt' && manualCi !== ci"
                  :company="company"
                  :category="c.name"
                  @pick="r => pick(ci, r)"
                  @manual="manualCi = ci"
                />
                <div v-else class="ajrow new" :class="{ withcode: blockKey === 'pt' }">
                  <input v-model="newProduct[ci]" class="aj-in" maxlength="80" :placeholder="`Nuevo producto en ${c.name}…`" @keydown.enter="addProduct(ci)" />
                  <input
                    v-if="blockKey === 'pt'"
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
    </template>

    <DeleteConfirmDialog
      :pending="pendingDelete"
      :can-deactivate="canDeactivate"
      @cancel="pendingDelete = null"
      @confirm="confirmDelete"
      @deactivate="deactivateInstead"
    />
  </div>
</template>

<style lang="scss" scoped>
@use './inventory.scss';
.ajrow.new.withcode { grid-template-columns: 1fr 150px auto; }
.aj-help {
  font-size: 0.88rem; color: #4c1d95; background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 10px;
  padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;
}
.aj-all {
  display: flex; gap: 8px; align-items: center; color: #334155; font-weight: 600;
  input { width: 18px; height: 18px; accent-color: #7c3aed; }
}
.dcount { margin-left: 6px; background: #b91c1c; color: #fff; border-radius: 999px; font-size: 0.7rem; padding: 1px 7px; }
@media (max-width: 860px) {
  .ajrow.new.withcode { grid-template-columns: 1fr 1fr; }
  .ajrow.new.withcode > .btn { grid-column: 1 / -1; }
}
</style>
