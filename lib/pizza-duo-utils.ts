/**
 * Utilidades centralizadas para determinar la disponibilidad de una variedad
 * de pizza en la modalidad Pizzas Dúo.
 */

const DEFAULT_DUO_EXCLUDED_NAMES = [
  "4 estaciones",
  "cuatro estaciones",
  "4 quesos",
  "cuatro quesos",
  "entre rios",
  "entre ríos",
];

function normalizePizzaName(text: string): string {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Determina si una pizza está disponible en modalidad Dúo.
 * - Si el documento tiene `disponibleEnDuo` definido (boolean), se respeta ese valor.
 * - Si aún no tiene el campo (pizzas creadas anteriormente), se aplica la regla
 *   por defecto del sistema: 4 Estaciones, 4 Quesos y Entre Ríos en OFF; el resto en ON.
 */
export function isPizzaAvailableInDuo(pizza: {
  nombre?: string;
  disponibleEnDuo?: boolean;
}): boolean {
  if (typeof pizza?.disponibleEnDuo === "boolean") {
    return pizza.disponibleEnDuo;
  }
  const nombreNorm = normalizePizzaName(pizza?.nombre || "");
  return !DEFAULT_DUO_EXCLUDED_NAMES.some((ex) =>
    nombreNorm.includes(normalizePizzaName(ex))
  );
}
