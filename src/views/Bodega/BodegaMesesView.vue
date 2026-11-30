<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import bodegaService, { type MonthSummary } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import CompanyTable from './components/CompanyTable.vue'
import { errMsg, money, monthName, pl } from './bodegaUtils'
import './bodega.css'

/** Meses anteriores: cada mes se cierra solo el último día a medianoche y queda para consulta. No se edita. */
const route = useRoute()
const router = useRouter()
const { error } = useToast()
const months = ref<MonthSummary[]>([])
const loading = ref(true)
onMounted(async () => {
  try {
    months.value = await bodegaService.closedMonths()
  } catch (e) {
    error(errMsg(e, 'No se pudieron cargar los meses anteriores.'))
  } finally {
    loading.value = false
  }
})
// La lista trae solo totales por mes; el detalle por producto se pide al abrir el mes (revisión de Diego).
const selected = ref<MonthSummary | null>(null)
const loadingMonth = ref(false)
async function openMonth(mes: unknown) {
  selected.value = null
  if (typeof mes !== 'string' || !/^\d{4}-\d{2}$/.test(mes)) return
  loadingMonth.value = true
  try {
    selected.value = await bodegaService.summary(mes)
  } catch (e) {
    error(errMsg(e, 'No se pudo cargar el mes.'))
  } finally {
    loadingMonth.value = false
  }
}
watch(() => route.query.mes, openMonth, { immediate: true })
</script>

<template>
  <div class="bd-page">
    <div v-if="loadingMonth" class="bd-loading">Cargando el mes…</div>
    <template v-else-if="selected">
      <div><button class="bd-link" @click="router.push('/bodega/meses')"><i class="fa-solid fa-arrow-left"></i> Meses anteriores</button></div>
      <div class="bd-head">
        <div><h1><i class="fa-solid fa-box-archive"></i>{{ monthName(selected.month) }}</h1><p>Mes cerrado. Queda para consulta; no se puede editar.</p></div>
        <span class="bd-pill muted"><i class="fa-solid fa-lock"></i> Cerrado · solo consulta</span>
      </div>
      <div class="bd-kpis k4">
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-truck-ramp-box"></i>Entró a bodega</span><span class="v">{{ money(selected.entered.total) }}</span><span class="s">{{ selected.entered.count }} {{ pl(selected.entered.count, 'ficha', 'fichas') }}</span></div>
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-circle-check"></i>Pagado en el mes</span><span class="v">{{ money(selected.paid.total) }}</span><span class="s">{{ selected.paid.count }} {{ pl(selected.paid.count, 'factura', 'facturas') }}</span></div>
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-store"></i>La Finestra</span><span class="v">{{ money(selected.companies.nicole.value) }}</span><span class="s">{{ selected.companies.nicole.dispatches }} {{ pl(selected.companies.nicole.dispatches, 'envío', 'envíos') }}</span></div>
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-cake-candles"></i>Sucrenda</span><span class="v">{{ money(selected.companies.sucree.value) }}</span><span class="s">{{ selected.companies.sucree.dispatches }} {{ pl(selected.companies.sucree.dispatches, 'envío', 'envíos') }}</span></div>
      </div>
      <div class="bd-panel"><div class="bd-panel-h"><h3>Lo que recibió cada empresa</h3><span>{{ monthName(selected.month) }}</span></div><CompanyTable :products="selected.products" empty-text="No hubo envíos ese mes." /></div>
    </template>
    <template v-else>
      <div class="bd-head"><div><h1><i class="fa-solid fa-box-archive"></i>Meses anteriores</h1><p>Cada mes se cierra solo el último día a medianoche. Aquí quedan para consulta; no se pueden editar.</p></div></div>
      <div v-if="loading" class="bd-loading">Cargando…</div>
      <div v-else-if="!months.length" class="bd-panel"><div class="bd-empty"><i class="fa-solid fa-box-archive"></i><p>Todavía no hay meses cerrados. El primero aparecerá aquí cuando termine este mes.</p></div></div>
      <div v-else class="bd-mgrid">
        <button v-for="m in months" :key="m.month" class="bd-mcard" @click="router.push({ path: '/bodega/meses', query: { mes: m.month } })">
          <div class="mh"><b>{{ monthName(m.month) }}</b><span class="bd-pill muted"><i class="fa-solid fa-lock"></i> Cerrado</span></div>
          <dl>
            <dt>Entró a bodega</dt><dd>{{ money(m.entered.total) }}</dd>
            <dt>Pagado</dt><dd>{{ money(m.paid.total) }}</dd>
            <dt><span class="bd-dot nicole"></span>La Finestra</dt><dd>{{ money(m.companies.nicole.value) }}</dd>
            <dt><span class="bd-dot sucree"></span>Sucrenda</dt><dd>{{ money(m.companies.sucree.value) }}</dd>
          </dl>
          <span class="go">Ver detalle <i class="fa-solid fa-arrow-right"></i></span>
        </button>
      </div>
    </template>
  </div>
</template>
