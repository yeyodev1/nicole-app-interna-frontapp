<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import bodegaService, { type MonthSummary, type Receipt, COMPANY_LABEL } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import CompanyTable from './components/CompanyTable.vue'
import PayButton from './components/PayButton.vue'
import { errMsg, fmtDay, money, monthName, pl, daysBetween, todayEc } from './bodegaUtils'
import './bodega.css'

/** Este mes: lo que entró, lo pagado, lo vencido y lo que recibió cada empresa. Se reinicia solo el día 1. */
const { success, error } = useToast()
const s = ref<MonthSummary | null>(null)
const loading = ref(true)
const busyId = ref('')

const load = async () => {
  try {
    s.value = await bodegaService.summary()
  } catch (e) {
    error(errMsg(e, 'No se pudo cargar el mes.'))
  } finally {
    loading.value = false
  }
}
onMounted(load)

const closesText = computed(() => {
  if (!s.value) return ''
  const [y, m] = s.value.month.split('-').map(Number) as [number, number]
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  return last === todayEc() ? 'hoy a medianoche' : `el ${fmtDay(last)} a medianoche`
})
const overdueDays = (r: Receipt) => daysBetween(todayEc(), r.dueDate)

async function pay(r: Receipt) {
  busyId.value = r.id
  try {
    await bodegaService.pay(r.id)
    success(`Factura ${r.invoiceRef} marcada como pagada.`)
    await load()
  } catch (e) {
    error(errMsg(e, 'No se pudo marcar como pagada.'))
  } finally {
    busyId.value = ''
  }
}
</script>

<template>
  <div class="bd-page">
    <div v-if="loading" class="bd-loading">Cargando…</div>
    <template v-else-if="s">
      <div class="bd-head">
        <div><h1><i class="fa-solid fa-chart-simple"></i>{{ monthName(s.month) }}</h1><p>Lo que entró, lo que se pagó, lo vencido y lo que salió a producción en el mes.</p></div>
        <span class="bd-pill brand"><i class="fa-solid fa-clock"></i> Mes en curso · se cierra {{ closesText }}</span>
      </div>

      <div class="bd-kpis">
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-truck-ramp-box"></i>Entró a bodega</span><span class="v">{{ money(s.entered.total) }}</span><span class="s">{{ s.entered.count }} {{ pl(s.entered.count, 'ficha', 'fichas') }} de ingreso</span></div>
        <div class="bd-kpi"><span class="k"><i class="fa-solid fa-circle-check"></i>Pagado en el mes</span><span class="v">{{ money(s.paid.total) }}</span><span class="s">{{ s.paid.count }} {{ pl(s.paid.count, 'factura pagada', 'facturas pagadas') }}</span></div>
        <div class="bd-kpi" :class="{ alert: s.overdue?.count }"><span class="k"><i class="fa-solid fa-triangle-exclamation"></i>Vencido</span><span class="v">{{ money(s.overdue?.total || 0) }}</span><span class="s">{{ s.overdue?.count ? `${s.overdue.count} ${pl(s.overdue.count, 'factura vencida', 'facturas vencidas')}` : 'ninguna factura vencida' }}</span></div>
      </div>

      <div class="bd-dest2">
        <div v-for="c in (['nicole', 'sucree'] as const)" :key="c" class="bd-dest" :class="c">
          <div>
            <div class="dk"><i class="fa-solid" :class="c === 'nicole' ? 'fa-store' : 'fa-cake-candles'"></i> Enviado a {{ COMPANY_LABEL[c] }}</div>
            <div class="dv">{{ money(s.companies[c].value) }}</div>
            <div class="ds">{{ s.companies[c].dispatches }} {{ pl(s.companies[c].dispatches, 'envío', 'envíos') }} · {{ s.companies[c].products }} {{ pl(s.companies[c].products, 'producto', 'productos') }}</div>
          </div>
          <router-link class="bd-btn sec sm" :to="{ path: '/bodega/enviar', query: { a: c } }"><i class="fa-solid fa-dolly"></i> Enviar</router-link>
        </div>
      </div>

      <div class="bd-grid2">
        <div class="bd-panel"><div class="bd-panel-h"><h3>Lo que recibió cada empresa</h3><span>cantidad y valor al costo promedio</span></div><CompanyTable :products="s.products" /></div>
        <div class="bd-panel">
          <div class="bd-panel-h"><h3>Facturas vencidas</h3><span>{{ s.overdue?.count || 0 }}</span></div>
          <ul v-if="s.overdue?.count" class="bd-list">
            <li v-for="r in s.overdue.receipts" :key="r.id">
              <div class="l"><b>{{ r.provider.name }}</b><span>Fact. {{ r.invoiceRef }} · {{ money(r.invoiceTotal) }}</span><span><span class="bd-pill bad">Vencida hace {{ overdueDays(r) }} {{ pl(overdueDays(r), 'día', 'días') }}</span></span></div>
              <div class="r"><PayButton :paid="false" :busy="busyId === r.id" @toggle="pay(r)" /></div>
            </li>
          </ul>
          <div v-else class="bd-empty"><i class="fa-solid fa-circle-check"></i><p>No hay facturas vencidas.</p></div>
          <div class="bd-panel-f"><router-link class="bd-link" to="/bodega/fichas">Ver todas las fichas</router-link></div>
        </div>
      </div>
    </template>
  </div>
</template>
