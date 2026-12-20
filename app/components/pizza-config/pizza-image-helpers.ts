// Mapeo de nombres de pizzas a archivos de imagen (normalizados sin acentos)
export const PIZZA_IMAGE_MAP: Record<string, string> = {
  'chilena': 'chilena',
  'bariloche': 'bariloche',
  'buenos aires': 'buenos aires',
  'cuyana': 'cuyana',
  '4 estaciones': '4 estaciones',
  'sevillana': 'sevillana',
  'amalfitana': 'amalfitana',
  'calabresa': 'calabresa',
  'napolitana': 'napolitana',
  'hawaiana': 'hawaiana',
  'neuquen': 'neuquén',
  'la rioja': 'la rioja',
  'cordobesa': 'cordobesa',
  'lujan': 'luján',
  'veggie 1': 'veggie 1',
  'veggie 2': 'veggie 2',
  'recoleta': 'recoleta',
  'entre rios': 'entre rios',
  'centroamericana': 'centroamericana',
  'messi': 'messi',
  'de charly': 'de-charly',
  'del pibe': 'del-pibe jpg',
  'pepperoni cheese': 'pepperoni cheese',
  'pesto margarita': 'pesto margarita',
  'doble muzza': 'doble muzza',
  'chicken bbq': 'chicken bbq',
  '4 quesos': '4 quesos',
}

export const normalizeText = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

const displayPizzaNameMap: Record<string, string> = {
  'neuquen': 'Neuquén',
  'lujan': 'Luján',
  'entre rios': 'Entre Ríos',
}

export const formatPizzaName = (name: string): string => {
  const normalized = normalizeText(name)
  return displayPizzaNameMap[normalized] || name
}

export const getPizzaImagePath = (imagePath?: string, pizzaName?: string): string => {
  if (imagePath && imagePath.includes('firebasestorage.googleapis.com')) {
    return imagePath
  }

  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.appspot.com'

  if (imagePath && !imagePath.includes('placeholder') && !imagePath.startsWith('http')) {
    const parts = imagePath.split('/').filter(Boolean)
    if (parts.length >= 2) {
      const folder = parts[0]
      const fileName = parts.slice(1).join('/')
      return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(folder)}%2F${encodeURIComponent(fileName)}?alt=media`
    }
  }

  if (pizzaName) {
    const cleanName = normalizeText(pizzaName)
    const mappedName = PIZZA_IMAGE_MAP[cleanName] || cleanName
    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/pizzas%2F${encodeURIComponent(mappedName + '.jpg')}?alt=media`
  }

  return "/pizzas/palermo.jpg"
}

export function getExtraImagePath(itemName: string, imagePath?: string): string {
  if (imagePath && imagePath.includes('firebasestorage.googleapis.com')) {
    return imagePath
  }

  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.appspot.com'
  const lowerName = (itemName || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

  if (imagePath && !imagePath.includes('placeholder') && !imagePath.startsWith('http')) {
    if (imagePath.startsWith('/iconos/')) return imagePath
    const parts = imagePath.split('/').filter(Boolean)
    if (parts.length >= 2) {
      let folder = parts[0]
      const fileName = parts.slice(1).join('/')

      const isBebidaFallback = lowerName.includes('sprite') || lowerName.includes('fanta') || lowerName.includes('jugo') || lowerName.includes('bebida') || lowerName.includes('lata') || lowerName.includes('botella')
      const isAcompFallback = lowerName.includes('salsa') || lowerName.includes('empanada') || lowerName.includes('palo')

      if (isBebidaFallback) folder = 'bebidas'
      else if (isAcompFallback) folder = 'acompañamientos'

      return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(folder)}%2F${encodeURIComponent(fileName)}?alt=media`
    }
  }

  if (!imagePath || imagePath.includes('placeholder')) {
    const isBebidaFallback = lowerName.includes('coca') || lowerName.includes('sprite') || lowerName.includes('fanta') || lowerName.includes('jugo') || lowerName.includes('bebida') || lowerName.includes('lata') || lowerName.includes('botella') || lowerName.includes('lipton')
    const isAcompFallback = lowerName.includes('salsa') || lowerName.includes('empanada') || lowerName.includes('palo') || lowerName.includes('rollito') || lowerName.includes('gauchito') || lowerName.includes('canela')

    const cleanName = itemName.replace(/\s+/g, '_').toLowerCase()

    if (isBebidaFallback) {
      return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/bebidas%2F${encodeURIComponent(cleanName + '.jpg')}?alt=media`
    } else if (isAcompFallback) {
      const acompFile = lowerName.includes('gauchitos x24')
        ? 'Gauchitosx24.webp'
        : lowerName.includes('gauchito')
          ? 'gauchitos.jpg'
          : cleanName + '.jpg'
      return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/acompa%C3%B1amientos%2F${encodeURIComponent(acompFile)}?alt=media`
    }
  }

  return imagePath || "/placeholder.svg?height=200&width=200"
}
