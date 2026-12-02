import APIBase from './httpBase';

/** Orden 2: comentario que justifica una anomalía del Detalle del Día. */
export interface AnomalyNote {
  _id: string;
  branch: string;
  branchKey: string;
  date: string; // AAAA-MM-DD
  productName: string;
  productKey: string;
  codigo?: string | null;
  descuadre: number;
  comment: string;
  createdBy: string;
  updatedBy: string;
  updatedAt: string;
}

export interface RestockItem {
  productName: string;
  /** Orden 8: nombre de Contífico para mostrar (productName sigue siendo la llave). */
  contificoName?: string;
  unit: string;
  isGeneral?: boolean;
  requiresMinimum?: boolean;
  category?: 'Producción' | 'Bodega';
  /** Categoría del producto tal cual Contífico (null = suministro o sin categoría). */
  contificoCategory?: string | null;
  /** Lista maestra (P3h), solo con la isla encendida: nombre, categoría y orden de la lista de Ricardo. */
  code?: string | null;
  masterName?: string;
  masterCategory?: string;
  masterCategoryIndex?: number;
  masterPosition?: number;
  masterInList?: boolean;
  masterActive?: boolean;
  stockObjectiveTomorrow: number;
  stockObjectiveToday: number;
  lastEntry?: {
    stockFinal: number;
    bajas: number;
    pedidoSugerido: number;
    pedidoFinal?: number;
    date: string;
    detailedLosses?: DetailedLoss[];
  };
}

export interface DailyFormData {
  branch: string;
  formDate: string;
  targetDate: string;
  items: RestockItem[];
  upcomingOrders?: any[];
  /** Lista maestra (P3h): true = la isla usa la lista de Ricardo para mostrar y agrupar. */
  master?: boolean;
}

/** Venta del día según Contífico (porciones vendidas por producto). */
export interface DailySales {
  branch: string;
  date: string;
  available: boolean;
  puntos: string[];
  products: Record<string, number>; // venta de la isla
}

export type LossCategory = "Transport" | "Storage" | "Production" | "Other";

export interface DetailedLoss {
  quantity: number;
  reason: string;
  category: LossCategory;
}

export interface RestockEntryItem {
  productName: string;
  unit: string;
  isGeneral?: boolean;
  requiresMinimum?: boolean;
  category?: 'Producción' | 'Bodega';
  bajas: number;
  bajasNote?: string;
  stockFinal: number | null; // This is the 'excedente' (null = Sin reporte)
  pedidoFinal: number;
  detailedLosses?: DetailedLoss[];
  deliveryRounds?: Array<{ label: string; quantity: number }>;
}

export interface NotaCreditoCajera {
  factura: string;
  monto: number | null;
  motivo: string;
}

export interface RestockEntryPayload {
  branch: string;
  date: string;
  submittedBy: string;
  items: RestockEntryItem[];
  notasCreditoCajera?: NotaCreditoCajera[];
}

export interface WeeklyObjectives {
  monday: number;
  tuesday: number;
  wednesday: number;
  thursday: number;
  friday: number;
  saturday: number;
  sunday: number;
}

export interface LeftoverRow {
  date: string;
  branch: string;
  productName: string;
  unit: string;
  stockInicial: number | null;
  recibido: number;
  bajas: number;
  bajasNote?: string;
  stockFinal: number;
  stockObjectiveTomorrow: number;
  pedidoFinal: number;
  ventaImplicita: number | null;
  submittedBy: string;
  submittedAt: string;
}

export interface LeftoversReport {
  rows: LeftoverRow[];
  totals: { rows: number; stockFinal: number; bajas: number; recibido: number; ventaImplicita: number };
  branches: string[];
  missing: Array<{ date: string; branch: string }>;
}

export interface InitialInventoryItem {
  productName: string
  unit: string
  quantity: number | null // null = Sin reporte
}

export interface InitialInventory {
  exists: boolean
  branch: string
  date: string
  items: InitialInventoryItem[]
  note?: string
  createdBy?: string
  updatedBy?: string
  updatedAt?: string
  suggestedFromClosing?: boolean
}

