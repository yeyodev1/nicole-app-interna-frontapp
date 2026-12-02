/**
 * Agrupa y ordena filas por la lista maestra de Ricardo (revisión de Diego): la usan Configuración Stock y el
 * cierre de la isla, así las dos pantallas ordenan igual.
 *
 * - Primero los grupos de la lista (por `categoryIndex`; sin índice, en el orden en que aparecen), después
 *   "Fuera de la lista" y al final los Suministros.
 * - Dentro de cada grupo: por `position` (sin posición, al final) y luego por nombre.
 */
export type MasterKind = 'list' | 'outside' | 'supply'

export interface MasterPlace {
  kind: MasterKind
  /** Nombre del grupo (para 'list': la categoría de la lista). */
  group: string
  categoryIndex?: number
  position?: number
  name: string
}

export interface MasterGroup<T> {
  name: string
  kind: MasterKind
  items: T[]
}

export const OUTSIDE_GROUP = 'Fuera de la lista'
export const SUPPLY_GROUP = 'Suministros'

const KIND_RANK: Record<MasterKind, number> = { list: 0, outside: 1, supply: 2 }

export function groupByMaster<T>(items: T[], placeOf: (item: T) => MasterPlace): MasterGroup<T>[] {
  const groups = new Map<string, MasterGroup<T> & { rank: number; seen: number; places: Map<T, MasterPlace> }>()
  for (const item of items) {
    const p = placeOf(item)
    const name = p.kind === 'list' ? p.group : p.kind === 'outside' ? OUTSIDE_GROUP : SUPPLY_GROUP
    const key = `${p.kind}|${name.toLowerCase()}`
    let g = groups.get(key)
    if (!g) {
      g = { name, kind: p.kind, items: [], rank: p.categoryIndex ?? Number.MAX_SAFE_INTEGER, seen: groups.size, places: new Map() }
      groups.set(key, g)
    }
    g.items.push(item)
    g.places.set(item, p)
  }
  const pos = (p: MasterPlace) => p.position ?? Number.MAX_SAFE_INTEGER
  return [...groups.values()]
    .sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.rank - b.rank || a.seen - b.seen)
    .map(({ name, kind, items, places }) => ({
      name,
      kind,
      items: [...items].sort((a, b) => {
        const pa = places.get(a)!
        const pb = places.get(b)!
        return pos(pa) - pos(pb) || pa.name.localeCompare(pb.name, 'es')
      }),
    }))
}
