<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import bodegaService, { type Receipt } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import PayButton from './PayButton.vue'
import { errMsg, fmtDay, fmtDayLong, money, qty, unitPrice, daysBetween, todayEc, pl } from '../bodegaUtils'

/** Detalle de una ficha de ingreso + casilla de pagado. Desmarcar pide motivo y confirmación. */
const props = defineProps<{ id: string; startUnpay?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'changed', r: Receipt): void }>()
const { success, error } = useToast()

const r = ref<Receipt | null>(null)
const loading = ref(true)
const busy = ref(false)
const unpaying = ref(!!props.startUnpay)
const reason = ref('')
const confirmNo = ref(false)
const unpayOk = computed(() => reason.value.trim().length >= 8 && confirmNo.value)

onMounted(async () => {
  try {
    r.value = await bodegaService.receipt(props.id)
  } catch (e) {
    error(errMsg(e, 'No se pudo abrir la ficha.'))
    emit('close')
  } finally {
    loading.value = false
  }
})

const valueIn = computed(() => (r.value?.lines || []).reduce((s, l) => s + l.receivedQty * l.unitCost, 0))
const diffs = computed(() => (r.value?.lines || []).filter((l) => l.invoiceQty !== l.receivedQty))
const overdueDays = computed(() => (r.value && r.value.overdue ? daysBetween(todayEc(), r.value.dueDate) : 0))
const actionText: Record<string, string> = { CREATED: 'Ficha creada por', PAID: 'Marcada como pagada por', UNPAID: 'Pago desmarcado por' }