/** Configuración Stock con la lista maestra de Ricardo (P3g). `on: false` = la isla sigue como hoy. */
export interface MasterConfigProduct {
  productName: string; // nombre guardado (llave del cierre): no cambia
  code: string | null;
  name: string; // nombre de la lista de Ricardo (o de Contífico si está fuera de la lista)
  category: string;
  inList: boolean;
  supply: boolean;
  active: boolean;
}
export interface MasterConfigAvailable {
  code: string;
  name: string;
  category: string;
  categoryIndex: number;
  position: number;
  contificoId: string;
  contificoName: string;
}
export type MasterConfig =
  | { on: false }
  | { on: true; company: string; categories: string[]; products: MasterConfigProduct[]; available: MasterConfigAvailable[] };

class POSRestockService extends APIBase {
  /** Inventario inicial de una sucursal y día (si no existe, borrador sugerido). */
  async getInitialInventory(branch: string, date: string): Promise<InitialInventory> {
    const { data } = await this.get<InitialInventory>('pos/initial-inventory', undefined, { params: { branch, date } })
    return data
  }

  async saveInitialInventory(payload: { branch: string; date: string; items: InitialInventoryItem[]; note?: string }) {
    const { data } = await this.put<any>('pos/initial-inventory', payload)
    return data
  }

  /**
   * Get the daily form data for a specific branch.
   */
  async getDailyForm(branch: string, date?: string): Promise<DailyFormData> {
    const { data } = await this.get<any>('pos/restock/daily-form', undefined, { params: { branch, date } });
    return data.data;
  }

  /**
   * Venta del día de la sucursal según Contífico. Se pide aparte del
   * formulario porque Contífico tarda ~10-15s la primera vez por día.
   */
  async getDailySales(branch: string, date?: string): Promise<DailySales> {
    // Contífico tarda ~10-20s en frío: el timeout por defecto (15s) cortaba la primera carga
    const { data } = await this.get<any>('pos/restock/daily-sales', undefined, { params: { branch, date }, timeout: 60000 });
    return data.data;
  }

  /**
   * Reporte del Jefe de Operaciones: Contífico vs datos internos por sucursal.
   */
  async getOperationsReport(date: string, to?: string): Promise<any> {
    // Primera carga: cruza sucursales con Contífico (~20-40s en frío por día sin caché)
    const { data } = await this.get<any>('pos/restock/operations-report', undefined, { params: { date, to }, timeout: 180000 });
    return data.data;
  }

  /**
   * Submit the daily restock entry.
   */
  async submitDailyEntry(payload: RestockEntryPayload): Promise<any> {
    const { data } = await this.post<any>('pos/restock/daily-entry', payload);
    return data;
  }

  // TODO: Add real endpoints
  async getRestockConfiguration(branch: string): Promise<any[]> {
    const { data } = await this.get<any>('pos/restock/objectives', undefined, { params: { branch } });
    return data.data || [];
  }

  /** Lista maestra P3g: si la empresa de la isla tiene lista, su configuración con la lista de Ricardo (`on: false` si no). */
  async getMasterConfig(branch: string): Promise<MasterConfig> {
    try {
      const { data } = await this.get<any>('pos/restock/master-config', undefined, { params: { branch } });
      return (data?.data as MasterConfig) || { on: false };
    } catch {
      return { on: false };
    }
  }

  async upsertObjective(payload: any): Promise<void> {
    await this.post('pos/restock/objectives', payload);
  }

  /**
   * F10 — Sobrantes de cierre por día y sucursal (reporte de bodega).
   * `branch` omitido o 'all' devuelve todas las sucursales.
   */
  async getLeftovers(params: { from: string; to: string; branch?: string }): Promise<LeftoversReport> {
    const { data } = await this.get<any>('pos/restock/leftovers', undefined, { params });
    return {
      rows: data.rows || [],
      totals: data.totals || { rows: 0, stockFinal: 0, bajas: 0, recibido: 0, ventaImplicita: 0 },
      branches: data.branches || [],
      missing: data.missing || [],
    };
  }

  /** Orden 2: comentarios de anomalías del rango (no van al caché del reporte). */
  async getAnomalyNotes(from: string, to?: string): Promise<AnomalyNote[]> {
    const { data } = await this.get<any>('pos/restock/anomaly-notes', undefined, { params: { from, to: to || from } });
    return data.data || [];
  }

  async saveAnomalyNote(note: { branch: string; date: string; productName: string; descuadre: number; comment: string }): Promise<AnomalyNote> {
    const { data } = await this.put<any>('pos/restock/anomaly-notes', note);
    return data.data;
  }

  async deleteObjective(branch: string, productName: string): Promise<void> {
    await this.delete(`pos/restock/objectives/${productName}`, { params: { branch } });
  }
}

export const posRestockService = new POSRestockService();
