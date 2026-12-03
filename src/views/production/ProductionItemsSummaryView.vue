<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import ProductionHistoryPanel from './components/ProductionHistoryPanel.vue'
import ProductionExportModal from './components/ProductionExportModal.vue'
import ProductionSummaryHeader from './components/ProductionSummaryHeader.vue'
import ProductionDispatchBoard from './components/ProductionDispatchBoard.vue'
import type { DispatchSend, DispatchSendItem } from './composables/useDispatchBoard'
import { masterUnavailable } from '@/composables/useMasterList'
import { useRouter } from 'vue-router'
import ProductionService from '@/services/production.service'
import { useProductionSummary } from '@/composables/useProductionSummary'
import { useOrderExport } from '@/composables/useOrderExport'
import { useToast } from '@/composables/useToast'
import { getECTNow, getECTTodayString, parseECTDate } from '@/utils/dateUtils'

const {
  isLoading,
  error,
  fetchSummary,
  showHistory,
  isBackgroundLoading,
  rawBucketFilter,
  rawFilteredOrders,
  rawStatsByDestRoundCategory,
  rawOrders,
  sourceFilter,
  sourceCounts,
  filterOrdersForExport,
  contificoCatByName,
  destOf,
  categoryOf,
  CATEGORY_ORDER,
} = useProductionSummary()

const router = useRouter()

// Sucursales/destinos para el modal de exportación
const exportDestinations = computed(() => {
  const base = ['San Marino', 'Mall del Sol', 'Centro Prod.', 'Delivery']
  for (const d of Object.keys(rawStatsByDestRoundCategory.value)) {
    if (!base.includes(d)) base.push(d)
  }
  return base
})

const { isExporting, exportDispatchOrder, exportProductionOrder } = useOrderExport()
const showExportModal = ref(false)
const exportMode = ref<'dispatch' | 'production'>('dispatch')
const isBatchConfirmOpen = ref(false)

const { success, error: showError } = useToast()

const toggleHistoryPanel = () => {
  showHistory.value = !showHistory.value
  if (!showHistory.value) {
    fetchSummary()
  }
}

// Orden 5: aviso de pedidos atrasados de los últimos 7 días (sin enviar o parciales).
// Los de hace más de 7 días no se cuentan. Respeta el filtro Todas / Nicole / Sucree.
// La reposición a los locales solo cuenta el día de su entrega: a las 00:00 lo que no se
// envió deja de avisarse (Ricardo, 25/11/2026). Los pedidos de clientes siguen 7 días.
const showDelayed = ref(false)
const delayedOrders = computed(() => {
  const today = getECTNow()
  today.setHours(0, 0, 0, 0)
  const from = new Date(today)
  from.setDate(from.getDate() - 7)
  return rawOrders.value
    .filter(o => {
      if (o.productionStage === 'VOID' || !o.deliveryDate) return false
      if (o.salesChannel === 'Restock' || o.salesChannel === 'Restock-Bodega') return false
      if (o.dispatchStatus && !['NOT_SENT', 'PARTIAL'].includes(o.dispatchStatus)) return false
      if (sourceFilter.value !== 'all' && o.contificoSource !== sourceFilter.value) return false
      const d = parseECTDate(o.deliveryDate)
      return d >= from && d < today
    })
    .map(o => {
      const sent = new Map<string, number>()
      for (const d of o.dispatches || []) for (const it of d.items || []) sent.set(String(it.productId), (sent.get(String(it.productId)) || 0) + (Number(it.quantitySent) || 0))
      const missing = (o.products || [])
        .map((p: any) => ({ name: p.name, qty: Math.max(0, (p.quantity || 0) - (sent.get(String(p._id)) || 0)) }))
        .filter((p: any) => p.qty > 0)
      return {
        id: o._id,
        date: String(o.deliveryDate).slice(0, 10).split('-').reverse().join('/'),
        sortKey: String(o.deliveryDate),
        who: o.customerName || o.branch || 'Sin nombre',
        status: o.dispatchStatus === 'PARTIAL' ? 'Parcial' : 'Sin enviar',
        missing,
      }
    })
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
})

