<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import bodegaService, { type Receipt } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import ReceiptSheet from './components/ReceiptSheet.vue'
import PayButton from './components/PayButton.vue'
import { errMsg, fmtDay, money, monthName, pl, daysBetween, todayEc } from './bodegaUtils'
import './bodega.css'

/** Fichas de ingreso: solo se marca pagada o vencida. Pagar es un toque; desmarcar pide motivo. */
const route = useRoute()
const { success, error } = useToast()
const all = ref<Receipt[]>([])
const loading = ref(true)
const filter = ref<'todas' | 'vencidas' | 'pagadas'>('todas')
const openId = ref(String(route.query.nueva || ''))
const unpayId = ref('')
const busyId = ref('')
const highlight = ref(String(route.query.nueva || ''))

const load = async () => {
  try {
    all.value = await bodegaService.receipts('todas')
  } catch (e) {
    error(errMsg(e, 'No se pudieron cargar las fichas.'))
  } finally {
    loading.value = false
  }
}
onMounted(load)

const month = todayEc().slice(0, 7)
const counts = computed(() => ({
  todas: all.value.length,
  vencidas: all.value.filter((r) => r.overdue).length,
  pagadas: all.value.filter((r) => r.isPaid).length,
}))
const list = computed(() => all.value.filter((r) => (filter.value === 'vencidas' ? r.overdue : filter.value === 'pagadas' ? r.isPaid : true)))
const paidThisMonth = computed(() => all.value.filter((r) => r.isPaid && r.paidDay?.startsWith(month)).reduce((s, r) => s + r.invoiceTotal, 0))
const overdueTotal = computed(() => all.value.filter((r) => r.overdue).reduce((s, r) => s + r.invoiceTotal, 0))
const overdueDays = (r: Receipt) => daysBetween(todayEc(), r.dueDate)

function replace(r: Receipt) {
  const i = all.value.findIndex((x) => x.id === r.id)
  if (i >= 0) all.value[i] = { ...all.value[i], ...r, photos: undefined }
}
async function toggle(r: Receipt) {
  if (r.isPaid) {
    unpayId.value = r.id
    return
  }
  busyId.value = r.id
  try {
    replace(await bodegaService.pay(r.id))
    success(`Factura ${r.invoiceRef} marcada como pagada.`)
  } catch (e) {
    error(errMsg(e, 'No se pudo marcar como pagada.'))
  } finally {
    busyId.value = ''
  }
}
</script>

<template>
  <div class="bd-page">
    <div class="bd-head">
      <div><h1><i class="fa-solid fa-file-invoice-dollar"></i>Fichas de ingreso</h1><p>Cada factura de proveedor con su fecha de pago. Solo se marca si está pagada o vencida.</p></div>
      <router-link class="bd-btn pri sm" to="/bodega/ingreso"><i class="fa-solid fa-plus"></i> Nuevo ingreso</router-link>
    </div>
    <div class="bd-fstats">
      <div class="bd-fstat ok"><span>Pagado en {{ monthName(month).split(' ')[0]?.toLowerCase() }}</span><b>{{ money(paidThisMonth) }}</b></div>
      <div class="bd-fstat" :class="{ bad: counts.vencidas }"><span>Vencido</span><b>{{ money(overdueTotal) }}</b></div>
    </div>
    <div class="bd-chips" role="group" aria-label="Filtrar fichas">
      <button v-for="[k, t] in ([['todas', 'Todas'], ['vencidas', 'Vencidas'], ['pagadas', 'Pagadas']] as const)" :key="k" class="bd-chip" :class="{ on: filter === k }" :aria-pressed="filter === k" @click="filter = k">{{ t }}<em>{{ counts[k] }}</em></button>
    </div>
    <div v-if="loading" class="bd-loading">Cargando…</div>
    <div v-else class="bd-panel">
      <div class="bd-frow head"><span class="c-prov">Proveedor · factura</span><span class="c-ing">Ingreso</span><span class="c-pago">Fecha de pago</span><span class="c-tot">Total</span><span class="c-pay">Pagada</span></div>
      <div v-for="r in list" :key="r.id" class="bd-frow" :style="highlight === r.id ? 'background:#fbf1f9' : ''" role="button" tabindex="0" :aria-label="`Ver ficha ${r.number} de ${r.provider.name}`" @click="openId = r.id" @keydown.enter="openId = r.id">
        <div class="c-prov"><b>{{ r.provider.name }}</b><span>Fact. {{ r.invoiceRef }} · Ficha {{ r.number }}<template v-if="r.hasDifference"> · <span class="bd-difw">diferencia</span></template></span></div>
        <div class="c-ing">{{ fmtDay(r.receivedDay) }}</div>
        <div class="c-pago"><span>{{ fmtDay(r.dueDate) }}</span>
          <span v-if="r.isPaid" class="bd-pill ok">Pagada el {{ fmtDay(r.paidDay) }}</span>
          <span v-else-if="r.overdue" class="bd-pill bad">Vencida hace {{ overdueDays(r) }} {{ pl(overdueDays(r), 'día', 'días') }}</span>
        </div>
        <div class="c-tot">{{ money(r.invoiceTotal) }}</div>
        <div class="c-pay"><PayButton :paid="r.isPaid" :busy="busyId === r.id" @toggle="toggle(r)" /></div>
      </div>
      <div v-if="!list.length" class="bd-empty"><i class="fa-solid fa-inbox"></i><p>{{ all.length ? 'No hay fichas con este filtro.' : 'Todavía no hay fichas. Empieza con Nuevo ingreso.' }}</p></div>
    </div>
    <ReceiptSheet v-if="openId" :id="openId" @close="openId = ''" @changed="replace" />
    <ReceiptSheet v-if="unpayId" :id="unpayId" start-unpay @close="unpayId = ''" @changed="(r) => { replace(r); if (!r.isPaid) unpayId = '' }" />
  </div>
</template>
