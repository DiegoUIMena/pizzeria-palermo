/**
 * Utilidades centralizadas para determinar la disponibilidad y precios
 * de tamaños (Familiar y Mediana) de una pizza en todo el sistema.
 */

const LEGACY_ONLY_FAMILIAR_PIZZAS = [
  "4 estaciones",
  "cuatro estaciones",
  "entre rios",
  "sevillana",
  "gaucha",
]

export function normalizePizzaName(text?: string | null): string {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
}

export function hasValidRecipe(recipe: unknown): boolean {
  if (!Array.isArray(recipe) || recipe.length === 0) return false
  return recipe.some(
    (line: any) =>
      Boolean(line?.ingredienteId) && Number(line?.cantidad || 0) > 0
  )
}

export function getPizzaFamiliarPrice(pizza: any): number {
  if (!pizza) return 0
  const fromSizes = Array.isArray(pizza.sizes)
    ? pizza.sizes.find((s: any) => normalizePizzaName(s?.name) === "familiar")?.price
    : undefined
  const value = Number(pizza.precio ?? pizza.precioFamiliar ?? fromSizes ?? pizza.price ?? 0)
  return Number.isFinite(value) && value > 0 ? value : 0
}

export function getPizzaMedianaPrice(pizza: any): number {
  if (!pizza) return 0
  const fromSizes = Array.isArray(pizza.sizes)
    ? pizza.sizes.find((s: any) => normalizePizzaName(s?.name) === "mediana")?.price
    : undefined
  const value = Number(pizza.precioMediana ?? pizza.mediumPrice ?? fromSizes ?? 0)
  return Number.isFinite(value) && value > 0 ? value : 0
}

/**
 * Determina si una pizza está disponible en tamaño Mediana.
 *
 * Reglas:
 * 1. Si `disponibleMediana === false` explícitamente, retorna false.
 * 2. Si `disponibleMediana === true` explícitamente, retorna true.
 * 3. Si tiene una receta mediana válida (al menos 1 ingrediente con cantidad > 0)
 *    y un precio mediano > 0, retorna true automáticamente (incluso para pizzas
 *    que históricamente solo eran familiares como Gaucha).
 * 4. Para documentos legacy sin `disponibleMediana` definido:
 *    - Si está en la lista legacy de solo familiar, retorna false.
 *    - En caso contrario, retorna true si tiene precio mediano > 0 o por compatibilidad legacy.
 */
export function isPizzaMedianaAvailable(pizza: any): boolean {
  if (!pizza) return false

  if (pizza.disponibleMediana === false) return false
  if (pizza.disponibleMediana === true) return true

  const hasMedianaRecipe = hasValidRecipe(pizza.recetaMediana)
  const medianaPrice = getPizzaMedianaPrice(pizza)

  if (hasMedianaRecipe && medianaPrice > 0) {
    return true
  }

  const normalizedName = normalizePizzaName(pizza.nombre || pizza.name)
  const isLegacyOnlyFamiliar = LEGACY_ONLY_FAMILIAR_PIZZAS.some((name) =>
    normalizedName.includes(name)
  )

  if (isLegacyOnlyFamiliar) {
    return false
  }

  return true
}

/**
 * Determina si una pizza está disponible en tamaño Familiar.
 */
export function isPizzaFamiliarAvailable(pizza: any): boolean {
  if (!pizza) return false
  if (pizza.disponibleFamiliar === false) return false
  return true
}
