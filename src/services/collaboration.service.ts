import APIBase from './httpBase'

/** Panel de la colaboración Panettone de Autor × Michela Pincay (solo lectura para la colaboradora). */
export interface CollaborationSale {
  day: string
  channel: string
  deliveryType: 'delivery' | 'retiro' | 'local' | string
  units: number
  invoiced: boolean
}

export interface CollaborationSummary {
  title: string
  startDate: string
  commissionRate: number
  canManage: boolean
  linked: boolean
  product?: {
    contificoId: string
    code: string
    name: string
    priceNoIva: number
    priceWithIva: number
  }
  units?: number
  perUnit?: number
  estimated?: number
  lot?: { number: number; size: number; sold: number; left: number; soldOut: boolean }
  daily?: { day: string; units: number }[]
  recent?: CollaborationSale[]
  updatedAt?: string
}

class CollaborationService extends APIBase {
  async summary(): Promise<CollaborationSummary> {
    return (await this.get<CollaborationSummary>('collaboration')).data
  }
  async linkProduct(code: string): Promise<{ code: string; name: string; pvp1: number }> {
    return (await this.put<any>('collaboration/product', { code })).data
  }
  async setLotsOpen(lotsOpen: number): Promise<CollaborationSummary> {
    return (await this.patch<CollaborationSummary>('collaboration/lots', { lotsOpen })).data
  }
}

export const collaborationService = new CollaborationService()
