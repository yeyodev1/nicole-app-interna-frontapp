import { ref, computed } from 'vue';
import { posRestockService } from '@/services/pos-restock.service';
import { getECTTodayString } from '@/utils/dateUtils';

export interface OpsProduct {
  name: string;
  categoria: string | null; // tal cual Contífico
  codigo?: string | null; // código de Contífico; un reporte guardado puede no traerlo
  inicial: number | null; // con cuánto empezó el día
  recibido: number; // solo lo confirmado por la isla
  recibidoOk: number; // confirmado en Recepción Masiva
  recibidoSinOk: number; // despachado por producción sin el OK de la isla
  vendido: number | null; // todo lo vendido: isla + combo o fuera de isla
  ventas?: { isla: number; fueraIsla: number };
  bajas: number;
  deberiaQuedar: number | null; // inicial + recibido - vendido - bajas
  quedo: number | null; // lo que contó el cierre
  descuadre: number | null; // debería quedar ajustado con lo que quedó en isla (negativo = falta, positivo = sobra)
  ventaCierre: number | null;
  pedidoFinal: number;
  pedidoAnterior?: number | null; // opcional: el reporte guardado en el navegador puede no traerlo
  motivosIncompleto?: string[];
  // Lista maestra (P4b): solo para mostrar y ordenar; `name` sigue siendo la llave (notas, Excel)
  supply?: boolean;
  masterName?: string;
  masterCategory?: string;
  masterCategoryIndex?: number;
  masterPosition?: number;
  masterInList?: boolean;
}

/** Lista maestra (P4b): productos agrupados y ordenados como la lista de Ricardo (sin suministros: no entran en la cuenta). */
export function gruposMaestros<T extends OpsProduct>(products: T[]): Array<{ key: string; label: string; items: T[] }> {
  const pos = (p: T) => p.masterPosition ?? Number.MAX_SAFE_INTEGER;
  const sorted = products
    .filter(p => !p.supply)
    .sort((a, b) => (a.masterCategoryIndex ?? 1e9) - (b.masterCategoryIndex ?? 1e9) || pos(a) - pos(b)
      || (a.masterName || a.name).localeCompare(b.masterName || b.name, 'es'));
  const groups: Array<{ key: string; label: string; items: T[] }> = [];
  for (const p of sorted) {
    const label = p.masterCategory || 'Fuera de la lista';
    let g = groups[groups.length - 1];
    if (!g || g.label !== label) { g = { key: label, label, items: [] }; groups.push(g); }
    g.items.push(p);
  }
  return groups;
}

export interface OpsBranch {
  branch: string;
  salesAvailable: boolean;
  hasClosing: boolean;
  sinOkTotal: number;
  totals: { vendido: number; ventaCierre: number; bajas: number; recibido: number; descuadre: number };
  products: OpsProduct[];
  losses: Array<{ productName: string; quantity: number; reason: string; category: string; masterName?: string; masterCategory?: string }>;
  /** Lista maestra (P4b): true = los productos traen nombre, categoría y orden de la lista de Ricardo. */
  master?: boolean;
  notasCredito?: {
    contifico: Array<{ fecha: string; numero: string; total: number; cliente: string | null }>;
    cajera: Array<{ fecha: string; factura: string; monto: number; motivo: string }>;
  };
}

// ── Estado compartido entre las vistas de Operaciones (singleton) ──────────
// Una sola carga por fecha: cambiar de sección en el sidebar es instantáneo.
// Además se guarda en el navegador: al volver a abrir, el día se muestra AL
// INSTANTE con lo guardado y se refresca por detrás (stale-while-revalidate).
const date = ref(getECTTodayString()); // desde
const dateTo = ref(getECTTodayString()); // hasta (igual a date = un solo día)
const report = ref<any | null>(null);
const isLoading = ref(false); // sin nada que mostrar (skeleton)
const isRefreshing = ref(false); // mostrando datos guardados mientras llega lo fresco
const elapsed = ref(0);
const cache = new Map<string, any>();
let timer: ReturnType<typeof setInterval> | null = null;

const LS_PREFIX = 'ops-report-';

const readStored = (key: string): any | null => {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

const writeStored = (key: string, data: any) => {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(data));
    // Mantener solo los últimos 7 días guardados
    const keys = Object.keys(localStorage).filter(k => k.startsWith(LS_PREFIX)).sort();
    while (keys.length > 7) localStorage.removeItem(keys.shift()!);
  } catch { /* almacenamiento lleno o bloqueado: no pasa nada */ }
};

