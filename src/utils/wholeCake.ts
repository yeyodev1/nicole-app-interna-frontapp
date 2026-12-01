/**
 * Texto del aviso de tortas enteras en el centro de producción (tablet y toma): la torta entera se ingresa
 * y se cuenta como porciones en su porción. Ej.: "Torta entera: regístrala en su porción. 1 torta = 10
 * porciones (Tarta queso KETO porcion: 8)."
 */
export function portionsText(items: Array<{ name: string; portions: number }>): string {
  const valid = items.filter(i => i.portions > 0)
  if (!valid.length) return ''
  const count = new Map<number, number>()
  for (const i of valid) count.set(i.portions, (count.get(i.portions) || 0) + 1)
  const usual = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  const others = valid.filter(i => i.portions !== usual).map(i => `${i.name}: ${i.portions}`)
  return `Torta entera: regístrala en su porción. 1 torta = ${usual} porciones${others.length ? ` (${others.join(' · ')})` : ''}.`
}