async function toggle() {
  if (!r.value) return
  if (r.value.isPaid) {
    unpaying.value = true
    return
  }
  busy.value = true
  try {
    r.value = { ...(await bodegaService.pay(r.value.id)), photos: r.value.photos }
    emit('changed', r.value)
    success(`Factura ${r.value.invoiceRef} marcada como pagada.`)
  } catch (e) {
    error(errMsg(e, 'No se pudo marcar como pagada.'))
  } finally {
    busy.value = false
  }
}
async function unpay() {
  if (!r.value || !unpayOk.value) return
  busy.value = true
  try {
    r.value = { ...(await bodegaService.unpay(r.value.id, reason.value.trim())), photos: r.value.photos }
    emit('changed', r.value)
    unpaying.value = false
    reason.value = ''
    confirmNo.value = false
    success(`Factura ${r.value.invoiceRef} quedó sin pagar. Quedó en el historial.`)
  } catch (e) {
    error(errMsg(e, 'No se pudo desmarcar el pago.'))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="bd-sheet" @click.self="emit('close')">
    <div v-if="loading" class="bd-sheet-box sm"><div class="bd-loading">Cargando ficha…</div></div>

    <!-- Desmarcar pago -->
    <div v-else-if="r && unpaying" class="bd-sheet-box sm" role="dialog" aria-modal="true" aria-labelledby="unpayTitle">
      <div class="bd-sheet-h">
        <div><div class="eb">Ficha {{ r.number }}</div><h3 id="unpayTitle">Desmarcar pago</h3><p>{{ r.provider.name }} · Factura {{ r.invoiceRef }} · {{ money(r.invoiceTotal) }}</p></div>
        <button class="bd-icon-btn" aria-label="Cerrar" @click="unpaying = false"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="bd-sheet-b">
        <div class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div>La factura vuelve a quedar <b>sin pagar</b>, con su fecha de pago del {{ fmtDay(r.dueDate) }}; si ya pasó, aparecerá como vencida. Úsalo solo para corregir un error.</div></div>
        <div class="bd-field"><label for="motivo">Motivo (obligatorio)</label><textarea id="motivo" v-model="reason" class="bd-inp" rows="3" placeholder="Ej.: se marcó por error; el pago fue de otra factura"></textarea></div>
        <label class="bd-check"><input v-model="confirmNo" type="checkbox" /><span>Confirmo que la factura {{ r.invoiceRef }} no está pagada.</span></label>
      </div>
      <div class="bd-sheet-f">
        <span class="ml">{{ unpayOk ? 'Quedará en el historial.' : 'Escribe el motivo y confirma.' }}</span>
        <div class="mr"><button class="bd-btn sec" @click="unpaying = false">Cancelar</button><button class="bd-btn danger" :disabled="!unpayOk || busy" @click="unpay">Desmarcar pago</button></div>
      </div>
    </div>

    <!-- Detalle -->
    <div v-else-if="r" class="bd-sheet-box" role="dialog" aria-modal="true" aria-labelledby="fichaTitle">
      <div class="bd-sheet-h">
        <div><div class="eb">Ficha de ingreso N° {{ r.number }}</div><h3 id="fichaTitle">{{ r.provider.name }}</h3><p>Factura {{ r.invoiceRef }}</p></div>
        <button class="bd-icon-btn" aria-label="Cerrar" @click="emit('close')"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="bd-sheet-b">
        <div class="bd-total"><span class="dk">Total a pagar (con IVA)</span><span class="big">{{ money(r.invoiceTotal) }}</span></div>
        <div class="bd-dates2">
          <div class="bd-dbox"><span class="dk">Fecha de ingreso</span><span class="dv">{{ fmtDayLong(r.receivedDay) }}</span><span class="ds">Fecha de la factura: {{ fmtDay(r.invoiceDate) }}</span></div>
          <div class="bd-dbox pay">
            <span class="dk">Fecha de pago</span><span class="dv">{{ fmtDayLong(r.dueDate) }}</span>
            <span class="ds">{{ r.creditDays === 0 ? 'De contado' : `${r.creditDays} días de crédito` }}
              <span v-if="r.isPaid" class="bd-pill ok">Pagada el {{ fmtDay(r.paidDay) }}</span>
              <span v-else-if="r.overdue" class="bd-pill bad">Vencida hace {{ overdueDays }} {{ pl(overdueDays, 'día', 'días') }}</span>
            </span>
          </div>
        </div>
        <div v-if="r.photos?.length" class="bd-mini-photos">
          <a v-for="(p, i) in r.photos" :key="i" :href="p.photo" target="_blank" rel="noopener" :aria-label="p.kind === 'INVOICE' ? 'Foto de la factura' : `Foto ${i + 1} de lo que llegó`"><img :src="p.photo" alt="" /></a>
        </div>
        <div class="bd-panel"><div class="bd-tw"><table class="bd-t">
          <thead><tr><th>Producto</th><th class="num">Llegó</th><th class="num">Factura</th><th class="num">Costo</th><th class="num">Valor</th></tr></thead>
          <tbody>
            <tr v-for="l in r.lines" :key="l.rawMaterial">
              <td>{{ l.name }}</td><td class="num"><b>{{ qty(l.receivedQty, l.unit) }}</b></td><td class="num">{{ qty(l.invoiceQty, l.unit) }}</td>
              <td class="num">{{ unitPrice(l.unitCost, l.unit) }}</td><td class="num">{{ money(l.receivedQty * l.unitCost) }}</td>
            </tr>
          </tbody>
          <tfoot><tr><td colspan="4">Entró al inventario (sin IVA)</td><td class="num">{{ money(valueIn) }}</td></tr></tfoot>
        </table></div></div>
        <div v-if="diffs.length" class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div><b>Lo que llegó no cuadró con la factura.</b>
          {{ diffs.map((l) => `${l.name}: factura ${qty(l.invoiceQty, l.unit)}, llegó ${qty(l.receivedQty, l.unit)}`).join('; ') }}.</div></div>
        <div class="bd-hist"><h4>Historial</h4><ul>
          <li v-for="(h, i) in r.history" :key="i" :class="{ neg: h.action === 'UNPAID' }"><span class="hd">{{ fmtDay(new Date(new Date(h.at).getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10)) }}</span>{{ actionText[h.action] }} {{ h.by }}<template v-if="h.note"> · {{ h.action === 'UNPAID' ? 'Motivo: ' : '' }}{{ h.note }}</template></li>
        </ul></div>
      </div>
      <div class="bd-sheet-f">
        <span class="ml">{{ r.isPaid ? 'Para desmarcar, la app pide el motivo.' : 'Un toque y queda pagada.' }}</span>
        <div class="mr"><PayButton :paid="r.isPaid" :busy="busy" @toggle="toggle" /></div>
      </div>
    </div>
  </div>
</template>
