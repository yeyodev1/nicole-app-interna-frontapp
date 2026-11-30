/**
 * Estado y acciones del Nuevo ingreso de bodega (revisión de Diego, 30/11/2026): la vista solo arma los pasos;
 * cada paso es un componente en ./ingreso/ que recibe este estado con inject.
 */
import { computed, onMounted, ref, type InjectionKey, type UnwrapNestedRefs } from 'vue'
import { useRouter } from 'vue-router'
import bodegaService, { type BodegaMaterial, type BodegaProvider } from '@/services/bodega.service'
import { useToast } from '@/composables/useToast'
import { addDays, compressPhoto, errMsg, pl, priceBack, priceShown, shownUnit, toBack, toShown, todayEc } from '../bodegaUtils'

export function createIngreso() {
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
  return {
    STEPS,
    step,
    loading,
    saving,
    reading,
    readerOn,
    today,
    providers,
    materials,
    invoicePhoto,
    mode,
    readNote,
    unknownProvider,
    providerId,
    invoiceRef,
    invoiceDate,
    invoiceTotal,
    lines,
    goods,
    creditDays,
    creditFor,
    matById,
    unitOf,
    provider,
    newLine,
    onInvoicePhoto,
    readInvoice,
    startManual,
    resetInvoice,
    onGoodsPhotos,
    onMaterial,
    onInvoiceQty,
    bump,
    diffText,
    diffLines,
    check,
    next,
    back,
    restart,
    dueDay,
    valueIn,
    save,
  }
}

export type IngresoState = ReturnType<typeof createIngreso>
/** Lo que reciben los pasos: el estado con los refs ya desenvueltos (reactive). */
export type Ingreso = UnwrapNestedRefs<IngresoState>
export const INGRESO_KEY: InjectionKey<Ingreso> = Symbol('bodega-ingreso')
