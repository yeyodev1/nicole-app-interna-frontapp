<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import bodegaService, { type BodegaCompany, type BodegaMaterial, type Dispatch, type MonthSummary, COMPANY_LABEL } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import { errMsg, fmtDay, money, monthName, pl, qty, shownUnit, toBack, todayEc } from './bodegaUtils'
import './bodega.css'

/** Bodega → producción: elegir empresa, productos y cantidades. Baja el inventario y se valoriza al costo promedio. */
interface Line { key: number; rawMaterial: string; quantity: number | '' }
const route = useRoute()
const { success, error } = useToast()
const month = todayEc().slice(0, 7)
const company = ref<BodegaCompany>(route.query.a === 'sucree' ? 'sucree' : 'nicole')
const materials = ref<BodegaMaterial[]>([])
const summary = ref<MonthSummary | null>(null)
const dispatches = ref<Dispatch[]>([])
const lines = ref<Line[]>([{ key: 1, rawMaterial: '', quantity: '' }])
const receivedBy = ref('')
const loading = ref(true)
const sending = ref(false)
let seq = 1

const load = async () => {
  try {
    const [m, s, d] = await Promise.all([bodegaService.inventory(), bodegaService.summary(month), bodegaService.dispatches(month)])
    materials.value = m
    summary.value = s
    dispatches.value = d
  } catch (e) {
    error(errMsg(e, 'No se pudo cargar el inventario.'))
  } finally {
    loading.value = false
  }
}
onMounted(load)

const byId = computed(() => new Map(materials.value.map((m) => [m.id, m])))
const withStock = computed(() => materials.value.filter((m) => m.quantity > 0))
const unitOf = (l: Line) => byId.value.get(l.rawMaterial)?.unit || 'u'
const lineValue = (l: Line) => {
  const m = byId.value.get(l.rawMaterial)
  return m && Number(l.quantity) > 0 ? toBack(Number(l.quantity), m.unit) * m.unitCost : 0
}
const errors = computed(() => {
  const used = new Map<string, number>()
  return lines.value.map((l) => {
    const m = byId.value.get(l.rawMaterial)
    if (!m || !(Number(l.quantity) > 0)) return ''
    const total = (used.get(m.id) || 0) + toBack(Number(l.quantity), m.unit)
    used.set(m.id, total)
    return total > m.quantity + 1e-9 ? `Solo hay ${qty(m.quantity, m.unit)} de ${m.name} en bodega.` : ''
  })
})
const valid = computed(() => {
  const filled = lines.value.filter((l) => l.rawMaterial || l.quantity !== '')
  if (!filled.length) return { ok: false, msg: 'Elige un producto y pon la cantidad.' }
  if (filled.some((l) => !l.rawMaterial)) return { ok: false, msg: 'Elige el producto de cada fila.' }
  if (filled.some((l) => !(Number(l.quantity) > 0))) return { ok: false, msg: 'Pon la cantidad de cada producto.' }
  if (errors.value.some(Boolean)) return { ok: false, msg: 'Revisa las cantidades marcadas.' }
  return { ok: true, msg: '' }
})
const total = computed(() => lines.value.reduce((s, l) => s + lineValue(l), 0))
const nLines = computed(() => lines.value.filter((l) => l.rawMaterial && Number(l.quantity) > 0).length)
const bump = (l: Line, d: number) => (l.quantity = Math.max(0, Math.round(((Number(l.quantity) || 0) + d) * 1000) / 1000))

