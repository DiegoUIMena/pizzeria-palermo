// Mapeo centralizado de ilustraciones oficiales para ingredientes (compartido entre Admin POS y Cliente)
export const INGREDIENT_ICON_MAP: Record<string, string> = {
  // Simples
  'aceituna negra': '/iconos/ingredientes/aceituna_negra.webp',
  'aceituna verde': '/iconos/ingredientes/aceituna_verde.webp',
  'cebolla morada': '/iconos/ingredientes/cebolla_morada.webp',
  'cebolla': '/iconos/ingredientes/cebolla_morada.webp',
  'champiñón': '/iconos/ingredientes/champiñones.webp',
  'champiñon': '/iconos/ingredientes/champiñones.webp',
  'champiñones': '/iconos/ingredientes/champiñones.webp',
  'champinon': '/iconos/ingredientes/champiñones.webp',
  'champinones': '/iconos/ingredientes/champiñones.webp',
  'choclo': '/iconos/ingredientes/choclo.webp',
  'chorizo': '/iconos/ingredientes/chorizo.webp',
  'choricillo': '/iconos/ingredientes/chorizo.webp',
  'jamón': '/iconos/ingredientes/jamon.webp',
  'jamon': '/iconos/ingredientes/jamon.webp',
  'pepperoni': '/iconos/ingredientes/pepperoni.webp',
  'peperoni': '/iconos/ingredientes/pepperoni.webp',
  'pesto de albahaca': '/iconos/ingredientes/pesto.webp',
  'pesto': '/iconos/ingredientes/pesto.webp',
  'pimentón': '/iconos/ingredientes/pimenton.webp',
  'pimenton': '/iconos/ingredientes/pimenton.webp',
  'rúcula': '/iconos/ingredientes/rucula.webp',
  'rucula': '/iconos/ingredientes/rucula.webp',
  'salame': '/iconos/ingredientes/salame.webp',
  'tocino': '/iconos/ingredientes/tocino.webp',
  'tomate': '/iconos/ingredientes/tomate.webp',

  // Premium
  'camarones': '/iconos/ingredientes/camarones.webp',
  'camarón': '/iconos/ingredientes/camarones.webp',
  'camaron': '/iconos/ingredientes/camarones.webp',
  'carne mechada': '/iconos/ingredientes/carne_mechada.webp',
  'mechada': '/iconos/ingredientes/carne_mechada.webp',
  'espárragos': '/iconos/ingredientes/esparragos.webp',
  'esparragos': '/iconos/ingredientes/esparragos.webp',
  'extra queso': '/iconos/ingredientes/extra_queso.webp',
  'doble queso': '/iconos/ingredientes/extra_queso.webp',
  'jamón serrano': '/iconos/ingredientes/jamon_serrano.webp',
  'jamon serrano': '/iconos/ingredientes/jamon_serrano.webp',
  'piña caramelizada': '/iconos/ingredientes/piña.webp',
  'pina caramelizada': '/iconos/ingredientes/piña.webp',
  'piña': '/iconos/ingredientes/piña.webp',
  'pina': '/iconos/ingredientes/piña.webp',
  'pollo bbq': '/iconos/ingredientes/pollo.webp',
  'pollo': '/iconos/ingredientes/pollo.webp',
  'queso azul': '/iconos/ingredientes/queso_azul.webp',
};

/**
 * Obtiene la URL de la ilustración oficial de un ingrediente según su nombre.
 */
export function getIngredientIconUrl(name: string): string | null {
  if (!name) return null;
  const clean = name.toLowerCase().trim();
  if (INGREDIENT_ICON_MAP[clean]) {
    return INGREDIENT_ICON_MAP[clean];
  }
  const norm = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const [key, path] of Object.entries(INGREDIENT_ICON_MAP)) {
    const keyNorm = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (keyNorm === norm || norm.includes(keyNorm) || keyNorm.includes(norm)) {
      return path;
    }
  }
  return null;
}
