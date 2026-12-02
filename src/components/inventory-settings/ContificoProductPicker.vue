<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'
import { inventoryService, type InventoryCompany } from '@/services/inventory.service'

/**
 * Buscador de Contífico para agregar a una categoría de Producto terminado: se elige el producto en vez de
 * copiar el código. Cada búsqueda lleva un número: si llega una respuesta vieja después de una nueva, se ignora.
 */
type Found = { code: string; name: string; active: boolean; inList: boolean }
const props = defineProps<{ company: InventoryCompany; category: string }>()
const emit = defineEmits<{ pick: [r: Found]; manual: [] }>()

const q = ref('')
const results = ref<Found[]>([])
const loading = ref(false)
const error = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0

async function runSearch(fresh = false) {
  clearTimeout(timer)
  const text = q.value.trim()
  const mine = ++seq
  if (text.length < 2) {
    results.value = []
    loading.value = false
    return
  }
  loading.value = true
  error.value = ''
  try {
    const found = await inventoryService.searchContificoProducts(props.company, text, fresh)
    if (mine === seq) results.value = found
  } catch (e: any) {
    if (mine === seq) error.value = e?.message || 'No se pudo buscar en Contífico.'
  } finally {
    if (mine === seq) loading.value = false
  }
}
function onInput(ev: Event) {
  q.value = (ev.target as HTMLInputElement).value
  clearTimeout(timer)
  timer = setTimeout(() => runSearch(false), 350)
}
function pick(r: Found) {
  seq++
  q.value = ''
  results.value = []
  emit('pick', r)
}
onBeforeUnmount(() => {
  clearTimeout(timer)
  seq++
})
</script>

<template>
  <div class="finder">
    <input
      class="aj-in"
      maxlength="80"
      :placeholder="`Agregar a ${category}: busca en Contífico por nombre o código…`"
      :value="q"
      autocomplete="off"
      @input="onInput"
    />
    <div v-if="q.trim().length >= 2" class="finder-res">
      <div v-if="loading" class="fr-msg">Buscando en Contífico…</div>
      <div v-else-if="error" class="fr-msg err">{{ error }}</div>
      <template v-else>
        <button v-for="r in results" :key="r.code" class="fr-item" :disabled="r.inList" @click="pick(r)">
          <span><b>{{ r.name }}</b> · {{ r.code }}</span>
          <span v-if="r.inList" class="pill locked">Ya está en la lista</span>
          <span v-else-if="!r.active" class="pill">Inactivo en Contífico</span>
        </button>
        <div v-if="!results.length" class="fr-msg">No aparece en la copia del catálogo de Contífico.</div>
        <div class="fr-foot">
          <button class="btn sm ghost" @click="runSearch(true)">¿No aparece? Buscar en Contífico ahora</button>
          <button class="btn sm ghost" @click="emit('manual')">Escribir el código a mano</button>
        </div>
      </template>
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use '@/views/inventory/inventory.scss';
.finder {
  padding: 8px 12px;
  background: #fbf9ff;
  .finder-res { margin-top: 6px; border: 1px solid #e8ecf2; border-radius: 12px; background: #fff; box-shadow: 0 12px 28px -14px rgba(15, 23, 42, 0.3); overflow: hidden; }
  .fr-item {
    width: 100%; display: flex; justify-content: space-between; gap: 10px; align-items: center; padding: 10px 12px;
    border: 0; border-top: 1px solid #f1f5f9; background: #fff; text-align: left; cursor: pointer; font: inherit;
    &:first-child { border-top: 0; }
    &:hover:not(:disabled) { background: #f5f3ff; }
    &:disabled { cursor: default; opacity: 0.6; }
  }
  .fr-msg { padding: 10px 12px; color: #64748b; font-size: 0.88rem; }
  .fr-msg.err { color: #b91c1c; }
  .fr-foot { display: flex; gap: 8px; flex-wrap: wrap; padding: 8px 12px; border-top: 1px solid #f1f5f9; background: #f8fafc; }
}
</style>