async function send() {
  if (!valid.value.ok || sending.value) return
  sending.value = true
  try {
    const r = await bodegaService.dispatch({
      company: company.value,
      receivedBy: receivedBy.value.trim() || undefined,
      lines: lines.value.filter((l) => l.rawMaterial && Number(l.quantity) > 0).map((l) => ({ rawMaterial: l.rawMaterial, quantity: toBack(Number(l.quantity), unitOf(l)) })),
    })
    success(`Enviado a ${COMPANY_LABEL[company.value]} por ${money(r.total)}. El inventario bajó.`)
    lines.value = [{ key: ++seq, rawMaterial: '', quantity: '' }]
    receivedBy.value = ''
    await load()
  } catch (e) {
    error(errMsg(e, 'No se pudo registrar el envío.'))
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="bd-page">
    <div class="bd-head"><div><h1><i class="fa-solid fa-dolly"></i>Enviar a producción</h1><p>La materia prima sale de bodega. Elige a qué empresa va: se descuenta del inventario y se suma a lo que recibe esa empresa en el mes.</p></div></div>
    <div v-if="loading" class="bd-loading">Cargando…</div>
    <template v-else>
      <div class="bd-dsel" role="radiogroup" aria-label="Empresa que recibe">
        <button v-for="c in (['nicole', 'sucree'] as const)" :key="c" class="bd-dopt" :class="[c, { on: company === c }]" role="radio" :aria-checked="company === c" @click="company = c">
          <i class="fa-solid fa-lg" :class="c === 'nicole' ? 'fa-store' : 'fa-cake-candles'"></i>
          <span><b>{{ COMPANY_LABEL[c] }}</b><small>Recibió este mes: {{ money(summary?.companies[c].value || 0) }}</small></span>
          <span class="radio"></span>
        </button>
      </div>
      <div class="bd-panel">
        <div class="bd-panel-h"><h3>Productos que salen</h3><span>valor al costo promedio, sin IVA</span></div>
        <div class="bd-panel-b">
          <div class="bd-cards">
            <div v-for="(l, i) in lines" :key="l.key" class="bd-card">
              <div class="bd-card-h">
                <select v-model="l.rawMaterial" class="bd-inp" :aria-label="`Producto ${i + 1}`"><option value="">Elegir producto…</option><option v-for="m in withStock" :key="m.id" :value="m.id">{{ m.name }} · hay {{ qty(m.quantity, m.unit) }}</option></select>
                <button class="bd-icon-btn" :aria-label="`Quitar producto ${i + 1}`" @click="lines.length > 1 ? lines.splice(i, 1) : (lines[0] = { key: ++seq, rawMaterial: '', quantity: '' })"><i class="fa-solid fa-trash-can"></i></button>
              </div>
              <div class="bd-row">
                <div class="bd-stp">
                  <button class="bd-sb" aria-label="Restar uno" @click="bump(l, -1)">−</button>
                  <input v-model.number="l.quantity" class="bd-inp" type="number" inputmode="decimal" min="0" step="any" aria-label="Cantidad que sale" placeholder="0" />
                  <button class="bd-sb" aria-label="Sumar uno" @click="bump(l, 1)">+</button>
                  <span class="u">{{ l.rawMaterial ? shownUnit(unitOf(l)) : '' }}</span>
                </div>
                <b class="bd-num">{{ lineValue(l) ? money(lineValue(l)) : '—' }}</b>
              </div>
              <div class="bd-err">{{ errors[i] }}</div>
            </div>
          </div>
          <div><button class="bd-btn sec" @click="lines.push({ key: ++seq, rawMaterial: '', quantity: '' })"><i class="fa-solid fa-plus"></i> Agregar producto</button></div>
          <div class="bd-field" style="max-width: 360px"><label for="recibe">Quién recibe en producción (opcional)</label><input id="recibe" v-model="receivedBy" class="bd-inp" maxlength="80" placeholder="Nombre" /></div>
        </div>
        <div class="bd-sendbar sticky">
          <div class="st"><b>{{ money(total) }}</b><span>{{ nLines }} {{ pl(nLines, 'producto', 'productos') }}</span></div>
          <div class="r"><span class="bd-hint">{{ valid.ok ? '' : valid.msg }}</span><button class="bd-btn pri" :disabled="!valid.ok || sending" @click="send"><i class="fa-solid fa-paper-plane"></i> {{ sending ? 'Enviando…' : `Enviar a ${COMPANY_LABEL[company]}` }}</button></div>
        </div>
      </div>
      <div class="bd-panel">
        <div class="bd-panel-h"><h3>Envíos de {{ monthName(month).toLowerCase() }}</h3><span>{{ dispatches.length }} {{ pl(dispatches.length, 'envío', 'envíos') }}</span></div>
        <ul v-if="dispatches.length" class="bd-list">
          <li v-for="d in dispatches" :key="d.batchId">
            <div class="l"><b>{{ fmtDay(d.day) }} · <span class="bd-pill" :class="d.company">{{ COMPANY_LABEL[d.company] }}</span></b><span>{{ d.lines.slice(0, 3).map((l) => `${qty(l.quantity, l.unit)} ${l.name.toLowerCase()}`).join(', ') }}{{ d.lines.length > 3 ? ` y ${d.lines.length - 3} más` : '' }}</span></div>
            <div class="r"><b>{{ money(d.total) }}</b></div>
          </li>
        </ul>
        <div v-else class="bd-empty"><i class="fa-solid fa-dolly"></i><p>Todavía no hay envíos este mes.</p></div>
      </div>
    </template>
  </div>
</template>
