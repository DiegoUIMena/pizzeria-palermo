const SIZE_SUFFIX_REGEX = /\s*\((?:familiar|mediana|personal|grande|f|m|p|g)\)\s*$/i
const PERSONALIZED_NAME_REGEX = /^(?:pizza\s+)?personalizada$/i

function stripSizeSuffix(name: string): string {
  return name.replace(SIZE_SUFFIX_REGEX, '').trim()
}

export function isPersonalizedPizzaLabel(value?: string | null): boolean {
  const cleaned = stripSizeSuffix(String(value || ''))
  return !cleaned || PERSONALIZED_NAME_REGEX.test(cleaned)
}

/**
 * Formatea el título principal de un ítem en la comanda impresa.
 * - Pizza DUO -> "Pizza DUO"
 * - Pizza entera personalizada -> "Pizza" (sin la palabra "Personalizada")
 * - Cualquier otro producto/variedad -> nombre limpio sin sufijo de tamaño
 */
export function formatComandaItemName(rawName?: string | null, isDuo?: boolean): string {
  if (isDuo) return 'Pizza DUO'
  const cleaned = stripSizeSuffix(String(rawName || ''))
  if (PERSONALIZED_NAME_REGEX.test(cleaned)) {
    return 'Pizza'
  }
  return cleaned
}

/**
 * Formatea el encabezado de cada mitad de una Pizza DUO en la comanda impresa.
 * - Mitad personalizada con ingredientes extras -> "Mitad 1:" / "Mitad 2:"
 * - Mitad personalizada solo base (sin ingredientes extras) -> "Mitad 1: Personalizada Base" / "Mitad 2: Personalizada Base"
 * - Mitad del menú -> "Mitad 1: <Variedad>" / "Mitad 2: <Variedad>"
 */
export function formatComandaHalfLabel(
  halfIndex: 1 | 2,
  rawVariety?: string | null,
  hasExtras = true
): string {
  const cleaned = stripSizeSuffix(String(rawVariety || ''))
  if (!cleaned || PERSONALIZED_NAME_REGEX.test(cleaned)) {
    return hasExtras ? `Mitad ${halfIndex}:` : `Mitad ${halfIndex}: Personalizada Base`
  }
  return `Mitad ${halfIndex}: ${cleaned}`
}

/**
 * Devuelve los ajustes especiales seleccionados para una mitad individual de Pizza DUO
 * claramente discriminados para evitar errores en cocina.
 */
export function formatComandaHalfAdjustments(half?: {
  sinOregano?: boolean
  sinQueso?: boolean
  sinSalsaTomate?: boolean
} | null): string[] {
  if (!half) return []
  const notes: string[] = []
  if (half.sinOregano) notes.push('*** SIN ORÉGANO ***')
  if (half.sinQueso) notes.push('*** SIN QUESO ***')
  if (half.sinSalsaTomate) notes.push('*** SIN SALSA DE TOMATE ***')
  return notes
}