const fetchReport = async (force = false) => {
  const key = date.value === dateTo.value ? date.value : `${date.value}_${dateTo.value}`;
  if (!force && cache.has(key)) {
    report.value = cache.get(key);
    return;
  }

  // Al instante: si hay versión guardada, se muestra ya y se refresca por detrás
  const stored = force ? null : readStored(key);
  if (stored) {
    report.value = stored;
    cache.set(key, stored);
    isRefreshing.value = true;
  } else {
    isLoading.value = true;
    report.value = null;
  }

  elapsed.value = 0;
  if (timer) clearInterval(timer);
  timer = setInterval(() => { elapsed.value++; }, 1000);
  const stillCurrent = () =>
    key === (date.value === dateTo.value ? date.value : `${date.value}_${dateTo.value}`);

  try {
    const data = await posRestockService.getOperationsReport(date.value, dateTo.value !== date.value ? dateTo.value : undefined);
    cache.set(key, data);
    writeStored(key, data);
    // Si mientras cargaba cambiaron de fecha, no pisar
    if (stillCurrent()) report.value = data;
  } catch (err) {
    console.error('Error cargando reporte de operaciones:', err);
    // Con datos guardados en pantalla no se rompe nada; sin ellos, error visible
    if (stillCurrent() && !stored) {
      report.value = { date: key, branches: [], missingClosings: [], error: true };
    }
  } finally {
    if (timer) { clearInterval(timer); timer = null; }
    isLoading.value = false;
    isRefreshing.value = false;
  }
};

const setDate = (value: string) => {
  if (!value || (value === date.value && value === dateTo.value)) return;
  date.value = value;
  dateTo.value = value;
  fetchReport();
};

const setRange = (from: string, to: string) => {
  if (!from || !to) return;
  if (to < from) [from, to] = [to, from];
  if (from === date.value && to === dateTo.value) return;
  date.value = from;
  dateTo.value = to;
  fetchReport();
};

/** Unidades vendidas de la sucursal según Contífico (+ combo/fuera de isla del cierre, si ya llegó). */
export const facturadoDe = (b: { products: Array<{ vendido: number | null }> }) =>
  b.products.reduce((s, p) => s + (p.vendido ?? 0), 0);

/** Excedentes y faltantes por separado: productos distintos no se compensan. */
export const diferenciasSeparadas = (products: Array<{ descuadre: number | null }>) => ({
  excedentes: products.reduce((s, p) => s + ((p.descuadre ?? 0) > 0 ? p.descuadre! : 0), 0),
  faltantes: products.reduce((s, p) => s + ((p.descuadre ?? 0) < 0 ? -p.descuadre! : 0), 0),
});

export function useOperationsReport() {
  const branches = computed<OpsBranch[]>(() => report.value?.branches || []);

  const globalTotals = computed(() => {
    const t = { vendido: 0, ventaCierre: 0, bajas: 0, excedentes: 0, faltantes: 0 };
    for (const b of branches.value) {
      t.vendido += b.totals.vendido;
      t.ventaCierre += b.totals.ventaCierre;
      t.bajas += b.totals.bajas;
      const d = diferenciasSeparadas(b.products);
      t.excedentes += d.excedentes;
      t.faltantes += d.faltantes;
    }
    return t;
  });

  // Todas las bajas del día, con su sucursal
  const allLosses = computed(() =>
    branches.value.flatMap(b => b.losses.map(l => ({ ...l, branch: b.branch })))
  );

  // Solo lo que no cuadra, con su sucursal, lo más grave primero
  const discrepancies = computed(() =>
    branches.value
      .flatMap(b => b.products
        .filter(p => (p.descuadre ?? 0) !== 0)
        .map(p => ({ ...p, branch: b.branch })))
      .sort((a, b) => Math.abs(b.descuadre ?? 0) - Math.abs(a.descuadre ?? 0))
  );

  const missingClosings = computed(() => report.value?.missingClosings || []);
  // Sin ningún cierre no hay bajas ni descuadres que mostrar: no es "todo bien", es "todavía no".
  const anyClosing = computed(() => branches.value.some(b => b.hasClosing));
  // Lo facturado en Contífico tal cual, aunque falte el cierre. Los totales del cuadre
  // (Orden 4) dejan fuera las filas incompletas; esto no reemplaza ese cálculo.
  const facturado = computed(() => branches.value.reduce((s, b) => s + facturadoDe(b), 0));
  const hasError = computed(() => !!report.value?.error);

  const ensureLoaded = () => {
    if (!report.value && !isLoading.value) fetchReport();
  };

  return {
    date, dateTo, report, isLoading, isRefreshing, elapsed,
    fetchReport, setDate, setRange, ensureLoaded,
    branches, globalTotals, allLosses, discrepancies, missingClosings, hasError,
    anyClosing, facturado,
  };
}
