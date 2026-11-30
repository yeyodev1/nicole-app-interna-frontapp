import type { BodegaUnit } from '@/services/bodega.service'

/** El servidor guarda g / ml / u. En pantalla bodega ve kg / l / u. */
export const shownUnit = (u: BodegaUnit | string | null | undefined) => (u === 'g' ? 'kg' : u === 'ml' ? 'l' : 'u')
const factor = (u: BodegaUnit | string | null | undefined) => (u === 'g' || u === 'ml' ? 1000 : 1)
export const toShown = (q: number, u: BodegaUnit | string | null | undefined) => (Number(q) || 0) / factor(u)
export const toBack = (q: number, u: BodegaUnit | string | null | undefined) => Math.round((Number(q) || 0) * factor(u) * 1000) / 1000
/** Precio por kg / l / u (sin IVA) ↔ costo por g / ml / u. */
export const priceShown = (c: number, u: BodegaUnit | string | null | undefined) => (Number(c) || 0) * factor(u)
export const priceBack = (p: number, u: BodegaUnit | string | null | undefined) => (Number(p) || 0) / factor(u)

export function qty(q: number, u: BodegaUnit | string | null | undefined) {
  const n = toShown(q, u)
  const s = u === 'u' ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })
  return `${s} ${shownUnit(u)}`
}
export const money = (n: number) =>
  '$' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const unitPrice = (c: number, u: BodegaUnit | string | null | undefined) => {
  const p = priceShown(c, u)
  return (p > 0 && p < 1 ? '$' + p.toFixed(3) : money(p)) + ' / ' + shownUnit(u)
}

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const parts = (day: string) => day.split('-').map(Number) as [number, number, number]
export const fmtDay = (day?: string | null) => {
  if (!day) return '—'
  const [, m, d] = parts(day)
  return `${d} ${MES[m - 1]}`
}
export const fmtDayLong = (day?: string | null) => {
  if (!day) return '—'
  const [y, m, d] = parts(day)
  return `${DIA[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MES[m - 1]} ${y}`
}
export const monthName = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const n = MES_L[m - 1] || ''
  return n ? `${n.charAt(0).toUpperCase()}${n.slice(1)} ${y}` : month
}
export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000)
/** Hoy en Ecuador (UTC-5). */
export const todayEc = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)
export const pl = (n: number, one: string, many: string) => (n === 1 ? one : many)

/**
 * Comprime una foto a JPEG (data URL). Lo que llegó: lado mayor 800 px y ≤150 000 caracteres
 * (el servidor acepta 160 000). La factura: 1800 px y ≤1 300 000, para que se pueda leer.
 */
export function compressPhoto(file: File, kind: 'goods' | 'invoice'): Promise<string> {
  const maxSide = kind === 'invoice' ? 1800 : 800
  const maxChars = kind === 'invoice' ? 1_300_000 : 150_000
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.naturalWidth * scale)
      canvas.height = Math.round(img.naturalHeight * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      let quality = kind === 'invoice' ? 0.8 : 0.65
      let url = canvas.toDataURL('image/jpeg', quality)
      while (url.length > maxChars && quality > 0.2) {
        quality -= 0.1
        url = canvas.toDataURL('image/jpeg', quality)
      }
      URL.revokeObjectURL(img.src)
      if (url.length > maxChars) reject(new Error('La foto es demasiado grande. Tómala de nuevo.'))
      else resolve(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(img.src)
      reject(new Error('No se pudo abrir la foto.'))
    }
    img.src = URL.createObjectURL(file)
  })
}

export const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback
