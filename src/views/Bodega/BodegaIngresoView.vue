<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import bodegaService, { type BodegaMaterial, type BodegaProvider } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import { addDays, compressPhoto, errMsg, fmtDay, fmtDayLong, money, pl, priceBack, priceShown, shownUnit, toBack, toShown, todayEc } from './bodegaUtils'
import './bodega.css'

/**
 * Nuevo ingreso (pedido de Operaciones, 30/11/2026):
 * 1. Foto de la factura → la app lee proveedor, número, fecha, total y productos.
 * 2. Fotos de lo que llegó.
 * 3. Corroborar: las cantidades vienen de la factura; bodega cambia solo lo que no llegó completo.
 * 4. Días de crédito (fecha de pago = fecha de la factura + días).
 * 5. Fin: se guarda la ficha y el inventario sube con lo que llegó.
 */
interface Line { key: number; rawMaterial: string; description: string; invoiceQty: number | ''; receivedQty: number | ''; price: number | ''; touched: boolean }

const router = useRouter()
const { success, error } = useToast()
const STEPS = ['Factura', 'Fotos', 'Corroborar', 'Crédito', 'Fin']

const step = ref(1)
const loading = ref(true)
const saving = ref(false)
const reading = ref(false)
const readerOn = ref(false)
const today = ref(todayEc())
const providers = ref<BodegaProvider[]>([])
const materials = ref<BodegaMaterial[]>([])

const invoicePhoto = ref('')
const mode = ref<'' | 'ai' | 'manual'>('')
const readNote = ref('')
const unknownProvider = ref('')
const providerId = ref('')
const invoiceRef = ref('')
const invoiceDate = ref('')
const invoiceTotal = ref<number | ''>('')
const lines = ref<Line[]>([])
const goods = ref<string[]>([])
const creditDays = ref<number | ''>('')
const creditFor = ref('')
let seq = 0

onMounted(async () => {
  try {
    const [cfg, provs, mats] = await Promise.all([bodegaService.config(), bodegaService.providers(), bodegaService.inventory()])
    readerOn.value = cfg.invoiceReader
    today.value = cfg.today
    providers.value = provs
    materials.value = mats
  } catch (e) {
    error(errMsg(e, 'No se pudo cargar el catálogo de bodega.'))
  } finally {
    loading.value = false
  }
})

const matById = computed(() => new Map(materials.value.map((m) => [m.id, m])))
const unitOf = (l: Line) => matById.value.get(l.rawMaterial)?.unit || 'u'
const provider = computed(() => providers.value.find((p) => p.id === providerId.value) || null)
const newLine = (p: Partial<Line> = {}): Line => ({ key: ++seq, rawMaterial: '', description: '', invoiceQty: '', receivedQty: '', price: '', touched: false, ...p })

/* ---------- Paso 1: factura ---------- */
async function onInvoicePhoto(ev: Event) {
  const file = (ev.target as HTMLInputElement).files?.[0]
  ;(ev.target as HTMLInputElement).value = ''
  if (!file) return
  try {
    invoicePhoto.value = await compressPhoto(file, 'invoice')
  } catch (e) {
    error(errMsg(e, 'No se pudo abrir la foto.'))
    return
  }
  if (readerOn.value) await readInvoice()
  else startManual('La lectura automática no está activada. Copia los datos del papel.')
}

