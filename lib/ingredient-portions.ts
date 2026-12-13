/**
 * Utilidades centralizadas para manejar múltiples porciones de ingredientes.
 *
 * Estrategia de datos:
 * Los ingredientes se almacenan como `string[]` permitiendo repeticiones
 * (ej: ["Champiñón", "Champiñón"] = doble porción).
 * Esto mantiene 100% de retrocompatibilidad con Firestore, Cloud Functions
 * (pricing.service.ts e inventory.service.ts) y pedidos históricos.
 */

export const MAX_INGREDIENT_PORTIONS = 3;

export interface GroupedIngredient {
  name: string;
  count: number;
}

/**
 * Obtiene cuántas porciones de un ingrediente existen en la lista.
 */
export function getIngredientCount(
  list: string[] | undefined | null,
  name: string
): number {
  if (!Array.isArray(list) || list.length === 0) return 0;
  let count = 0;
  for (const item of list) {
    if (item === name) count++;
  }
  return count;
}

/**
 * Agrega una porción del ingrediente respetando el límite máximo.
 * Retorna un nuevo array (inmutable).
 */
export function incrementIngredient(
  list: string[] | undefined | null,
  name: string,
  maxPortions: number = MAX_INGREDIENT_PORTIONS
): string[] {
  const current = Array.isArray(list) ? list : [];
  const count = getIngredientCount(current, name);
  if (count >= maxPortions) return current;
  return [...current, name];
}

/**
 * Quita una porción del ingrediente (elimina la última coincidencia).
 * Retorna un nuevo array (inmutable).
 */
export function decrementIngredient(
  list: string[] | undefined | null,
  name: string
): string[] {
  const current = Array.isArray(list) ? list : [];
  const lastIdx = current.lastIndexOf(name);
  if (lastIdx === -1) return current;
  return [...current.slice(0, lastIdx), ...current.slice(lastIdx + 1)];
}

/**
 * Agrupa ingredientes repetidos preservando el orden de primera aparición.
 * Ejemplo: ["Champiñón", "Choclo", "Champiñón"] => [{ name: "Champiñón", count: 2 }, { name: "Choclo", count: 1 }]
 */
export function groupIngredientsWithCount(
  list: string[] | undefined | null
): GroupedIngredient[] {
  if (!Array.isArray(list) || list.length === 0) return [];
  const map = new Map<string, number>();
  for (const item of list) {
    if (!item) continue;
    map.set(item, (map.get(item) || 0) + 1);
  }
  return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
}

/**
 * Formatea un ingrediente con su multiplicador cuando tiene más de 1 porción.
 * Ejemplo: ("Champiñón", 2) => "Champiñón x2", ("Choclo", 1) => "Choclo"
 */
export function formatIngredientWithCount(name: string, count: number): string {
  return count > 1 ? `${name} x${count}` : name;
}

/**
 * Devuelve la lista de ingredientes agrupados y formateados para UI/comanda.
 * Ejemplo: ["Champiñón", "Champiñón", "Choclo"] => ["Champiñón x2", "Choclo"]
 */
export function formatIngredientsList(
  list: string[] | undefined | null
): string[] {
  return groupIngredientsWithCount(list).map(({ name, count }) =>
    formatIngredientWithCount(name, count)
  );
}
