"use client"

import { useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ShoppingCart, Plus, Minus } from "lucide-react"
import { useCart } from "../context/CartContext"
import { useFirestorePizzaConfig } from "../../hooks/useFirestorePizzaConfig"
import { isItemAvailable } from '../../lib/recipes'
import {
  getPizzaFamiliarPrice,
  getPizzaMedianaPrice,
  isPizzaMedianaAvailable,
} from '@/lib/pizza-size-utils'
import { db } from "@/lib/firebase"
import { collection, doc, getDoc, getDocs } from "firebase/firestore"

// Caché en memoria (5 minutos) para promos y promos_config: evita abrir listeners onSnapshot
// permanentes por cada visitante público en colecciones que cambian muy poco.
const PROMOS_CACHE_TTL_MS = 5 * 60 * 1000
let cachedPromosState: { promosEnabled: boolean; promos: any[]; fetchedAt: number } | null = null
import { listenIngredientes } from "@/lib/inventory"
import { getAgregadosConfig, subscribeAgregadosConfig } from "@/lib/agregados-config"
import { scrollToSection } from "@/lib/scroll-utils"

// Mapeo de nombres de productos a archivos de imagen conocidos (normalizados sin acentos)
const imageMap: Record<string, string> = {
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
  'del pibe': 'del-pibe',
  'pepperoni cheese': 'pepperoni cheese',
  'pesto margarita': 'pesto margarita',
  'doble muzza': 'doble muzza',
  'chicken bbq': 'chicken bbq',
  '4 quesos': '4 quesos',
  'coca cola lata': 'coca_cola_lata',
  'coca cola lata zero': 'coca_cola_lata_zero',
  'coca cola lata 350cc': 'coca_cola_lata',
  'coca cola lata 350cc zero': 'coca_cola_lata_zero',
  'coca cola zero lata 350cc': 'coca_cola_lata_zero',
  'coca cola 1.5 litro': 'coca_cola_1.5_litro',
  'coca cola zero 1.5 litro': 'coca_cola_1.5_litro_zero',
  'lipton lata': 'lipton_lata',
  'lipton botella': 'lipton_botella',
  'salsa de ajo': 'salsa_de_ajo',
  'salsa chimichurri': 'salsa_chimichurri',
  'salsa bbq': 'salsa_bbq',
  'salsa pesto': 'salsa_pesto',
  'gauchitos': 'gauchitos',
  'gauchitos x12': 'gauchitos',
  'gauchitos x24': 'gauchitos_x24',
  'rollitos de canela': 'canela',
  'canela': 'canela'
}

const normalizeText = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

const displayNameMap: Record<string, string> = {
  'neuquen': 'Neuquén',
  'lujan': 'Luján',
  'entre rios': 'Entre Ríos',
  'gauchitos': 'Gauchitos x12'
}

const formatItemName = (name: string): string => {
  const normalized = normalizeText(name)
  return displayNameMap[normalized] || name
}

