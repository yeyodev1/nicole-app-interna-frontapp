/**
 * Llave única para comparar códigos de Contífico en el front (revisión de Diego, #201/#203): sin espacios de
 * más y en minúsculas. Es la misma regla que `utils/code-key.ts` del back.
 */
export const codeKey = (v: unknown): string => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