// ── Despacho de reposición por local ──
// Día al que se despacha: solo con un día elegido (Hoy o Mañana) en el filtro de arriba.
const sendDate = computed<string | null>(() => {
  if (rawBucketFilter.value === 'today') return getECTTodayString()
  if (rawBucketFilter.value === 'tomorrow') {
    const [y, m, d] = getECTTodayString().split('-').map(Number)
    const t = new Date(Date.UTC(y!, m! - 1, d! + 1))
    return t.toISOString().slice(0, 10)
  }
  return null
})

const board = ref<InstanceType<typeof ProductionDispatchBoard> | null>(null)
const sendingKey = ref<string | null>(null)

// Lista maestra: con código, el servidor reparte entre los productos de reposición con ese código y de esa
// empresa; sin código (lista no disponible), por nombre como antes.
const toDispatchItem = (i: DispatchSendItem) => ({
  name: i.name,
  quantity: i.quantity,
  ...(i.code ? { code: i.code, ...(i.company ? { company: i.company } : {}) } : {}),
})

const handleSend = async (p: DispatchSend) => {
  if (!sendDate.value || sendingKey.value) return
  sendingKey.value = p.key
  const shown = p.label || p.name
  try {
    // Lista maestra (P4d): con código, el servidor reparte entre todos los productos de la reposición con ese código.
    const res = await ProductionService.registerDispatchProgress(p.local, [toDispatchItem(p)], sendDate.value)
    const r = (res?.data || [])[0]
    await fetchSummary(true)
    board.value?.resetDraft(p.key)
    if (r && r.remaining > 0) {
      showError(`${shown}: se registraron ${r.distributed} de ${p.quantity}. No hay reposición de ${p.local} con ese producto para ese día.`)
    } else if (r && r.excess > 0) {
      success(`Enviado: ${p.quantity} ${shown} a ${p.local} (+${r.excess} de más de lo pedido).`)
    } else {
      success(`Enviado: ${p.quantity} ${shown} a ${p.local}.`)
    }
  } catch (err: any) {
    console.error(err)
    showError(`No se pudo registrar el envío: ${err?.response?.data?.message || err?.message || 'error inesperado'}`)
  } finally {
    sendingKey.value = null
  }
}

// Envío masivo: toda la reposición elegida de un local en un solo registro.
const handleSendBulk = async (p: { local: string; label: string; key: string; items: DispatchSendItem[] }) => {
  const items = p.items.filter(i => i.quantity > 0)
  if (!sendDate.value || sendingKey.value || !items.length) return
  sendingKey.value = p.key
  try {
    const res = await ProductionService.registerDispatchProgress(p.local, items.map(toDispatchItem), sendDate.value)
    const results: any[] = res?.data || []
    await fetchSummary(true)
    board.value?.bulkDone(items.map(i => i.key))
    const units = items.reduce((s, i) => s + i.quantity, 0)
    const short = results.filter(r => r?.remaining > 0)
    if (short.length) {
      showError(`Envío a ${p.label} registrado, pero no hay reposición de ese día para: ${short.map(r => `${r.item} (${r.distributed} de ${r.requested})`).join(', ')}.`)
    } else {
      success(`Enviado a ${p.label}: ${items.length} productos, ${units} unidades.`)
    }
  } catch (err: any) {
    console.error(err)
    // Se recarga igual: si algo alcanzó a guardarse, la tabla lo muestra y no se envía dos veces.
    await fetchSummary(true).catch(() => {})
    board.value?.bulkDone([])
    showError(`No se pudo registrar el envío masivo: ${err?.response?.data?.message || err?.message || 'error inesperado'}. Revisa la tabla antes de volver a enviar.`)
  } finally {
    sendingKey.value = null
  }
}

const goToOrders = () => router.push({ path: '/production/orders' })

const handleExportClick = (mode: 'dispatch' | 'production') => {
  exportMode.value = mode
  showExportModal.value = true
}

// Cuántos pedidos saldrían con la fecha/sucursal elegidas en el modal
const exportPreviewCount = ref<number | null>(null)

type ExportDestinations = 'all' | string[]

