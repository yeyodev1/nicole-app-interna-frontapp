<script setup lang="ts">
import type { InventoryCatalogProduct } from '@/services/inventory.service'
import type { CatalogMeta } from '@/composables/useCatalogMeta'
import MoveButtons from './MoveButtons.vue'

/**
 * Una fila de producto en Ajustes. En Producto terminado (pt) suma ▲▼, Activo/Desactivado y "Es entero"
 * con su rendimiento. Valida aquí lo que es de la fila (nombre vacío, código ya guardado) y avisa al padre.
 */
const props = defineProps<{
  product: InventoryCatalogProduct
  units: string[]
  pt: boolean
  first: boolean
  last: boolean
  codeLocked: boolean
  active: boolean
  showWhole: boolean
  meta: CatalogMeta | null
  portionGroups: Array<{ name: string; products: InventoryCatalogProduct[] }>
}>()
const emit = defineEmits<{
  move: [d: -1 | 1]
  rename: [field: 'name' | 'code', value: string]
  unit: [value: string]
  toggle: []
  remove: []
  whole: [on: boolean]
  yield: [patch: { portions?: number | null; portionCode?: string }]
}>()

function onRename(field: 'name' | 'code', ev: Event) {
  const input = ev.target as HTMLInputElement
  const v = input.value.trim()
  // Un código ya guardado no se cambia; un nombre o código vacío vuelve a lo que estaba.
  if ((field === 'code' && props.codeLocked) || !v) {
    input.value = props.product[field]
    return
  }
  emit('rename', field, v)
}
const onPortions = (ev: Event) => {
  const v = (ev.target as HTMLInputElement).value
  emit('yield', { portions: v === '' ? null : Number(v) })
}
</script>

<template>
  <div class="ajrow" :class="{ pt, off: pt && !active }">
    <MoveButtons v-if="pt" :first="first" :last="last" :label="product.name" @move="d => emit('move', d)" />
    <input class="aj-in" :value="product.name" maxlength="80" aria-label="Nombre del producto" @change="onRename('name', $event)" />
    <input
      class="aj-in code"
      :value="product.code"
      maxlength="30"
      aria-label="Código"
      :readonly="codeLocked"
      :title="codeLocked ? 'El código de un producto guardado no se cambia' : ''"
      @change="onRename('code', $event)"
    />
    <select :value="product.unit" aria-label="Unidad" @change="emit('unit', ($event.target as HTMLSelectElement).value)">
      <option v-for="u in units" :key="u" :value="u">{{ u }}</option>
    </select>
    <button v-if="pt" class="tog" :class="{ offb: !active }" :aria-pressed="active" @click="emit('toggle')">
      {{ active ? '● Activo' : '○ Desactivado' }}
    </button>
    <button class="rm" :aria-label="`Borrar ${product.name}`" @click="emit('remove')">✕</button>
    <template v-if="pt && active && showWhole">
      <label class="whole">
        <input type="checkbox" :checked="!!meta?.whole" @change="emit('whole', ($event.target as HTMLInputElement).checked)" />
        Es entero: tiene rendimiento en porciones
      </label>
      <template v-if="meta?.whole">
        <div class="rinde" :class="{ pend: !meta.portions || !meta.portionCode }">
          <span>1 {{ product.name }} rinde</span>
          <input
            :value="meta.portions ?? ''"
            type="number"
            min="1"
            max="500"
            step="1"
            inputmode="numeric"
            :aria-label="`Porciones que rinde ${product.name}`"
            @input="onPortions"
          />
          <span>porciones de</span>
          <select
            :value="meta.portionCode"
            :aria-label="`Producto porción de ${product.name}`"
            @change="emit('yield', { portionCode: ($event.target as HTMLSelectElement).value })"
          >
            <option value="">Elige la porción…</option>
            <optgroup v-for="g in portionGroups" :key="g.name" :label="g.name">
              <option v-for="o in g.products" :key="o.code" :value="o.code">{{ o.name }} · {{ o.code }}</option>
            </optgroup>
          </select>
        </div>
        <p class="rhelp">
          Solo aparecen productos activos que ya están en esta lista. Si la porción no aparece, agrégala primero
          en su categoría con su código de Contífico.
        </p>
      </template>
    </template>
  </div>
</template>

<style lang="scss" scoped>
@use '@/views/inventory/inventory.scss';
.ajrow.pt { grid-template-columns: 28px 1fr 130px 110px 120px 42px; }
.ajrow.off .aj-in { color: #94a3b8; text-decoration: line-through; }
.aj-in.code[readonly] { background: #f8fafc; cursor: not-allowed; }
.tog {
  height: 42px; border-radius: 10px; border: 1px solid #a7f3d0; background: #ecfdf5; color: #15803d;
  font-size: 0.78rem; font-weight: 800; cursor: pointer; white-space: nowrap;
  &.offb { border-color: #cbd5e1; background: #f1f5f9; color: #475569; }
}
.whole {
  grid-column: 2 / -1; display: flex; gap: 8px; align-items: center; font-size: 0.85rem; font-weight: 600; color: #334155;
  input { width: 18px; height: 18px; accent-color: #7c3aed; }
}
.rinde {
  grid-column: 2 / -1; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 0.85rem; color: #4c1d95;
  background: #f5f3ff; border: 1px dashed #ddd6fe; border-radius: 10px; padding: 6px 10px;
  input { width: 70px; height: 36px; text-align: center; }
  select { height: 36px; max-width: 100%; min-width: 0; }
  &.pend { background: #fffbeb; border-color: #fde68a; color: #92400e; }
}
.rhelp { grid-column: 2 / -1; margin: -2px 0 0; font-size: 0.76rem; color: #64748b; }
@media (max-width: 860px) {
  .ajrow.pt { grid-template-columns: 1fr 1fr; }
  .ajrow.pt > .ord { grid-column: 1 / -1; }
  .ajrow.pt > .aj-in:not(.code) { grid-column: 1 / -1; }
  .ajrow.pt > .whole, .ajrow.pt > .rinde, .ajrow.pt > .rhelp { grid-column: 1 / -1; }
}
</style>
