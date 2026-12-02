<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { inventoryService, type CatalogDifference, type CatalogDifferences, type InventoryCompany } from '@/services/inventory.service'

/**
 * Revisar diferencias (lista maestra P1e, solo lectura): productos de las islas o vendidos que no están en la
 * lista. Marcar "No se produce en planta" guarda solo esa marca; si falla, el error sale junto a la fila.
 */
const props = defineProps<{ company: InventoryCompany }>()
const emit = defineEmits<{ count: [n: number] }>()

const diffs = ref<CatalogDifferences | null>(null)
const loading = ref(false)
const error = ref('')
const marking = ref('')
const rowError = ref<Record<string, string>>({})

async function load() {
  loading.value = true
  error.value = ''
  rowError.value = {}
  try {
    diffs.value = await inventoryService.getCatalogDifferences(props.company)
    emit('count', diffs.value.pending.length)
  } catch (e: any) {
    error.value = e?.message || 'No se pudieron revisar las diferencias.'
  } finally {
    loading.value = false
  }
}
async function mark(d: CatalogDifference, ignore: boolean) {
  marking.value = d.key
  delete rowError.value[d.key]
  try {
    diffs.value = await inventoryService.markCatalogDifference({ company: props.company, key: d.key, label: d.name, ignore })
    emit('count', diffs.value.pending.length)
  } catch (e: any) {
    rowError.value[d.key] = e?.message || 'No se pudo guardar la marca.'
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
watch(() => props.company, () => { diffs.value = null; emit('count', 0); load() })
onMounted(load)
</script>

<template>
  <section class="panel">
    <h2>Revisar diferencias · Producto terminado</h2>
    <p class="sub" style="margin: 0">
      Productos que las islas tienen configurados como Producción (sin suministros) o que se vendieron en los últimos
      30 días, y que no están en tu lista. Cada uno se decide una sola vez: si se produce en la planta, agrégalo en
      <b>Productos</b> con su código; si no, márcalo como <b>No se produce en planta</b>. Esta pantalla no cambia nada
      en las islas.
    </p>
    <div v-if="loading" class="muted">Revisando… puede tardar unos segundos.</div>
    <p v-else-if="error" class="error">{{ error }} <button class="btn sm ghost" @click="load">Reintentar</button></p>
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
              <td>
                <button v-if="d.kind !== 'desactivado'" class="btn sm ghost" :disabled="marking === d.key" @click="mark(d, true)">No se produce en planta</button>
                <span v-if="rowError[d.key]" class="row-err">{{ rowError[d.key] }}</span>
              </td>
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
            <span v-if="rowError[d.key]" class="row-err">{{ rowError[d.key] }}</span>
          </li>
        </ul>
      </details>
      <div><button class="btn sm ghost" @click="load">↻ Revisar de nuevo</button></div>
    </template>
  </section>
</template>

<style lang="scss" scoped>
@use '@/views/inventory/inventory.scss';
.dk {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;
  .dkp {
    border: 1px solid #e8ecf2; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column;
    b { font-size: 1.5rem; font-weight: 800; }
    span { font-size: 0.78rem; color: #64748b; font-weight: 600; }
    &.ok b { color: #15803d; }
    &.warn b { color: #b45309; }
  }
}
.why { font-size: 0.85rem; color: #475569; max-width: 360px; }
.okbox { color: #15803d; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px 12px; font-weight: 700; }
.marked { display: flex; flex-direction: column; gap: 6px; padding-left: 18px; }
.row-err { display: block; margin-top: 4px; font-size: 0.8rem; color: #b91c1c; }
@media (max-width: 860px) { .dk { grid-template-columns: 1fr; } }
</style>