const updateExportPreview = (opts: { destinations: ExportDestinations; date: string }) => {
  try {
    exportPreviewCount.value = filterOrdersForExport({ date: opts.date, destination: opts.destinations }).length
  } catch {
    exportPreviewCount.value = null
  }
}

const handleExportConfirm = async (opts: {
  responsibleName: string
  destinations: ExportDestinations
  date: string
  format: 'pdf' | 'xlsx'
}) => {
  try {
    // Pedidos por sucursales marcadas y fecha, independiente de los filtros de la pantalla
    const ordersToExport = filterOrdersForExport({ date: opts.date, destination: opts.destinations })

    if (ordersToExport.length === 0) {
      showError('No hay pedidos con esa fecha y sucursales. Cambia la fecha o marca "Todas las sucursales".')
      return
    }

    // Excel o PDF para imprimir (la misma hoja, en una sola página ajustada al ancho)
    const done = opts.format === 'pdf' ? 'lista para imprimir.' : 'exportada (Excel descargado).'
    if (exportMode.value === 'dispatch') {
      const label = opts.destinations === 'all' ? 'Todas las sucursales' : opts.destinations.join(' + ')
      await exportDispatchOrder(ordersToExport, label, contificoCatByName.value, opts.format)
      success(`Orden de Entrega ${done}`)
    } else {
      // Categorías tal cual Contífico
      await exportProductionOrder(ordersToExport, opts.responsibleName, contificoCatByName.value, opts.format)
      success(`Orden de Producción ${done}`)
    }

    showExportModal.value = false
  } catch (err: any) {
    console.error(err)
    showError(`No se pudo exportar: ${err?.message || 'error inesperado'}`)
  }
}

onMounted(() => {
  fetchSummary()
})
</script>

<template>
  <div class="summary-view">
    <ProductionSummaryHeader
      :is-background-loading="isBackgroundLoading"
      :show-history="showHistory"
      :is-loading="isLoading"
      :source-filter="sourceFilter"
      :bucket-filter="rawBucketFilter"
      :has-orders="rawOrders.length > 0"
      :selected-count="0"
      :is-exporting="isExporting"
      :export-mode="exportMode"
      :source-counts="sourceCounts"
      @toggle-history="toggleHistoryPanel"
      @refresh="fetchSummary(false)"
      @set-source="sourceFilter = $event"
      @set-bucket="rawBucketFilter = $event"
      @export="handleExportClick"
    />

    <!-- LOADING -->
    <div v-if="isLoading" class="loading-state">
      <span class="loader"></span>
      <p>Cargando producción...</p>
    </div>

    <!-- ERROR -->
    <div v-else-if="error" class="error-msg">
      <i class="fas fa-exclamation-triangle"></i>
      {{ error }}
      <button @click="fetchSummary(false)">Reintentar</button>
    </div>

    <!-- HISTORY VIEW -->
    <ProductionHistoryPanel v-else-if="showHistory" @close="toggleHistoryPanel" />

    <!-- MAIN: Destination Grid -->
    <div v-else class="content-wrapper">
      <div v-if="delayedOrders.length > 0" class="delayed-alert">
        <button type="button" class="delayed-band" :aria-expanded="showDelayed" @click="showDelayed = !showDelayed">
          ⚠ {{ delayedOrders.length }} pedido{{ delayedOrders.length === 1 ? '' : 's' }} atrasado{{ delayedOrders.length === 1 ? '' : 's' }} sin enviar (últimos 7 días)
          <i class="fas" :class="showDelayed ? 'fa-chevron-up' : 'fa-chevron-down'"></i>
        </button>
        <ul v-if="showDelayed" class="delayed-list">
          <li v-for="o in delayedOrders" :key="o.id">
            <span class="d-date">{{ o.date }}</span>
            <span class="d-who">{{ o.who }}</span>
            <span class="d-status" :class="o.status === 'Parcial' ? 'partial' : 'none'">{{ o.status }}</span>
            <span class="d-missing">{{ o.missing.map((p: any) => `${p.qty} ${p.name}`).join(' · ') || '—' }}</span>
          </li>
        </ul>
      </div>
      <p v-if="masterUnavailable && rawFilteredOrders.length > 0" class="master-off" role="status">
        <i class="fas fa-circle-info"></i> Lista de producción no disponible por ahora: el tablero se muestra por nombre, como antes. Puedes enviar igual.
      </p>
      <ProductionDispatchBoard
        v-if="rawFilteredOrders.length > 0"
        ref="board"
        :orders="rawFilteredOrders"
        :dest-of="destOf"
        :category-of="categoryOf"
        :category-order="CATEGORY_ORDER"
        :send-date="sendDate"
        :sending-key="sendingKey"
        @send="handleSend"
        @send-bulk="handleSendBulk"
        @go-orders="goToOrders"
      />

      <div v-else class="empty-raw">
        <i class="fas fa-folder-open"></i>
        <p>
          No hay pedidos
          <template v-if="sourceFilter !== 'all'"> de <strong>{{ sourceFilter === 'nicole' ? 'Nicole' : 'Sucree' }}</strong></template>
          en este periodo
        </p>
      </div>
    </div>

    <ProductionExportModal
      :is-open="showExportModal"
      :is-loading="isExporting"
      :mode="exportMode"
      :destinations="exportDestinations"
      :selected-count="0"
      :preview-count="exportPreviewCount"
      @preview="updateExportPreview"
      @close="showExportModal = false"
      @confirm="handleExportConfirm"
    />
  </div>
