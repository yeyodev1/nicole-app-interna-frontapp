import APIBase from './httpBase'

/** Bodega (usuario bodega@nicole.com.ec): fichas de ingreso, pagado, envíos a producción, mes e inventario. */
export type BodegaUnit = 'g' | 'ml' | 'u'
export type BodegaCompany = 'nicole' | 'sucree'
export const COMPANY_LABEL: Record<BodegaCompany, string> = { nicole: 'La Finestra', sucree: 'Sucrenda' }

export interface BodegaProvider { id: string; name: string; ruc: string; creditDays: number }
export interface BodegaMaterial {
  id: string
  name: string
  unit: BodegaUnit
  category: string
  quantity: number
  unitCost: number
  value: number
  lastMovementDay: string | null
}
export interface ReceiptLine { rawMaterial: string; name: string; unit: BodegaUnit; invoiceQty: number; receivedQty: number; unitCost: number }
export interface ReceiptEvent { at: string; by: string; action: 'CREATED' | 'PAID' | 'UNPAID'; note?: string }
export interface Receipt {
  id: string
  number: number
  provider: { id: string; name: string }
  invoiceRef: string
  invoiceDate: string
  creditDays: number
  dueDate: string
  invoiceTotal: number
  lines: ReceiptLine[]
  hasDifference: boolean
  readByAI: boolean
  photoCount: number
  receivedAt: string
  receivedDay: string
  userName: string
  isPaid: boolean
  paidDay: string | null
  paidBy: string | null
  overdue: boolean
  history: ReceiptEvent[]
  photos?: { kind: 'INVOICE' | 'GOODS'; photo: string }[]
}
export interface InvoiceReading {
  provider: { id: string | null; name: string; ruc: string; creditDays: number | null; found: boolean }
  invoiceRef: string
  invoiceDate: string
  invoiceTotal: number
  lines: { description: string; invoiceText: string; rawMaterial: string | null; name: string | null; unit: BodegaUnit | null; quantity: number; unitCost: number }[]
}
export interface CompanyTotals { value: number; dispatches: number; products: number }
export interface MonthSummary {
  month: string
  current: boolean
  closed: boolean
  entered: { total: number; count: number }
  paid: { total: number; count: number }
  overdue: { total: number; count: number; receipts: Receipt[] } | null
  companies: Record<BodegaCompany, CompanyTotals>
  products: { rawMaterial: string; name: string; unit: BodegaUnit; nicole: { quantity: number; value: number } | null; sucree: { quantity: number; value: number } | null }[]
}
export interface Dispatch {
  batchId: string
  day: string
  company: BodegaCompany
  receivedBy: string
  total: number
  lines: { name: string; unit: BodegaUnit; quantity: number; value: number }[]
}

class BodegaService extends APIBase {
  async config(): Promise<{ today: string; invoiceReader: boolean }> {
    return (await this.get<any>('bodega/config')).data
  }
  async providers(): Promise<BodegaProvider[]> {
    return (await this.get<any>('bodega/providers')).data
  }
  async inventory(): Promise<BodegaMaterial[]> {
    return (await this.get<any>('bodega/inventory')).data
  }
  async readInvoice(photo: string): Promise<InvoiceReading> {
    return (await this.post<any>('bodega/invoice-read', { photo }, undefined, { timeout: 70_000 })).data
  }
  async createReceipt(payload: {
    provider: string
    invoiceRef: string
    invoiceDate: string
    creditDays: number
    invoiceTotal: number
    readByAI: boolean
    invoicePhoto?: string
    goodsPhotos: string[]
    lines: { rawMaterial: string; invoiceQty: number; receivedQty: number; unitCost: number }[]
  }): Promise<Receipt> {
    return (await this.post<any>('bodega/receipts', payload, undefined, { timeout: 60_000 })).data
  }
  async receipts(filter: 'todas' | 'vencidas' | 'pagadas' = 'todas'): Promise<Receipt[]> {
    return (await this.get<any>(`bodega/receipts?filter=${filter}`)).data
  }
  async receipt(id: string): Promise<Receipt> {
    return (await this.get<any>(`bodega/receipts/${id}`)).data
  }
  async pay(id: string): Promise<Receipt> {
    return (await this.patch<any>(`bodega/receipts/${id}/pay`, {})).data
  }
  async unpay(id: string, reason: string): Promise<Receipt> {
    return (await this.patch<any>(`bodega/receipts/${id}/unpay`, { reason })).data
  }
  async dispatch(payload: { company: BodegaCompany; receivedBy?: string; lines: { rawMaterial: string; quantity: number }[] }): Promise<{ total: number }> {
    return (await this.post<any>('bodega/dispatches', payload)).data
  }
  async dispatches(month: string): Promise<Dispatch[]> {
    return (await this.get<any>(`bodega/dispatches?month=${month}`)).data
  }
  async summary(month?: string): Promise<MonthSummary> {
    return (await this.get<any>(`bodega/summary${month ? `?month=${month}` : ''}`)).data
  }
  async closedMonths(): Promise<MonthSummary[]> {
    return (await this.get<any>('bodega/months')).data
  }
}

export default new BodegaService()