async function readInvoice() {
  reading.value = true
  readNote.value = ''
  try {
    const r = await bodegaService.readInvoice(invoicePhoto.value)
    mode.value = 'ai'
    providerId.value = r.provider.id || ''
    unknownProvider.value = r.provider.found ? '' : [r.provider.name, r.provider.ruc && `RUC ${r.provider.ruc}`].filter(Boolean).join(' · ')
    invoiceRef.value = r.invoiceRef
    invoiceDate.value = r.invoiceDate && r.invoiceDate <= today.value ? r.invoiceDate : today.value
    invoiceTotal.value = r.invoiceTotal || ''
    lines.value = r.lines.map((l) => {
      const unit = l.unit || 'u'
      const q = l.rawMaterial ? Math.round(toShown(l.quantity, unit) * 1000) / 1000 : ''
      return newLine({
        rawMaterial: l.rawMaterial || '',
        description: `${l.description}${l.invoiceText ? ` (${l.invoiceText})` : ''}`,
        invoiceQty: q,
        receivedQty: q,
        price: l.rawMaterial && l.unitCost ? Math.round(priceShown(l.unitCost, unit) * 10000) / 10000 : '',
      })
    })
    if (!lines.value.length) lines.value = [newLine()]
    const missing = r.lines.filter((l) => !l.rawMaterial).length
    readNote.value = missing ? `${missing} ${pl(missing, 'producto no se encontró', 'productos no se encontraron')} en el catálogo: elígelos en el paso 3.` : ''
  } catch (e) {
    startManual(errMsg(e, 'No se pudo leer la factura.') + ' Copia los datos del papel.')
  } finally {
    reading.value = false
  }
}

function startManual(note = '') {
  mode.value = 'manual'
  readNote.value = note
  invoiceDate.value = invoiceDate.value || today.value
  if (!lines.value.length) lines.value = [newLine()]
}

function resetInvoice() {
  invoicePhoto.value = ''
  mode.value = ''
  readNote.value = ''
  unknownProvider.value = ''
  providerId.value = ''
  invoiceRef.value = ''
  invoiceDate.value = ''
  invoiceTotal.value = ''
  lines.value = []
}

/* ---------- Paso 2: fotos ---------- */
async function onGoodsPhotos(ev: Event) {
  const files = Array.from((ev.target as HTMLInputElement).files || [])
  ;(ev.target as HTMLInputElement).value = ''
  for (const f of files) {
    if (goods.value.length >= 6) {
      error('Máximo 6 fotos de lo que llegó.')
      break
    }
    try {
      goods.value.push(await compressPhoto(f, 'goods'))
    } catch (e) {
      error(errMsg(e, 'No se pudo abrir una foto.'))
    }
  }
}

/* ---------- Paso 3: corroborar ---------- */
function onMaterial(l: Line) {
  if (l.price === '' && l.rawMaterial) {
    const m = matById.value.get(l.rawMaterial)
    if (m?.unitCost) l.price = Math.round(priceShown(m.unitCost, m.unit) * 10000) / 10000
  }
}
function onInvoiceQty(l: Line) {
  if (!l.touched) l.receivedQty = l.invoiceQty
}
function bump(l: Line, d: number) {
  l.touched = true
  l.receivedQty = Math.max(0, Math.round(((Number(l.receivedQty) || 0) + d) * 1000) / 1000)
}
function diffText(l: Line) {
  if (l.invoiceQty === '' || l.receivedQty === '' || !l.rawMaterial) return null
  const d = Number(l.invoiceQty) - Number(l.receivedQty)
  if (Math.abs(d) < 1e-9) return { cls: 'ok', t: 'Cuadra' }
  const u = shownUnit(unitOf(l))
  return { cls: 'warn', t: `${d > 0 ? 'Faltan' : 'Sobran'} ${Math.round(Math.abs(d) * 1000) / 1000} ${u}` }
}
const diffLines = computed(() => lines.value.filter((l) => diffText(l)?.cls === 'warn'))