</template>

<style lang="scss" scoped>
.master-off {
  margin: 0 0 10px;
  font-size: 0.82rem;
  color: #92400e;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
  padding: 6px 10px;
}
$font-stack-system: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;

.summary-view {
  min-height: 100vh;
  background: #ffffff;
  color: #2c3e50;
  padding-bottom: 4rem;
  font-family: $font-stack-system;
}

.content-wrapper { max-width: 1200px; margin: 0 auto; padding: 0 1rem; }

.delayed-alert { margin-bottom: 1rem; border-radius: 12px; overflow: hidden; border: 1px solid #fecaca; background: white; }
.delayed-band {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 1rem;
  background: #dc2626; color: white; border: none; padding: 0.75rem 1rem; font-weight: 800; font-size: 0.95rem; cursor: pointer; text-align: left;
  &:hover, &:focus-visible { background: #b91c1c; }
}
.delayed-list {
  list-style: none; margin: 0; padding: 0.4rem 1rem 0.7rem;
  li { display: flex; flex-wrap: wrap; gap: 0.3rem 0.9rem; padding: 0.45rem 0; border-bottom: 1px solid #fef2f2; font-size: 0.86rem; color: #334155; }
  li:last-child { border-bottom: none; }
  .d-date { font-weight: 800; color: #64748b; font-variant-numeric: tabular-nums; }
  .d-who { font-weight: 700; }
  .d-status { font-size: 0.72rem; font-weight: 800; padding: 1px 8px; border-radius: 10px; align-self: center;
    &.none { background: #fee2e2; color: #b91c1c; } &.partial { background: #fef3c7; color: #92400e; } }
  .d-missing { flex: 1 1 100%; color: #475569; }
}

.destination-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 1rem;

  @media (min-width: 768px) {
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 1.5rem;
  }
}

.empty-raw {
  padding: 6rem 2rem;
  text-align: center;
  color: #94a3b8;

  i { font-size: 4rem; margin-bottom: 1.5rem; opacity: 0.3; }
  p { font-size: 1.1rem; font-weight: 600; strong { color: #475569; } }

  .btn-see-all {
    margin-top: 1rem;
    background: #1e293b;
    color: white;
    border: none;
    padding: 0.6rem 1.2rem;
    border-radius: 8px;
    font-weight: 700;
    cursor: pointer;
    &:hover { background: #0f172a; }
  }
}

.loading-state,
.error-msg {
  padding: 4rem;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  color: #7f8c8d;

  .loader {
    width: 32px; height: 32px; border: 4px solid #f3f3f3;
    border-top: 4px solid #3498db; border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  button { background: #3498db; color: white; border: none; padding: 0.5rem 1rem; border-radius: 6px; cursor: pointer; }
  i { font-size: 3rem; margin-bottom: 1rem; color: #bdc3c7; }
}

@keyframes spin { to { transform: rotate(360deg); } }
</style>
