<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import bodegaService, { type BodegaMaterial } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import { errMsg, fmtDay, money, qty, unitPrice } from './bodegaUtils'
import './bodega.css'

/** Inventario de bodega: cuánto hay y cuánto vale (costo promedio, sin IVA). Sin mínimos. */
const { error } = useToast()
const items = ref<BodegaMaterial[]>([])
const loading = ref(true)
const q = ref('')
const onlyStock = ref(true)
onMounted(async () => {
  try {
    items.value = await bodegaService.inventory()
  } catch (e) {
    error(errMsg(e, 'No se pudo cargar el inventario.'))
  } finally {
    loading.value = false
  }
})
const list = computed(() => {
  const t = q.value.trim().toLowerCase()
  return items.value.filter((m) => (!onlyStock.value || m.quantity > 0) && (!t || m.name.toLowerCase().includes(t)))
})
const totalValue = computed(() => items.value.reduce((s, m) => s + (m.quantity > 0 ? m.value : 0), 0))
const withStock = computed(() => items.value.filter((m) => m.quantity > 0).length)
</script>

<template>
  <div class="bd-page">
    <div class="bd-head"><div><h1><i class="fa-solid fa-boxes-stacked"></i>Inventario de bodega</h1><p>Lo que hay ahora en bodega. Sube con cada ficha de ingreso y baja con cada envío a producción. No vuelve a cero al cambiar de mes.</p></div></div>
    <div v-if="loading" class="bd-loading">Cargando…</div>
    <template v-else>
      <div class="bd-kpis k2">
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-sack-dollar"></i>Valor en bodega</span><span class="v">{{ money(totalValue) }}</span><span class="s">al costo promedio, sin IVA</span></div>
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-box-open"></i>Productos con stock</span><span class="v">{{ withStock }}</span><span class="s">de {{ items.length }} en el catálogo</span></div>
      </div>
      <div class="bd-row" style="justify-content: flex-start">
        <div class="bd-search" style="flex: 1; min-width: 200px"><i class="fa-solid fa-magnifying-glass"></i><input v-model="q" class="bd-inp" placeholder="Buscar producto" aria-label="Buscar producto" /></div>
        <label class="bd-check" style="accent-color: #812a73"><input v-model="onlyStock" type="checkbox" /><span>Solo con stock</span></label>
      </div>
      <div class="bd-panel">
        <ul v-if="list.length" class="bd-list">
          <li v-for="m in list" :key="m.id">
            <div class="l"><b>{{ m.name }}</b><span>{{ unitPrice(m.unitCost, m.unit) }} · últ. mov. {{ fmtDay(m.lastMovementDay) }}</span></div>
            <div class="r"><b>{{ qty(m.quantity, m.unit) }}</b><span>{{ money(m.quantity > 0 ? m.value : 0) }}</span></div>
          </li>
        </ul>
        <div v-else class="bd-empty"><p>{{ q ? `Ningún producto coincide con "${q}".` : 'No hay productos con stock.' }}</p></div>
      </div>
    </template>
  </div>
</template>