/* ---------- Validación por paso ---------- */
const check = computed<{ ok: boolean; msg: string }>(() => {
  if (step.value === 1) {
    if (!mode.value) return { ok: false, msg: 'Toma la foto de la factura o ingrésala a mano.' }
    if (!providerId.value) return { ok: false, msg: 'Elige el proveedor.' }
    if (!invoiceRef.value.trim()) return { ok: false, msg: 'Falta el número de factura.' }
    if (!invoiceDate.value) return { ok: false, msg: 'Falta la fecha de la factura.' }
    if (invoiceDate.value > today.value) return { ok: false, msg: 'La fecha de la factura no puede ser futura.' }
    if (!(Number(invoiceTotal.value) > 0)) return { ok: false, msg: 'Falta el total a pagar.' }
  }
  if (step.value === 2 && !goods.value.length) return { ok: false, msg: 'Agrega al menos una foto de lo que llegó.' }
  if (step.value === 3) {
    if (!lines.value.length) return { ok: false, msg: 'Agrega los productos de la factura.' }
    if (lines.value.some((l) => !l.rawMaterial)) return { ok: false, msg: 'Elige el producto de cada fila.' }
    if (lines.value.some((l) => l.invoiceQty === '' || Number(l.invoiceQty) < 0)) return { ok: false, msg: 'Pon cuánto dice la factura de cada producto.' }
    if (lines.value.some((l) => l.receivedQty === '' || Number(l.receivedQty) < 0)) return { ok: false, msg: 'Pon cuánto llegó de cada producto.' }
    if (lines.value.some((l) => !(Number(l.price) > 0))) return { ok: false, msg: 'Falta el precio de algún producto.' }
    if (!lines.value.some((l) => Number(l.receivedQty) > 0)) return { ok: false, msg: 'No llegó nada: revisa las cantidades.' }
  }
  if (step.value === 4 && (creditDays.value === '' || Number(creditDays.value) < 0 || !Number.isInteger(Number(creditDays.value)))) {
    return { ok: false, msg: 'Pon los días de crédito (0 si es de contado).' }
  }
  return { ok: true, msg: '' }
})

function next() {
  if (!check.value.ok) return
  if (step.value === 3 && creditFor.value !== providerId.value) {
    creditDays.value = provider.value?.creditDays ?? 0
    creditFor.value = providerId.value
  }
  step.value++
  document.querySelector('.content-area')?.scrollTo({ top: 0 })
}
function back() {
  step.value = Math.max(1, step.value - 1)
  document.querySelector('.content-area')?.scrollTo({ top: 0 })
}
function restart() {
  resetInvoice()
  goods.value = []
  creditDays.value = ''
  creditFor.value = ''
  step.value = 1
}

const dueDay = computed(() => (invoiceDate.value ? addDays(invoiceDate.value, Number(creditDays.value) || 0) : ''))
const valueIn = computed(() => lines.value.reduce((s, l) => s + (Number(l.receivedQty) || 0) * (Number(l.price) || 0), 0))