// Función helper para obtener la ruta correcta de la imagen
export const getImagePath = (itemName: string, defaultImage?: string): string => {

  // 1. Si ya tiene una URL completa de Storage (subida desde panel admin), usarla directamente
  if (defaultImage && defaultImage.includes('firebasestorage.googleapis.com')) {
    return defaultImage
  }

  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.appspot.com'
  const lowerName = normalizeText(itemName || '')
  
  // 2. Si la DB tiene una ruta local (ej. /bebidas/coca.png), usar los nombres EXACTOS de la DB
  // Esto previene errores de extensión (.png vs .jpg) y uso de mayúsculas
  if (defaultImage && !defaultImage.includes('placeholder') && !defaultImage.startsWith('http')) {
    if (defaultImage.startsWith('/iconos/')) return defaultImage;
    const parts = defaultImage.split('/').filter(Boolean);
    if (parts.length >= 2) {
      let folder = parts[0]; 
      const fileName = parts.slice(1).join('/');
      
      const isBebidaFallback = lowerName.includes('sprite') || lowerName.includes('fanta') || lowerName.includes('jugo') || lowerName.includes('bebida') || lowerName.includes('lata') || lowerName.includes('botella');
      const isAcompFallback = lowerName.includes('salsa') || lowerName.includes('empanada') || lowerName.includes('palo');
      
      if (isBebidaFallback) folder = 'bebidas';
      else if (isAcompFallback) folder = 'acompañamientos';
      
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(folder)}%2F${encodeURIComponent(fileName)}?alt=media`;
      return url;
    }
  }
  
  // 3. Fallbacks estrictos por nombre si no hay imagen en BD (como último recurso)
  
  // Primero intentar con el nombre COMPLETO (sin prefijo "Pizza " ni tamaño)
  const fullNormalizedName = normalizeText(
    itemName
      .replace(/^pizza\s+/i, '')
      .replace(/\s*\((Familiar|Mediana|Personal|Grande)\)/gi, '')
      .toLowerCase()
      .trim()
  )
  
  // Luego con nombre limpio (sin prefijo "Pizza ", tamaño ni Zero/Tradicional al final)
  const cleanName = itemName
    .replace(/^pizza\s+/i, '')
    .replace(/\s*\((Familiar|Mediana|Personal|Grande)\)/gi, '')
    .replace(/\s*(Tradicional|Zero)$/gi, '')
    .toLowerCase()
    .trim()

  // Casos especiales con extensión o nombre de archivo distinto a .jpg
  if (fullNormalizedName.includes('gauchitos x24') || fullNormalizedName.includes('gauchitosx24')) {
    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/acompa%C3%B1amientos%2FGauchitosx24.webp?alt=media`
  }
  if (
    fullNormalizedName.includes('personalizada') ||
    fullNormalizedName.includes('armar') ||
    fullNormalizedName === 'doble muzza'
  ) {
    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/pizzas%2F1781109313438_doble_muzza.jpg?alt=media`
  }
  
  // Buscar en el mapeo: primero nombre completo, luego nombre limpio
  const normalizedName = imageMap[fullNormalizedName] ? fullNormalizedName : normalizeText(cleanName)
  const mappedName = imageMap[fullNormalizedName] || imageMap[normalizeText(cleanName)] || normalizeText(cleanName)
  
  const isBebidaFallback = ['coca_cola_lata', 'coca_cola_lata_zero', 'coca_cola_1.5_litro', 'coca_cola_1.5_litro_zero', 'lipton_lata', 'lipton_botella'].includes(mappedName) || 
                           normalizedName.includes('coca') || normalizedName.includes('sprite') || normalizedName.includes('fanta') || normalizedName.includes('jugo') || normalizedName.includes('bebida') || normalizedName.includes('lata') || normalizedName.includes('botella');
  
  const isAcompFallback = ['canela', 'gauchitos', 'salsa_de_ajo', 'salsa_chimichurri', 'salsa_bbq', 'salsa_pesto'].includes(mappedName) || 
                          normalizedName.includes('salsa') || normalizedName.includes('empanada') || normalizedName.includes('palo') || normalizedName.includes('rollito') || normalizedName.includes('gauchito');
  
  let folder = 'pizzas';
  if (isBebidaFallback) folder = 'bebidas';
  else if (isAcompFallback) folder = 'acompañamientos';

  const hasExtension = /\.(jpg|jpeg|png|webp|svg)$/i.test(mappedName);
  const finalFileName = hasExtension ? mappedName : `${mappedName}.jpg`;
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(folder)}%2F${encodeURIComponent(finalFileName)}?alt=media`;
  return url;
}

/*
// Promos y combos guardados como referencia hasta que se configuren en la BD
const promos = [
  {
    id: 1,
    name: "Promo Duo Especial",
    description: "Elige 2 Pizzas Especiales y un acompañamiento",
    price: 18990,
    originalPrice: 20570,
    image: "/placeholder.svg?height=200&width=200",
    category: "Promos",
  },
  {
    id: 3,
    name: "Mega Promo Especial",
    description: "Elige 3 Pizzas Especiales y 2 acompañamientos",
    price: 28990,
    originalPrice: 33760,
    image: "/placeholder.svg?height=200&width=200",
    category: "Promos",
  },
  {
    id: 4,
    name: "Promo Rollitos Especial",
    description: "Elige 1 Pizza Familiar Especial, agrega unos rollitos de canela y unos palitos de ajo",
    price: 14990,
    originalPrice: 16970,
    image: "/placeholder.svg?height=200&width=200",
    category: "Promos",
  },
  {
    id: 5,
    name: "Promo Duo Clásico",
    description: "Elige 2 Pizzas Clásicas y un acompañamiento",
    price: 15990,
    originalPrice: 18970,
    image: "/placeholder.svg?height=200&width=200",
    category: "Promos",
  },
  {
    id: 6,
    name: "Promo Trio Clásico",
    description: "Elige 3 Pizzas Clásicas",
    price: 18490,
    originalPrice: 21470,
    image: "/placeholder.svg?height=200&width=200",
    category: "Promos",
  },
]

const combos = [
  {
    id: 7,
    name: "Super Combo Border Queso",
    description: "Elige 1 Pizza Border Queso, 1 mix de papas y empanaditas y 1 bebida de 1.5L",
    price: 15990,
    originalPrice: 18970,
    image: "/placeholder.svg?height=200&width=200",
    category: "Combos",
  },
  {
    id: 8,
    name: "Combo Border Queso",
    description: "Elige 1 Pizza Border Queso, agrega Palitos de Ajo o Canela y 1 bebida de 1.5L",
    price: 14490,
    originalPrice: 16970,
    image: "/placeholder.svg?height=200&width=200",
    category: "Combos",
  },
]
*/

export default function PromoSection() {
  const [activeCategory, setActiveCategory] = useState<string | null>("Todas las Pizzas")
  const { addItem, updateQuantity, items } = useCart()
  const [selectedSizes, setSelectedSizes] = useState<{ [key: string]: "familiar" | "mediana" }>({})
  const { loading: configLoading, itemsMenu } = useFirestorePizzaConfig()

  const [promosEnabled, setPromosEnabled] = useState(false)
  const [promos, setPromos] = useState<any[]>([])
  const [ingredients, setIngredients] = useState<any[]>([])
  const [agregadosConfig, setAgregadosConfig] = useState<any>(null)

  useEffect(() => {
    let isMounted = true

    const loadPromos = async () => {
      const now = Date.now()
      if (cachedPromosState && now - cachedPromosState.fetchedAt < PROMOS_CACHE_TTL_MS) {
        setPromosEnabled(cachedPromosState.promosEnabled)
        setPromos(cachedPromosState.promos)
        return
      }

      try {
        const [configSnap, promosSnap] = await Promise.all([
          getDoc(doc(db, "settings", "promos_config")),
          getDocs(collection(db, "promos")),
        ])
        if (!isMounted) return

        const enabled = configSnap.exists() ? Boolean(configSnap.data().promosEnabled) : false
        const fetchedPromos = promosSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
        cachedPromosState = { promosEnabled: enabled, promos: fetchedPromos, fetchedAt: Date.now() }
        setPromosEnabled(enabled)
        setPromos(fetchedPromos)
      } catch (err) {
        console.error("Error al cargar promociones:", err)
      }
    }

    void loadPromos()

    const unsubIng = listenIngredientes((items) => {
      setIngredients(items)
    })

    const unsubAgregados = subscribeAgregadosConfig((config) => {
      setAgregadosConfig(config)
    })

    return () => {
      isMounted = false
      if (typeof unsubAgregados === 'function') unsubAgregados()
      unsubIng()
    }
  }, [])

  // Categories = key (internal) and label (display)
  const categories = [
    { key: "Todas las Pizzas", label: "Todas las Pizzas", icon: "/iconos/de_palermo.svg", iconLabel: "PALERMO" },
    { key: "Pizzas Vegetarianas", label: "🥬 Pizzas Vegetarianas", icon: "/iconos/vegetariana.svg", iconLabel: "VEGETARIANAS" },
    { key: "Pizzas con Carne", label: "🥩 Pizzas con Carne", icon: "/iconos/tradicionales.svg", iconLabel: "TRADICIONALES" },
    { key: "Pizzas del Mar", label: "🐟 Pizzas del Mar", icon: "/iconos/mar.svg", iconLabel: "DEL MAR" },
    { key: "Quiero armar mi pizza", label: "🍕 Armar tu Pizza", href: "/armar-pizza-nueva", icon: "/iconos/armar.svg", iconLabel: "ARMAR PIZZA" },
    ...(promosEnabled ? [{ key: "Promos", label: "🎁 Promos", icon: "/iconos/combos.svg", iconLabel: "PROMOS" }] : []),
    { key: "Acompañamientos", label: "🍟 Acompañamientos", icon: "/iconos/agregados.svg", iconLabel: "AGREGADOS" },
    { key: "Bebidas", label: "🥤 Bebidas", icon: "/iconos/bebidas.svg", iconLabel: "BEBIDAS" },
  ]

  // Leer query param ?category=... y mapear a keys internas
  const searchParams = useSearchParams()
  useEffect(() => {
    const q = searchParams?.get("category")
    if (!q) return

    const map: Record<string, string> = {
      palermo: "Todas las Pizzas",
      vegetarianas: "Pizzas Vegetarianas",
      carne: "Pizzas con Carne",
      delmar: "Pizzas del Mar",
      armar: "Quiero armar mi pizza",
      combos: "Promos",
      promos: "Promos",
      acompanamientos: "Acompañamientos",
      bebidas: "Bebidas",
    }

    const mapped = map[q.toLowerCase()]
    if (mapped) {
      setActiveCategory(mapped)
    }
  }, [searchParams])

  const pizzaCategoryKeys = [
    "Todas las Pizzas",
    "Pizzas Palermo",
    "Pizzas Tradicionales",
    "Pizzas Vegetarianas",
    "Pizzas con Carne",
    "Pizzas del Mar",
  ]

  const mapFirestoreItemToUI = (it: any) => {
    const itemVariants = it.variants || it.variantes
    const familiarPrice = getPizzaFamiliarPrice(it)
    const medianaPrice = getPizzaMedianaPrice(it)
    const isPizzaItem =
      it.clasificacion === "vegetariana" ||
      it.clasificacion === "carnica" ||
      it.clasificacion === "marina" ||
      String(it.categoria || it.category || "").toLowerCase().includes("pizza")
    const mediumPrice = isPizzaItem
      ? (isPizzaMedianaAvailable(it) && medianaPrice > 0 ? medianaPrice : null)
      : (it.precioMediana || it.mediumPrice || null)

    return {
      id: it.id || it.nombre || Math.random(),
      name: it.nombre || it.name || "Item",
      description: it.descripcion || it.description || "",
      price: familiarPrice || (typeof it.precio === 'number' ? it.precio : it.price || 0),
      mediumPrice,
      image: it.image || it.imagen || "/placeholder.svg?height=200&width=200",
      variants: itemVariants,
      category: it.categoria || it.category,
      clasificacion: it.clasificacion,
    }
  }

  const isPromoAvailable = (promo: any) => {
    if (!promo.productos || promo.productos.length === 0) return false

    for (const prod of promo.productos) {
      const matchedItem = itemsMenu.find((i: any) => i.id === prod.productoId)
      if (!matchedItem || matchedItem.activo === false) {
        return false
      }

      const qtyNeeded = prod.cantidad || 1
      const nameLower = (prod.nombre || matchedItem.nombre || "").toLowerCase()
      
      if (prod.categoria === "Pizzas") {
        const recipe = prod.size === "mediana" ? (matchedItem.recetaMediana || matchedItem.receta) : matchedItem.receta
        if (recipe && recipe.length > 0) {
          const avail = isItemAvailable(recipe, ingredientsById, qtyNeeded)
          if (!avail.available) {
            return false
          }
        }
      } else if (nameLower.includes("rollito") || nameLower.includes("canela")) {
        const rollitoStock = agregadosConfig?.rollitosPackStock ?? 0
        if (rollitoStock < qtyNeeded) return false
      } else if (nameLower.includes("gauchito")) {
        if (!agregadosConfig?.gauchitosDisponible) return false
      } else if (prod.categoria === "Bebidas" && agregadosConfig?.bebidasDisponibles) {
        if (nameLower.includes("lipton") && nameLower.includes("botella") && !agregadosConfig.bebidasDisponibles.liptonBotella) return false
        if (nameLower.includes("lipton") && nameLower.includes("lata") && !agregadosConfig.bebidasDisponibles.liptonLata) return false
        if (nameLower.includes("coca") && nameLower.includes("1.5") && nameLower.includes("zero") && !agregadosConfig.bebidasDisponibles.cocaBotellaZero) return false
        if (nameLower.includes("coca") && nameLower.includes("1.5") && !nameLower.includes("zero") && !agregadosConfig.bebidasDisponibles.cocaBotellaTradicional) return false
        if (nameLower.includes("coca") && nameLower.includes("lata") && nameLower.includes("zero") && !agregadosConfig.bebidasDisponibles.cocaLataZero) return false
        if (nameLower.includes("coca") && nameLower.includes("lata") && !nameLower.includes("zero") && !agregadosConfig.bebidasDisponibles.cocaLataTradicional) return false
      } else if (prod.categoria === "Agregados" && nameLower.includes("salsa") && agregadosConfig?.salsasDisponibles) {
        if (nameLower.includes("ajo") && !agregadosConfig.salsasDisponibles.ajo) return false
        if (nameLower.includes("chimichurri") && !agregadosConfig.salsasDisponibles.chimichurri) return false
        if (nameLower.includes("bbq") && !agregadosConfig.salsasDisponibles.bbq) return false
        if (nameLower.includes("pesto") && !agregadosConfig.salsasDisponibles.pesto) return false
      }
    }
    return true
  }

  const getCurrentItems = () => {
    // Si aun esta cargando, retornar array vacio
    if (configLoading || !itemsMenu || itemsMenu.length === 0) {
      return []
    }

    // FILTRAR SOLO ITEMS ACTIVOS (activo !== false)
    const activeItems = itemsMenu.filter((it: any) => it.activo !== false)

    // Nueva categoría: Todas las Pizzas (PALERMO)
    if (activeCategory === "Todas las Pizzas") {
      return activeItems.filter((it: any) => 
        it.clasificacion === "vegetariana" || 
        it.clasificacion === "carnica" || 
        it.clasificacion === "marina"
      ).map(mapFirestoreItemToUI).sort((a, b) => a.name.localeCompare(b.name))
    }

    if (activeCategory === "Pizzas del Mar") {
      return activeItems.filter((it: any) => it.clasificacion === "marina").map(mapFirestoreItemToUI).sort((a, b) => a.name.localeCompare(b.name))
    }
    if (activeCategory === "Pizzas con Carne") {
      return activeItems.filter((it: any) => it.clasificacion === "carnica").map(mapFirestoreItemToUI).sort((a, b) => a.name.localeCompare(b.name))
    }
    if (activeCategory === "Pizzas Vegetarianas") {
      return activeItems.filter((it: any) => it.clasificacion === "vegetariana").map(mapFirestoreItemToUI).sort((a, b) => a.name.localeCompare(b.name))
    }

    // Other categories
    switch (activeCategory) {
      case "Combos":
        return activeItems.filter((it: any) => (it.categoria || it.category || "") === "Combos").map(mapFirestoreItemToUI).sort((a, b) => a.name.localeCompare(b.name))
      case "Promos": {
        const activePromos = promos.filter(p => p.activa && isPromoAvailable(p))
        return activePromos.map(p => ({
          id: p.id,
          name: p.nombre,
          description: p.descripcion || "",
          price: p.precio,
          image: p.imagen || "/placeholder.svg?height=200&width=200",
          category: "Promos",
          isPromo: true,
          productos: p.productos,
          activo: p.activa
        }))
      }
      case "Acompañamientos": {
        return activeItems.filter((it: any) => (it.categoria || it.category || "") === "Acompañamientos").map(mapFirestoreItemToUI).sort((a, b) => a.name.localeCompare(b.name))
      }
      case "Bebidas": {
        const rawBebidas = activeItems.filter((it: any) => (it.categoria || it.category || "").toLowerCase().includes("bebid"))
        const desglosadas: any[] = []
        
        rawBebidas.forEach((it: any) => {
          const variants = it.variants || it.variantes
          const nameLower = (it.nombre || it.name || "").toLowerCase()
          if (variants && variants.length > 0) {
            // Desglosar cada variante como un producto individual
            variants.forEach((v: string) => {
              // Omitir variante Zero si no es Coca Cola (ej. Lipton)
              if (!nameLower.includes("coca") && v === "Zero") {
                return
              }
              
              const suffix = v === "Zero" ? "Zero" : "Tradicional"
              const idSuffix = v === "Zero" ? "mediana" : "familiar"
              
              const mapped = mapFirestoreItemToUI(it)
              
              // Inyectar imágenes correctas específicas para Coca Cola
              let customImage = mapped.image
              if (nameLower.includes("coca cola") || nameLower.includes("coca-cola")) {
                if (v === "Zero") {
                  if (nameLower.includes("lata")) {
                    customImage = "/bebidas/coca_cola_lata_zero.jpg"
                  } else {
                    customImage = "/bebidas/coca_cola_1.5_litro_zero.jpg"
                  }
                } else {
                  if (nameLower.includes("lata")) {
                    customImage = "/bebidas/coca_cola_lata.jpg"
                  } else {
                    customImage = "/bebidas/coca_cola_1.5_litro.jpg"
                  }
                }
              }

              desglosadas.push({
                ...mapped,
                id: `${mapped.id}-${idSuffix}`,
                name: !nameLower.includes("coca") ? mapped.name : `${mapped.name} ${suffix}`,
                image: customImage,
                variants: undefined, // Omitir selector de variantes en la tarjeta
                variant: suffix,
              })
            })
          } else {
            desglosadas.push(mapFirestoreItemToUI(it))
          }
        })
        
        return desglosadas.sort((a, b) => a.name.localeCompare(b.name))
      }
      case "Pizzas Palermo":
        return activeItems
          .filter((it: any) => (it.categoria || it.category || "").toLowerCase().includes("palermo") || (it.categoria || it.category || "").toLowerCase().includes("especial"))
          .map(mapFirestoreItemToUI)
          .sort((a, b) => a.name.localeCompare(b.name))
      case "Pizzas Tradicionales":
        return activeItems
          .filter((it: any) => (it.categoria || it.category || "").toLowerCase().includes("tradicional") || (it.categoria || it.category || "").toLowerCase().includes("clasica"))
          .map(mapFirestoreItemToUI)
          .sort((a, b) => a.name.localeCompare(b.name))
      default:
        return []
    }
  }

  const ingredientsById = (ingredients || []).reduce((acc: any, ing: any) => {
    acc[ing.id] = ing
    return acc
  }, {})

  const currentItems: any[] = getCurrentItems()

  const handleSizeChange = (itemId: string | number, size: "familiar" | "mediana") => {
    setSelectedSizes((prev) => ({
      ...prev,
      [String(itemId)]: size,
    }))
  }

  const handleAddToCart = (item: any) => {
    if (item.isPromo) {
      addItem({
        id: item.id,
        name: item.name,
        price: item.price,
        image: item.image || "/placeholder.svg?height=200&width=200",
        quantity: 1,
        isPromo: true,
        productos: item.productos
      } as any)
      return
    }

    if (pizzaCategoryKeys.includes(activeCategory || "")) {
      const selectedSize = selectedSizes[String(item.id)] || "familiar"
      const finalPrice = selectedSize === "mediana" && item.mediumPrice ? item.mediumPrice : item.price

      addItem({
        id: `${item.id}-${selectedSize}`,
        name: `${formatItemName(item.name)} (${selectedSize === "familiar" ? "Familiar" : "Mediana"})`,
        price: finalPrice,
        image: getImagePath(item.name, item.image),
        quantity: 1,
        size: selectedSize === "familiar" ? "Familiar" : "Mediana",
      })
    } else if (item.variants) {
      // Manejar bebidas con variantes en cualquier categoría
      const selectedVariant = selectedSizes[String(item.id)] || "familiar" // "familiar" = "Tradicional"
      const variantName = selectedVariant === "familiar" ? "Tradicional" : "Zero"

      addItem({
        id: `${item.id}-${selectedVariant}`,
        name: `${formatItemName(item.name)} ${variantName}`,
        price: item.price,
        image: getImagePath(item.name, item.image),
        quantity: 1,
        variant: variantName
      } as any)
    } else {
      addItem({
        id: item.id,
        name: formatItemName(item.name),
        price: item.price,
        image: getImagePath(item.name, item.image),
        quantity: 1,
      })
    }
  }

  const getCartIdForItem = (item: any): string => {
    if (item.isPromo) {
      return String(item.id)
    }
    if (pizzaCategoryKeys.includes(activeCategory || "")) {
      const selectedSize = selectedSizes[String(item.id)] || "familiar"
      return `${item.id}-${selectedSize}`
    }
    if (item.variants) {
      const selectedVariant = selectedSizes[String(item.id)] || "familiar"
      return `${item.id}-${selectedVariant}`
    }
    return String(item.id)
  }

  const getQuantityForItem = (item: any): number => {
    if (!pizzaCategoryKeys.includes(activeCategory || "") && item.variants && !String(item.name || "").toLowerCase().includes("lipton")) {
      const familiarItem = items.find(cartItem => cartItem.id === `${item.id}-familiar`)
      const medianaItem = items.find(cartItem => cartItem.id === `${item.id}-mediana`)
      return (familiarItem?.quantity || 0) + (medianaItem?.quantity || 0)
    }
    const targetId = getCartIdForItem(item)
    const cartItem = items.find(c => c.id === targetId)
    return cartItem?.quantity || 0
  }

  const handleDecrementFromCart = (item: any) => {
    if (!pizzaCategoryKeys.includes(activeCategory || "") && item.variants && !String(item.name || "").toLowerCase().includes("lipton")) {
      const selectedVariant = selectedSizes[String(item.id)] || "familiar"
      const primaryId = `${item.id}-${selectedVariant}`
      const secondaryId = selectedVariant === "familiar" ? `${item.id}-mediana` : `${item.id}-familiar`
      const primaryItem = items.find(c => c.id === primaryId)
      const secondaryItem = items.find(c => c.id === secondaryId)

      if (primaryItem && primaryItem.quantity > 0) {
        updateQuantity(primaryId, primaryItem.quantity - 1)
      } else if (secondaryItem && secondaryItem.quantity > 0) {
        updateQuantity(secondaryId, secondaryItem.quantity - 1)
      }
      return
    }

    const targetId = getCartIdForItem(item)
    const cartItem = items.find(c => c.id === targetId)
    if (cartItem && cartItem.quantity > 0) {
      updateQuantity(targetId, cartItem.quantity - 1)
    }
  }

  const handleCenterCartClick = (item: any) => {
    const qty = getQuantityForItem(item)
    if (qty === 0) {
      if (!(item.variants && !String(item.name || "").toLowerCase().includes("lipton"))) {
        handleAddToCart(item)
      }
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("openCart"))
    }
  }

  const handleCategorySelect = (categoryKey: string) => {
    setActiveCategory(categoryKey)
    requestAnimationFrame(() => {
      scrollToSection("category-products-start")
    })
  }

  return (
    <section id="promo-section" className="py-12 bg-gray-50">
      <div className="container mx-auto px-4">
        {/* Category Tabs */}
        <div className="mb-8 px-4">
          {/* Desktop - Botones en línea (todos en una sola línea) */}
          <div className="hidden md:flex md:flex-nowrap gap-6 justify-center items-end py-8">
            {categories.map((cat) => (
              cat.icon ? (
                cat.href ? (
                  <Link href={cat.href} key={cat.key}>
                    <div className="category-btn-item flex flex-col items-center gap-2.5 cursor-pointer group" data-category={cat.key}>
                      <div className={`category-btn-circle relative rounded-full aspect-square w-24 md:w-28 lg:w-36 xl:w-40 ${
                        activeCategory === cat.key 
                          ? "is-active" 
                          : "opacity-85"
                      }`}>
                        <Image 
                          src={cat.icon} 
                          alt={cat.label.replace(/^[🥬🥩🐟🍕🎁🍟🥤]\s*/, "")} 
                          width={160} 
                          height={160} 
                          className={`category-btn-img w-full h-full object-contain ${
                            activeCategory === cat.key ? "" : "grayscale group-hover:grayscale-0"
                          }`}
                        />
                      </div>
                      <span className={`category-btn-label text-xl md:text-2xl lg:text-3xl font-bold barbershop-text whitespace-nowrap ${
                        activeCategory === cat.key
                          ? "text-pink-600"
                          : "text-gray-600"
                      }`}>
                        {cat.iconLabel}
                      </span>
                    </div>
                  </Link>
                ) : (
                  <div
                    key={cat.key}
                    data-category={cat.key}
                    onClick={() => handleCategorySelect(cat.key)}
                    className="category-btn-item flex flex-col items-center gap-2.5 cursor-pointer group"
                  >
                    <div className={`category-btn-circle relative rounded-full aspect-square w-24 md:w-28 lg:w-36 xl:w-40 ${
                      activeCategory === cat.key 
                        ? "is-active" 
                        : "opacity-85"
                    }`}>
                      <Image 
                        src={cat.icon} 
                        alt={cat.label.replace(/^[🥬🥩🐟🍕🎁🍟🥤]\s*/, "")} 
                        width={160} 
                        height={160} 
                        className={`category-btn-img w-full h-full object-contain ${
                          activeCategory === cat.key ? "" : "grayscale group-hover:grayscale-0"
                        }`}
                      />
                    </div>
                    <span className={`category-btn-label text-xl md:text-2xl lg:text-3xl font-bold barbershop-text whitespace-nowrap ${
                      activeCategory === cat.key
                        ? "text-pink-600"
                        : "text-gray-600"
                    }`}>
                      {cat.iconLabel}
                    </span>
                  </div>
                )
              ) : cat.href ? (
                <Link href={cat.href} key={cat.key}>
                  <Button
                    variant={activeCategory === cat.key ? "default" : "outline"}
                    className={`category-btn-item px-4 lg:px-8 py-3 font-bold rounded-full whitespace-nowrap ${
                      activeCategory === cat.key
                        ? "bg-pink-600 text-white hover:bg-pink-700 shadow-lg"
                        : "border-pink-300 text-pink-600 hover:bg-pink-50 hover:border-pink-400"
                    }`}
                  >
                    {cat.label}
                  </Button>
                </Link>
              ) : (
                <Button
                  key={cat.key}
                  data-category={cat.key}
                  variant={activeCategory === cat.key ? "default" : "outline"}
                  onClick={() => handleCategorySelect(cat.key)}
                  className={`category-btn-item px-4 lg:px-8 py-3 font-bold rounded-full whitespace-nowrap ${
                    activeCategory === cat.key
                      ? "bg-pink-600 text-white hover:bg-pink-700 shadow-lg"
                      : "border-pink-300 text-pink-600 hover:bg-pink-50 hover:border-pink-400"
                  }`}
                >
                  {cat.label}
                </Button>
              )
            ))}

            {/* 'Armar pizza' está incluido en categories; no se necesita botón duplicado */}
          </div>

          {/* Mobile - Grid de botones (ovalados y adaptativos) */}
          <div className="md:hidden grid grid-cols-2 gap-3 px-4">
            {categories.map((cat) => (
              cat.icon ? (
                cat.href ? (
                  <Link href={cat.href} key={cat.key} className="col-span-1">
                    <div className="category-btn-item flex flex-col items-center gap-2 cursor-pointer group" data-category={cat.key}>
                      <div className={`category-btn-circle relative rounded-full aspect-square w-20 sm:w-24 ${
                        activeCategory === cat.key 
                          ? "is-active" 
                          : "opacity-85"
                      }`}>
                        <Image 
                          src={cat.icon} 
                          alt={cat.label.replace(/^[🥬🥩🐟🍕🎁🍟🥤]\s*/, "")} 
                          width={80} 
                          height={80} 
                          className={`category-btn-img w-full h-full object-contain ${
                            activeCategory === cat.key ? "" : "grayscale group-hover:grayscale-0"
                          }`}
                        />
                      </div>
                      <span className={`category-btn-label text-sm sm:text-base font-bold text-center barbershop-text whitespace-nowrap ${
                        activeCategory === cat.key
                          ? "text-pink-600"
                          : "text-gray-600"
                      }`}>
                        {cat.iconLabel}
                      </span>
                    </div>
                  </Link>
                ) : (
                  <div
                    key={cat.key}
                    data-category={cat.key}
                    onClick={() => handleCategorySelect(cat.key)}
                    className="category-btn-item col-span-1 flex flex-col items-center gap-2 cursor-pointer group"
                  >
                    <div className={`category-btn-circle relative rounded-full aspect-square w-20 sm:w-24 ${
                      activeCategory === cat.key 
                        ? "is-active" 
                        : "opacity-85"
                    }`}>
                      <Image 
                        src={cat.icon} 
                        alt={cat.label.replace(/^[🥬🥩🐟🍕🎁🍟🥤]\s*/, "")} 
                        width={80} 
                        height={80} 
                        className={`category-btn-img w-full h-full object-contain ${
                          activeCategory === cat.key ? "" : "grayscale group-hover:grayscale-0"
                        }`}
                      />
                    </div>
                    <span className={`category-btn-label text-sm sm:text-base font-bold text-center barbershop-text whitespace-nowrap ${
                      activeCategory === cat.key
                        ? "text-pink-600"
                        : "text-gray-600"
                    }`}>
                      {cat.iconLabel}
                    </span>
                  </div>
                )
              ) : cat.href ? (
                <Link href={cat.href} key={cat.key} className="col-span-1">
                  <Button
                    variant={activeCategory === cat.key ? "default" : "outline"}
                    className={`category-btn-item px-2 py-3 font-bold rounded-full text-xs leading-tight text-center whitespace-normal break-words ${
                      activeCategory === cat.key
                        ? "bg-pink-600 text-white hover:bg-pink-700 shadow-lg"
                        : "border-pink-300 text-pink-600 hover:bg-pink-50 hover:border-pink-400"
                    }`}
                  >
                    <span className="text-center break-words">{cat.label}</span>
                  </Button>
                </Link>
              ) : (
                <Button
                  key={cat.key}
                  data-category={cat.key}
                  variant={activeCategory === cat.key ? "default" : "outline"}
                  onClick={() => handleCategorySelect(cat.key)}
                  className={`category-btn-item px-2 py-3 font-bold rounded-full text-xs leading-tight text-center whitespace-normal break-words ${
                    activeCategory === cat.key
                      ? "bg-pink-600 text-white hover:bg-pink-700 shadow-lg"
                      : "border-pink-300 text-pink-600 hover:bg-pink-50 hover:border-pink-400"
                  }`}
                >
                  <span className="text-center break-words">{cat.label}</span>
                </Button>
              )
            ))}

            {/* 'Armar pizza' incluido en categories; se omite botón duplicado en móvil */}
          </div>
        </div>

        <h2
          id="category-products-start"
          className="text-3xl md:text-4xl font-bold text-gray-800 mb-12 text-center barbershop-text scroll-mt-24"
        >
          {activeCategory === "Pizzas con Carne" 
            ? "Pizzas con Carne y derivados" 
            : activeCategory === "Pizzas Vegetarianas"
            ? "Pizzas Vegetarianas, No Veganas (contiene lacteos)"
            : activeCategory === "Acompañamientos"
            ? "Agregados"
            : activeCategory}
        </h2>

        {configLoading ? (
          <div className="flex justify-center items-center py-20">
            <div className="text-center">
              <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-pink-600 mx-auto mb-4"></div>
              <p className="text-gray-600">Cargando productos...</p>
            </div>
          </div>
        ) : currentItems.length === 0 ? (
          <div className="flex justify-center items-center py-20">
            <p className="text-gray-600">No hay productos disponibles en esta categoria</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {currentItems.map((item) => {
            // Determine availability if item has receta (from Firestore items may have receta field)
            const recipe = (item.receta) ? item.receta : undefined
            const avail = recipe ? isItemAvailable(recipe, ingredientsById, 1) : { available: true }
            const disabled = !avail.available
            const isItemGauchito = (item.name || '').toLowerCase().includes('gauchito')
            const isGauchitoDisabled = isItemGauchito && agregadosConfig && !agregadosConfig.gauchitosDisponible
            const finalDisabled = disabled || isGauchitoDisabled

            return (
            <Card 
              key={item.id}
              data-product-id={item.id}
              className={`card-enhanced overflow-hidden group ${finalDisabled ? "opacity-60 grayscale" : ""}`}
            >
              <CardContent className="p-0">
                <div className="flex flex-col h-full">
                  <div className="w-full aspect-[4/3] relative flex-shrink-0 overflow-hidden bg-gray-100">
                    <Image
                      src={getImagePath(item.name, item.image)}
                      alt={formatItemName(item.name)}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="eager"
                      quality={75}
                      onError={(e: any) => {
                        if (!e.currentTarget.src.includes("placeholder.svg")) {
                          e.currentTarget.src = "/placeholder.svg"
                        }
                      }}
                    />
                  </div>
                  <div className="flex-1 p-6 bg-white flex flex-col justify-between">
                    <div className="mb-4">
                      <h3 className="font-product-title font-extrabold text-2xl sm:text-[26px] text-gray-900 group-hover:text-pink-600 transition-colors leading-tight tracking-tight mb-2.5">
                        {formatItemName(item.name)}
                      </h3>
                      <div className="w-10 h-1 bg-pink-500 rounded-full mb-3 opacity-85 group-hover:w-16 transition-all duration-300" />
                      {item.description && (
                        <p className="font-product-desc text-[15px] sm:text-base font-medium text-gray-700 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col space-y-3">
                      {/* Mostrar precios para pizzas Palermo y Tradicionales */}
                      {pizzaCategoryKeys.includes(activeCategory || "") && (
                        <div className="bg-gray-100 rounded-lg p-3 border-l-4 border-pink-500">
                          {item.mediumPrice ? (
                            <div className="space-y-1">
                              <div className="flex justify-between items-center">
                                <span className="font-semibold text-gray-800">Familiar</span>
                                <span className="text-lg font-bold text-pink-600">${(item.price ?? 0).toLocaleString()}</span>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="font-semibold text-gray-800">Mediana</span>
                                <span className="text-lg font-bold text-pink-600">
                                  ${(item.mediumPrice ?? 0).toLocaleString()}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="flex justify-between items-center">
                              <span className="font-semibold text-gray-800">Familiar</span>
                              <span className="text-lg font-bold text-pink-600">${(item.price ?? 0).toLocaleString()}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Selector de tamaño para pizzas Palermo y Tradicionales */}
                      {pizzaCategoryKeys.includes(activeCategory || "") &&
                        item.mediumPrice && (
                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleSizeChange(item.id, "familiar")}
                              className={`flex-1 px-3 py-2 text-xs rounded-lg font-medium transition-colors ${
                              (selectedSizes[String(item.id)] || "familiar") === "familiar"
                                  ? "bg-pink-600 text-white shadow-md"
                                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                              }`}
                            >
                              Familiar
                            </button>
                            <button
                              onClick={() => handleSizeChange(item.id, "mediana")}
                              className={`flex-1 px-3 py-2 text-xs rounded-lg font-medium transition-colors ${
                              selectedSizes[String(item.id)] === "mediana"
                                  ? "bg-pink-600 text-white shadow-md"
                                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                              }`}
                            >
                              Mediana
                            </button>
                          </div>
                        )}

                      {/* Selector de variantes para bebidas y acompañamientos (excluyendo Lipton) */}
                      {(activeCategory === "Acompañamientos" || (activeCategory === "Bebidas" && !String(item.name || "").toLowerCase().includes("lipton"))) && item.variants && (
                        <div className="flex space-x-2">
                          <button
                            onClick={() => {
                              // Agregar directamente al carrito
                              addItem({
                                id: `${item.id}-familiar`,
                                name: `${formatItemName(item.name)} Tradicional`,
                                price: item.price,
                                image: getImagePath(item.name, item.image),
                                quantity: 1,
                                variant: "Tradicional"
                              } as any)
                            }}
                            className={`flex-1 px-3 py-2 text-xs rounded-lg font-medium transition-colors relative ${
                              (selectedSizes[String(item.id)] || "familiar") === "familiar"
                                ? "bg-pink-600 text-white shadow-md"
                                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                            }`}
                          >
                            Tradicional
                            {(() => {
                              const cartItem = items.find(cartItem => cartItem.id === `${item.id}-familiar`)
                              const quantity = cartItem?.quantity || 0
                              return quantity > 0 ? (
                                <span className={`absolute -top-2 -right-2 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
                                  (selectedSizes[String(item.id)] || "familiar") === "familiar" 
                                    ? "bg-white text-pink-600" 
                                    : "bg-pink-600 text-white"
                                }`}>
                                  {quantity}
                                </span>
                              ) : null
                            })()}
                          </button>
                          <button
                            onClick={() => {
                              // Agregar directamente al carrito
                              addItem({
                                id: `${item.id}-mediana`,
                                name: `${formatItemName(item.name)} Zero`,
                                price: item.price,
                                image: getImagePath(item.name, item.image),
                                quantity: 1,
                                variant: "Zero"
                              } as any)
                            }}
                            className={`flex-1 px-3 py-2 text-xs rounded-lg font-medium transition-colors relative ${
                              selectedSizes[String(item.id)] === "mediana"
                                ? "bg-pink-600 text-white shadow-md"
                                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                            }`}
                          >
                            Zero
                            {(() => {
                              const cartItem = items.find(cartItem => cartItem.id === `${item.id}-mediana`)
                              const quantity = cartItem?.quantity || 0
                              return quantity > 0 ? (
                                <span className={`absolute -top-2 -right-2 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
                                  selectedSizes[String(item.id)] === "mediana" 
                                    ? "bg-white text-pink-600" 
                                    : "bg-pink-600 text-white"
                                }`}>
                                  {quantity}
                                </span>
                              ) : null
                            })()}
                          </button>
                        </div>
                      )}

                      {/* Precio y botón para otras categorías */}
                      <div className="flex items-center justify-between">
                        {!pizzaCategoryKeys.includes(activeCategory || "") ? (
                          <>
                            <div className="flex flex-col">
                              <span className="text-2xl font-bold text-pink-600">${(item.price ?? 0).toLocaleString()}</span>
                              {item.originalPrice && (
                                <span className="text-sm line-through text-gray-400">
                                  ${(item.originalPrice ?? 0).toLocaleString()}
                                </span>
                              )}
                            </div>
                            {finalDisabled ? (
                              <div className="text-sm text-gray-500 font-semibold">No disponible</div>
                            ) : (
                              <div className="inline-flex items-center bg-pink-600 text-white rounded-full overflow-hidden shadow-md hover:shadow-lg transition-all h-10 p-1 gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item)}
                                  className="w-8 h-8 !min-w-0 !min-h-0 rounded-full flex items-center justify-center hover:bg-pink-700 active:bg-pink-700 active:scale-90 transition-all focus:outline-none"
                                  title="Sumar unidad"
                                  aria-label="Sumar unidad"
                                >
                                  <Plus className="w-4 h-4 stroke-[2.5]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCenterCartClick(item)}
                                  className="px-2.5 h-8 !min-w-0 !min-h-0 rounded-full flex items-center justify-center gap-1.5 hover:bg-pink-700 active:bg-pink-700 active:scale-95 transition-all border-x border-pink-500/60 focus:outline-none"
                                  title="Ver carrito y continuar al pago"
                                  aria-label="Ver carrito y continuar al pago"
                                >
                                  {(() => {
                                    const quantity = getQuantityForItem(item)
                                    return quantity > 0 ? (
                                      <span className="font-bold text-sm">{quantity}</span>
                                    ) : null
                                  })()}
                                  <ShoppingCart className="w-5 h-5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDecrementFromCart(item)}
                                  disabled={getQuantityForItem(item) === 0}
                                  className="w-8 h-8 !min-w-0 !min-h-0 rounded-full flex items-center justify-center hover:bg-pink-700 active:bg-pink-700 active:scale-90 transition-all disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100 focus:outline-none"
                                  title="Restar unidad"
                                  aria-label="Restar unidad"
                                >
                                  <Minus className="w-4 h-4 stroke-[2.5]" />
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          finalDisabled ? (
                            <div className="text-sm text-gray-500 font-semibold ml-auto">No disponible</div>
                          ) : (
                            <div className="inline-flex items-center bg-pink-600 text-white rounded-full overflow-hidden shadow-md hover:shadow-lg transition-all ml-auto h-10 p-1 gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleAddToCart(item)}
                                className="w-8 h-8 !min-w-0 !min-h-0 rounded-full flex items-center justify-center hover:bg-pink-700 active:bg-pink-700 active:scale-90 transition-all focus:outline-none"
                                title="Sumar unidad"
                                aria-label="Sumar unidad"
                              >
                                <Plus className="w-4 h-4 stroke-[2.5]" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCenterCartClick(item)}
                                className="px-2.5 h-8 !min-w-0 !min-h-0 rounded-full flex items-center justify-center gap-1.5 hover:bg-pink-700 active:bg-pink-700 active:scale-95 transition-all border-x border-pink-500/60 focus:outline-none"
                                title="Ver carrito y continuar al pago"
                                aria-label="Ver carrito y continuar al pago"
                              >
                                {(() => {
                                  const quantity = getQuantityForItem(item)
                                  return quantity > 0 ? (
                                    <span className="font-bold text-sm">{quantity}</span>
                                  ) : null
                                })()}
                                <ShoppingCart className="w-5 h-5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDecrementFromCart(item)}
                                disabled={getQuantityForItem(item) === 0}
                                className="w-8 h-8 !min-w-0 !min-h-0 rounded-full flex items-center justify-center hover:bg-pink-700 active:bg-pink-700 active:scale-90 transition-all disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100 focus:outline-none"
                                title="Restar unidad"
                                aria-label="Restar unidad"
                              >
                                <Minus className="w-4 h-4 stroke-[2.5]" />
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )})}
          </div>
        )}
      </div>
    </section>
  )
}