async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const r = await bodegaService.createReceipt({
      provider: providerId.value,
      invoiceRef: invoiceRef.value.trim(),
      invoiceDate: invoiceDate.value,
      creditDays: Number(creditDays.value),
      invoiceTotal: Number(invoiceTotal.value),
      readByAI: mode.value === 'ai',
      invoicePhoto: invoicePhoto.value || undefined,
      goodsPhotos: goods.value,
      lines: lines.value.map((l) => {
        const u = unitOf(l)
        return { rawMaterial: l.rawMaterial, invoiceQty: toBack(Number(l.invoiceQty), u), receivedQty: toBack(Number(l.receivedQty), u), unitCost: priceBack(Number(l.price), u) }
      }),
    })
    success(`Ficha ${r.number} guardada. El inventario subió con lo que llegó.`)
    router.push({ path: '/bodega/fichas', query: { nueva: r.id } })
  } catch (e) {
    error(errMsg(e, 'No se pudo guardar la ficha.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="bd-page wizard">
    <div class="bd-head">
      <div><h1><i class="fa-solid fa-truck-ramp-box"></i>Nuevo ingreso</h1><p>Paso {{ step }} de 5 · {{ STEPS[step - 1] }}</p></div>
      <div style="display: flex; gap: 6px">
        <button v-if="step > 1 || mode" class="bd-btn sec sm" @click="restart"><i class="fa-solid fa-rotate-left"></i> Empezar de nuevo</button>
        <router-link class="bd-btn sec sm" to="/bodega" aria-label="Salir del ingreso"><i class="fa-solid fa-xmark"></i></router-link>
      </div>
    </div>
    <div class="bd-prog" aria-hidden="true"><span :style="{ width: `${step * 20}%` }"></span></div>
    <ol class="bd-steps" aria-label="Pasos del ingreso">
      <li v-for="(t, i) in STEPS" :key="t" :class="{ cur: i + 1 === step, done: i + 1 < step }" :aria-current="i + 1 === step ? 'step' : undefined">
        <span class="n"><i v-if="i + 1 < step" class="fa-solid fa-check"></i><template v-else>{{ i + 1 }}</template></span>{{ t }}
      </li>
    </ol>

    <div v-if="loading" class="bd-loading">Cargando…</div>
    <div v-else class="bd-panel bd-wiz-panel"><div class="bd-wiz-body">

      <!-- 1. Factura -->
      <template v-if="step === 1">
        <h3>Foto de la factura</h3>
        <p class="lead">Lo primero es la factura. {{ readerOn ? 'La app lee el proveedor, el número, la fecha, el total y los productos.' : 'Tómale foto y copia los datos del papel.' }}</p>
        <div v-if="reading" class="bd-scan"><img :src="invoicePhoto" alt="Factura" /><div class="bd-note brand"><i class="fa-solid fa-spinner fa-spin"></i><div>Leyendo la factura… puede tardar hasta un minuto.</div></div></div>
        <div v-else-if="!mode" class="bd-scan">
          <i class="fa-solid fa-file-invoice big-ic"></i>
          <label class="bd-btn pri lg" for="invPhoto"><i class="fa-solid fa-camera"></i> Tomar foto de la factura</label>
          <input id="invPhoto" type="file" accept="image/*" capture="environment" hidden @change="onInvoicePhoto" />
          <button class="bd-link" @click="startManual()">Ingresar a mano, sin foto</button>
        </div>
        <template v-else>
          <div v-if="mode === 'ai'" class="bd-note ok"><i class="fa-solid fa-wand-magic-sparkles"></i><div>La app leyó la factura. Revisa los datos y corrige lo que no coincida con el papel.</div></div>
          <div v-if="readNote" class="bd-note" :class="mode === 'ai' ? 'warn' : ''"><i class="fa-solid fa-circle-info"></i><div>{{ readNote }}</div></div>
          <div v-if="unknownProvider" class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div>El proveedor de la factura (<b>{{ unknownProvider }}</b>) no está en la lista. Elígelo abajo; si no existe, pide al gerente de bodega que lo cree.</div></div>
          <div class="bd-fgrid">
            <div class="bd-field bd-span2">
              <label for="prov">Proveedor <span v-if="mode === 'ai' && providerId" class="bd-read">leído</span></label>
              <select id="prov" v-model="providerId" class="bd-inp"><option value="">Elegir proveedor…</option><option v-for="p in providers" :key="p.id" :value="p.id">{{ p.name }}</option></select>
            </div>
            <div class="bd-field"><label for="num">N° de factura</label><input id="num" v-model="invoiceRef" class="bd-inp" placeholder="001-001-000000000" /></div>
            <div class="bd-field"><label for="fecha">Fecha de la factura</label><input id="fecha" v-model="invoiceDate" type="date" class="bd-inp" :max="today" /></div>
            <div class="bd-field"><span class="bd-label">RUC</span><div class="bd-ro">{{ provider?.ruc || '—' }}</div></div>
            <div class="bd-field"><label for="tot">Total a pagar (con IVA)</label><div class="bd-money"><span>$</span><input id="tot" v-model.number="invoiceTotal" type="number" inputmode="decimal" step="0.01" min="0" class="bd-inp num" /></div></div>
          </div>
          <div v-if="invoicePhoto" class="bd-row"><img :src="invoicePhoto" alt="Foto de la factura" style="max-height: 90px; border-radius: 8px" /><label class="bd-link" for="invPhoto2">Volver a tomar la foto</label><input id="invPhoto2" type="file" accept="image/*" capture="environment" hidden @change="onInvoicePhoto" /></div>
        </template>
      </template>

      <!-- 2. Fotos de lo que llegó -->
      <template v-else-if="step === 2">
        <h3>Foto de lo que llegó</h3>
        <p class="lead">Una foto general y las que hagan falta de cajas o productos dañados. Quedan en la ficha como respaldo (máximo 6).</p>
        <div class="bd-photos">
          <div v-for="(p, i) in goods" :key="i" class="bd-photo"><img :src="p" :alt="`Foto ${i + 1} de lo que llegó`" /><button class="x" :aria-label="`Quitar foto ${i + 1}`" @click="goods.splice(i, 1)"><i class="fa-solid fa-xmark"></i></button></div>
          <label v-if="goods.length < 6" class="bd-photo add" for="goodsPhoto"><i class="fa-solid fa-camera fa-lg"></i>Tomar o subir foto</label>
        </div>
        <input id="goodsPhoto" type="file" accept="image/*" capture="environment" multiple hidden @change="onGoodsPhotos" />
      </template>

      <!-- 3. Corroborar -->
      <template v-else-if="step === 3">
        <h3>Corroborar lo que llegó</h3>
        <p class="lead">{{ mode === 'ai' ? 'Las cantidades vienen de la factura. Cuenta y cambia solo lo que no llegó completo.' : 'Agrega cada producto de la factura con su cantidad y precio, y pon cuánto llegó.' }} Al inventario entra lo que llegó.</p>
        <div class="bd-cards">
          <div v-for="(l, i) in lines" :key="l.key" class="bd-card">
            <div class="bd-card-h">
              <select v-model="l.rawMaterial" class="bd-inp" :aria-label="`Producto ${i + 1}`" @change="onMaterial(l)"><option value="">Elegir producto…</option><option v-for="m in materials" :key="m.id" :value="m.id">{{ m.name }}</option></select>
              <button class="bd-icon-btn" :aria-label="`Quitar producto ${i + 1}`" @click="lines.splice(i, 1)"><i class="fa-solid fa-trash-can"></i></button>
            </div>
            <div v-if="l.description" class="bd-card-sub">En la factura: {{ l.description }}</div>
            <div class="bd-row">
              <span class="bd-label">Factura dice</span>
              <div class="bd-qty" style="max-width: 170px"><input v-model.number="l.invoiceQty" class="bd-inp num" type="number" inputmode="decimal" min="0" step="any" aria-label="Cantidad en la factura" @input="onInvoiceQty(l)" /><span class="u">{{ shownUnit(unitOf(l)) }}</span></div>
            </div>
            <div class="bd-row">
              <span class="bd-label">Llegó</span>
              <div class="bd-stp">
                <button class="bd-sb" aria-label="Restar uno" @click="bump(l, -1)">−</button>
                <input v-model.number="l.receivedQty" class="bd-inp" type="number" inputmode="decimal" min="0" step="any" aria-label="Cantidad que llegó" @input="l.touched = true" />
                <button class="bd-sb" aria-label="Sumar uno" @click="bump(l, 1)">+</button>
                <span class="u">{{ shownUnit(unitOf(l)) }}</span>
              </div>
            </div>
            <div class="bd-row">
              <span class="bd-label">Precio por {{ shownUnit(unitOf(l)) }}, sin IVA</span>
              <div class="bd-money" style="max-width: 170px"><span>$</span><input v-model.number="l.price" class="bd-inp num" type="number" inputmode="decimal" min="0" step="any" aria-label="Precio unitario sin IVA" /></div>
            </div>
            <div v-if="diffText(l)"><span class="bd-pill" :class="diffText(l)!.cls"><i v-if="diffText(l)!.cls === 'ok'" class="fa-solid fa-check"></i> {{ diffText(l)!.t }}</span></div>
          </div>
        </div>
        <button class="bd-btn sec" @click="lines.push(newLine())"><i class="fa-solid fa-plus"></i> Agregar producto</button>
        <div v-if="diffLines.length" class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div><b>Lo que llegó no cuadra con la factura.</b> Al inventario entra lo que llegó y la ficha queda con el aviso para reclamar al proveedor.</div></div>
      </template>

      <!-- 4. Crédito -->
      <template v-else-if="step === 4">
        <h3>Días de crédito</h3>
        <p class="lead">{{ provider?.name }} tiene <b>{{ provider?.creditDays ? `${provider.creditDays} días de crédito` : 'pago de contado' }}</b> en su ficha. Si esta factura tiene otro plazo, cámbialo aquí; solo afecta a esta factura.</p>
        <div class="bd-row" style="justify-content: flex-start">
          <div class="bd-field"><label for="dias">Días de crédito</label><div class="bd-qty"><input id="dias" v-model.number="creditDays" class="bd-inp num" style="max-width: 120px; font-size: 1.3rem; font-weight: 700" type="number" inputmode="numeric" min="0" step="1" /><span class="u">días</span></div></div>
          <div class="bd-chips"><button v-for="d in [0, 8, 15, 30, 45, 60]" :key="d" class="bd-chip" :class="{ on: creditDays === d }" @click="creditDays = d">{{ d === 0 ? 'Contado' : `${d} días` }}</button></div>
        </div>
        <div class="bd-dates2">
          <div class="bd-dbox"><span class="dk">Fecha de ingreso</span><span class="dv">{{ fmtDayLong(today) }}</span><span class="ds">Hoy, el día que llegó la mercadería</span></div>
          <div class="bd-dbox pay"><span class="dk">Fecha de pago</span><span class="dv">{{ fmtDayLong(dueDay) }}</span><span class="ds">Fecha de la factura ({{ fmtDay(invoiceDate) }}) + {{ Number(creditDays) || 0 }} días</span></div>
        </div>
      </template>

      <!-- 5. Fin -->
      <template v-else>
        <h3>Revisar y guardar</h3>
        <p class="lead">Al guardar, el inventario sube con lo que llegó y la factura aparece en Fichas de ingreso. Se marca pagada cuando se pague.</p>
        <div class="bd-total"><span class="dk">{{ provider?.name }} · Factura {{ invoiceRef }}</span><span class="big">{{ money(Number(invoiceTotal)) }}</span></div>
        <div class="bd-dates2">
          <div class="bd-dbox"><span class="dk">Fecha de ingreso</span><span class="dv">{{ fmtDayLong(today) }}</span><span class="ds">Fecha de la factura: {{ fmtDay(invoiceDate) }}</span></div>
          <div class="bd-dbox pay"><span class="dk">Fecha de pago</span><span class="dv">{{ fmtDayLong(dueDay) }}</span><span class="ds">{{ Number(creditDays) === 0 ? 'De contado' : `${creditDays} días de crédito` }}</span></div>
        </div>
        <ul class="bd-list bd-panel">
          <li v-for="l in lines" :key="l.key">
            <div class="l"><b>{{ matById.get(l.rawMaterial)?.name }}</b><span>Factura {{ l.invoiceQty }} {{ shownUnit(unitOf(l)) }} · {{ money(Number(l.price)) }} / {{ shownUnit(unitOf(l)) }}</span></div>
            <div class="r"><b>{{ l.receivedQty }} {{ shownUnit(unitOf(l)) }}</b><span>{{ money(Number(l.receivedQty) * Number(l.price)) }}</span></div>
          </li>
        </ul>
        <div class="bd-row"><span class="bd-label">Entra al inventario (sin IVA)</span><b class="bd-num">{{ money(valueIn) }}</b></div>
        <div class="bd-row"><span class="bd-label">Fotos</span><span>{{ goods.length + (invoicePhoto ? 1 : 0) }}</span></div>
        <div v-if="diffLines.length" class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div>La ficha queda con aviso: {{ diffLines.length }} {{ pl(diffLines.length, 'producto no cuadra', 'productos no cuadran') }} con la factura.</div></div>
      </template>
    </div></div>

    <div v-if="!loading" class="bd-foot sticky">
      <span class="bd-hint">{{ check.ok ? '' : check.msg }}</span>
      <div class="r">
        <button v-if="step > 1" class="bd-btn sec" aria-label="Atrás" @click="back"><i class="fa-solid fa-arrow-left"></i></button>
        <button v-if="step < 5" class="bd-btn pri" :disabled="!check.ok || reading" @click="next">Siguiente <i class="fa-solid fa-arrow-right"></i></button>
        <button v-else class="bd-btn pri" :disabled="saving" @click="save"><i class="fa-solid fa-floppy-disk"></i> {{ saving ? 'Guardando…' : 'Guardar ficha' }}</button>
      </div>
    </div>
  </div>
</template>
