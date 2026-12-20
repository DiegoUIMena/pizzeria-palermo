"use client";

import { useState, useEffect } from 'react';
import { ChevronDown, PlusCircle, SlidersHorizontal } from 'lucide-react';
import { PizzaConfig } from '../PizzaBuilderWizard';
import { DuoInfoModal } from '../DuoInfoModal';
import { IngredientChip } from '../cards/IngredientChip';
import { PizzaVarietyCard } from '../cards/PizzaVarietyCard';
import { usePizzaBuilderData } from '../../hooks/usePizzaBuilderData';
import { useCart } from '@/app/context/CartContext';
import { useRouter } from 'next/navigation';
import {
  MAX_INGREDIENT_PORTIONS,
  getIngredientCount,
  incrementIngredient,
  decrementIngredient,
} from '@/lib/ingredient-portions';

// Mapeo de nombres de pizzas a archivos de imagen (igual que en PizzaBuilderWizard)
const imageMap: Record<string, string> = {
  'chilena': 'chilena',
  'bariloche': 'bariloche',
  'buenos aires': 'buenos aires',
  'cuyana': 'cuyana',
  '4 estaciones': '4 estaciones',
  'sevillana': 'sevillana',
  'amalfitana': 'amalfitana',
  'del pibe': 'del-pibe.jpg',
  'napolitana': 'napolitana',
  'palermo': 'palermo',
  'capresse': 'capresse',
  'margarita': 'margarita',
  'hawaiana': 'hawaiana',
  'vegetariana': 'vegetariana',
  'porteña': 'porteña',
  'fugazzeta': 'fugazzeta',
  'calabresa': 'calabresa',
  'pepperoni': 'pepperoni',
  'champiñones': 'champiñones',
  'cuatro quesos': 'cuatro-quesos',
  'española': 'española',
  'francesa': 'francesa',
  'italiana': 'italiana',
  'mexicana': 'mexicana',
  'rúcula': 'rucula',
  'atún': 'atun',
  'mariscos': 'mariscos',
  'anchoas': 'anchoas',
  'salmón': 'salmon'
};

// Función auxiliar para obtener la ruta de la imagen correcta
function getPizzaImagePath(imagePath?: string, pizzaName?: string): string {
  if (imagePath && imagePath.includes('firebasestorage.googleapis.com')) {
    return imagePath;
  }
  
  if (imagePath && 
      imagePath !== '/placeholder.svg' && 
      !imagePath.includes('placeholder') &&
      !imagePath.startsWith('http')) {
    
    if (imagePath.startsWith('/iconos/')) return imagePath;
    const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.appspot.com';
    const parts = imagePath.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const folder = parts[0]; 
      const fileName = parts.slice(1).join('/');
      return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(folder)}%2F${encodeURIComponent(fileName)}?alt=media`;
    }
  }
  
  if (pizzaName) {
    const cleanName = pizzaName.toLowerCase().trim();
    const mappedName = imageMap[cleanName] || cleanName;
    const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.appspot.com';
    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/pizzas%2F${encodeURIComponent(mappedName + '.jpg')}?alt=media`;
  }
  
  return "/pizzas/palermo.jpg";
}

function normalizeMenuName(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

interface DuoBuilderProps {
  config: PizzaConfig;
  onUpdate: (updates: Partial<PizzaConfig>) => void;
  onBack: () => void;
  half: 1 | 2;
  onNext?: () => void;
}

export function DuoBuilder({ config, onUpdate, onBack, half, onNext }: DuoBuilderProps) {
  const activeHalf = half;
  const [showExtras, setShowExtras] = useState(false);
  const [showHalfAdjustments, setShowHalfAdjustments] = useState(false);

  // Al cambiar de mitad, volver a colapsar los adicionales y ajustes por defecto
  useEffect(() => {
    setShowExtras(false);
    setShowHalfAdjustments(false);
  }, [activeHalf]);
  const {
    loading,
    pizzasParaDuo,
    ingredientesSimples,
    ingredientesPremium,
    getPreciosSegunTamano,
    getIngredientPrice,
    getIngredientDisplayName,
  } = usePizzaBuilderData();
  const { addItem } = useCart();
  const router = useRouter();

  // Obtener precios según el tamaño
  const tamano = (config.size || 'mediana') as 'mediana' | 'familiar';
  const precios = getPreciosSegunTamano(tamano);
  const simplePrice = precios.simple;
  const premiumPrice = precios.premium;

  // Filtrar variedades disponibles según tamaño (ej. Gaucha solo en Familiar)
  const variedadesDisponibles = tamano === 'mediana'
    ? pizzasParaDuo.filter((v) => v.disponibleMediana !== false)
    : pizzasParaDuo;

  // Inicializar mitades si no existen
  if (!config.half1) {
    onUpdate({
      half1: {
        baseType: 'menu',
        variety: null,
        simpleIngredients: [],
        premiumIngredients: [],
      },
    });
  }
  if (!config.half2) {
    onUpdate({
      half2: {
        baseType: 'menu',
        variety: null,
        simpleIngredients: [],
        premiumIngredients: [],
      },
    });
  }

  const updateHalf = (half: 1 | 2, updates: any) => {
    const key = half === 1 ? 'half1' : 'half2';
    onUpdate({
      [key]: {
        ...(config[key] || {
          baseType: 'menu',
          variety: null,
          simpleIngredients: [],
          premiumIngredients: [],
        }),
        ...updates,
      },
    });
  };

  const currentHalf = activeHalf === 1 ? config.half1 : config.half2;

  const addIngredient = (ingredient: string, type: 'simple' | 'premium') => {
    if (!currentHalf) return;

    const key = type === 'simple' ? 'simpleIngredients' : 'premiumIngredients';
    const updated = incrementIngredient(currentHalf[key], ingredient, MAX_INGREDIENT_PORTIONS);
    updateHalf(activeHalf, { [key]: updated });
  };

  const removeIngredient = (ingredient: string, type: 'simple' | 'premium') => {
    if (!currentHalf) return;

    const key = type === 'simple' ? 'simpleIngredients' : 'premiumIngredients';
    const updated = decrementIngredient(currentHalf[key], ingredient);
    updateHalf(activeHalf, { [key]: updated });
  };

  // Calcular precio de una mitad
  const calculateHalfPrice = (half: any) => {
    if (!half) return 0;
    let halfTotal = 0;

    if (half.baseType === 'custom') {
      halfTotal = precios.baseCustom;
    } else if (half.variety) {
      const targetName = normalizeMenuName(half.variety);
      const pizzaEncontrada = pizzasParaDuo.find(p => normalizeMenuName(p.nombre) === targetName);
      if (pizzaEncontrada) {
        halfTotal = tamano === 'mediana' ? pizzaEncontrada.precioMediana : pizzaEncontrada.precio;
      } else {
        halfTotal = precios.baseMenu;
      }
    }

    (half.simpleIngredients || []).forEach((ing: string) => {
      halfTotal += getIngredientPrice(ing, tamano, false);
    });
    (half.premiumIngredients || []).forEach((ing: string) => {
      halfTotal += getIngredientPrice(ing, tamano, true);
    });
    return halfTotal;
  };

  const [missingVarietyHalf, setMissingVarietyHalf] = useState<1 | 2 | null>(null);

  const handleNextStep = () => {
    if (half === 1 && config.half1?.baseType === 'menu' && !config.half1?.variety) {
      setMissingVarietyHalf(1);
      return;
    }
    if (half === 2 && config.half2?.baseType === 'menu' && !config.half2?.variety) {
      setMissingVarietyHalf(2);
      return;
    }
    if (onNext) onNext();
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  };

  const handleComplete = () => {
    // Validar que ambas mitades estén configuradas
    if (config.half1?.baseType === 'menu' && !config.half1?.variety) {
      setMissingVarietyHalf(1);
      return;
    }
    if (config.half2?.baseType === 'menu' && !config.half2?.variety) {
      setMissingVarietyHalf(2);
      return;
    }

    try {
      // Calcular precio (el mayor de las dos mitades)
      const price1 = calculateHalfPrice(config.half1);
      const price2 = calculateHalfPrice(config.half2);
      const price = Math.max(price1, price2);

      // Generar nombre de la pizza DUO
      const mitad1Name = config.half1?.variety || 'Personalizada';
      const mitad2Name = config.half2?.variety || 'Personalizada';
      const name = `Pizza DUO: ${mitad1Name} / ${mitad2Name}`;

      // Combinar ingredientes de ambas mitades para el carrito
      const allSimpleIngredients = [
        ...(config.half1?.simpleIngredients || []),
        ...(config.half2?.simpleIngredients || []),
      ];
      const allPremiumIngredients = [
        ...(config.half1?.premiumIngredients || []),
        ...(config.half2?.premiumIngredients || []),
      ];

      // Determinar imagen (usar la de la primera mitad si es del menú)
      const duoImage = (() => {
        
        // Intentar obtener imagen de la primera mitad si es del menú
        if (config.half1?.baseType === 'menu' && config.half1?.variety) {
          const pizza1 = pizzasParaDuo.find(p => p.nombre === config.half1?.variety);
          
          if (pizza1 && pizza1.imagen) {
            const finalPath = getPizzaImagePath(pizza1.imagen, pizza1.nombre);
            return finalPath;
          } else if (pizza1) {
            const finalPath = getPizzaImagePath(undefined, pizza1.nombre);
            return finalPath;
          }
        }
        
        // Si la primera no tiene, intentar con la segunda
        if (config.half2?.baseType === 'menu' && config.half2?.variety) {
          const pizza2 = pizzasParaDuo.find(p => p.nombre === config.half2?.variety);
          
          if (pizza2 && pizza2.imagen) {
            const finalPath = getPizzaImagePath(pizza2.imagen, pizza2.nombre);
            return finalPath;
          } else if (pizza2) {
            const finalPath = getPizzaImagePath(undefined, pizza2.nombre);
            return finalPath;
          }
        }
        
        // Si ambas son personalizadas, usar la pizza Palermo como imagen ilustrativa
        const genericPath = "/pizzas/palermo.jpg";
        return genericPath;
      })();

      // Agregar al carrito
      const duoPizzaType: 'duo' = 'duo';
      const cartItem = {
        id: `pizza-duo-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name,
        price,
        image: duoImage,
        quantity: 1,
        size: (config.size || 'mediana') as string,
        pizzaType: duoPizzaType,
        pizza1: mitad1Name,
        pizza2: mitad2Name,
        half1: config.half1,
        half2: config.half2,
        ingredients: allSimpleIngredients,
        premiumIngredients: allPremiumIngredients,
        extraSimple: [],
        extraPremium: [],
      };
      
      addItem(cartItem);

      // Redirigir a la página principal
      router.push('/');
    } catch (error) {
      console.error('Error al agregar Pizza DUO al carrito:', error);
      alert('Hubo un error al agregar la pizza al carrito. Por favor intenta de nuevo.');
    }
  };

  if (!currentHalf) return null;

  return (
    <div className="space-y-6">
      {/* Título */}
      <div className="text-center">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          Configura tu Pizza DUO
        </h2>
        <p className="text-gray-600">
          Elige los sabores para cada mitad de forma independiente
        </p>
      </div>

      {/* Selector de mitad activa (solo visual) */}
      <style jsx>{`
        @keyframes fuchsiaHalfPulse {
          0%, 100% {
            box-shadow: 0 0 0 0 rgba(236, 72, 153, 0.55), 0 4px 12px rgba(236, 72, 153, 0.25);
          }
          50% {
            box-shadow: 0 0 0 6px rgba(236, 72, 153, 0), 0 4px 18px rgba(236, 72, 153, 0.45);
          }
        }
        .duo-half-pulse {
          animation: fuchsiaHalfPulse 1.8s ease-in-out infinite;
        }
      `}</style>
      <div className="flex gap-3 bg-gray-100 p-2 rounded-xl">
        <div
          className={`
            flex-1 py-3 px-4 rounded-lg font-bold text-center transition-all
            ${
              activeHalf === 1
                ? 'bg-pink-600 text-white border-2 border-pink-500 duo-half-pulse'
                : 'text-gray-400 opacity-60'
            }
          `}
        >
          Mitad 1
        </div>
        <div
          className={`
            flex-1 py-3 px-4 rounded-lg font-bold text-center transition-all
            ${
              activeHalf === 2
                ? 'bg-pink-600 text-white border-2 border-pink-500 duo-half-pulse'
                : 'text-gray-400 opacity-60'
            }
          `}
        >
          Mitad 2
        </div>
      </div>

      {/* Configuración de la mitad activa */}
      <div className="bg-gray-50 rounded-2xl p-6 border-2 border-gray-200">
        {/* Tipo de base */}
        <div className="mb-6">
          <h3 className="font-bold text-gray-900 mb-3">Punto de partida</h3>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => updateHalf(activeHalf, { baseType: 'menu', variety: null })}
              className={`
                p-4 rounded-lg border-2 transition-all
                ${
                  currentHalf.baseType === 'menu'
                    ? 'border-pink-500 bg-pink-50'
                    : 'border-gray-300 bg-white hover:border-pink-300'
                }
              `}
            >
              <span className="block text-2xl mb-1">📋</span>
              <span className="font-semibold text-sm">Del Menú</span>
            </button>
            <button
              onClick={() => updateHalf(activeHalf, { baseType: 'custom', variety: null })}
              className={`
                p-4 rounded-lg border-2 transition-all
                ${
                  currentHalf.baseType === 'custom'
                    ? 'border-pink-500 bg-pink-50'
                    : 'border-gray-300 bg-white hover:border-pink-300'
                }
              `}
            >
              <span className="block text-2xl mb-1">⭐</span>
              <span className="font-semibold text-sm">Personalizada</span>
            </button>
          </div>
        </div>

        {/* Selección de variedad (solo si baseType === 'menu') */}
        {currentHalf?.baseType === 'menu' && (
          <div className="mb-6">
            <h3 className="font-bold text-gray-900 mb-3">Selecciona la variedad</h3>
            {loading ? (
              <div className="text-center py-4">
                <p className="text-sm text-gray-600">Cargando variedades...</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {variedadesDisponibles.map((variety) => (
                  <PizzaVarietyCard
                    key={variety.id}
                    id={variety.id}
                    name={variety.nombre}
                    image={getPizzaImagePath(variety.imagen, variety.nombre)}
                    compact
                    selected={currentHalf.variety === variety.nombre}
                    onClick={() => updateHalf(activeHalf, { variety: variety.nombre })}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Selección de ingredientes */}
        {(() => {
          const isMenuBase = currentHalf?.baseType === 'menu';
          const totalExtrasSelected =
            (currentHalf?.simpleIngredients?.length || 0) +
            (currentHalf?.premiumIngredients?.length || 0);
          const isExpanded = !isMenuBase || showExtras;

          return (
            <div className="mb-6">
              {isMenuBase ? (
                <button
                  type="button"
                  onClick={() => setShowExtras((prev) => !prev)}
                  aria-expanded={showExtras}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border-2 transition-all duration-200 text-left shadow-xs ${
                    showExtras
                      ? 'border-pink-500 bg-pink-50/90 text-pink-900'
                      : 'border-pink-300 bg-gradient-to-r from-pink-50 to-fuchsia-50 hover:border-pink-500 hover:shadow-sm text-gray-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlusCircle className="w-5 h-5 text-pink-600 shrink-0" />
                    <div className="min-w-0">
                      <span className="block font-bold text-sm sm:text-base text-gray-900 leading-tight">
                        También puedes agregarle adicionales
                      </span>
                      <span className="block text-xs text-gray-600 mt-0.5">
                        {showExtras
                          ? 'Toca para ocultar los ingredientes simples y premium'
                          : 'Toca aquí para ver ingredientes simples y premium'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {totalExtrasSelected > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-pink-600 text-white">
                        {totalExtrasSelected} {totalExtrasSelected === 1 ? 'extra' : 'extras'}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-5 h-5 text-pink-600 transition-transform duration-300 ${
                        showExtras ? 'rotate-180' : 'rotate-0'
                      }`}
                    />
                  </div>
                </button>
              ) : (
                <h3 className="font-bold text-gray-900 mb-3">Ingredientes adicionales</h3>
              )}

              <div
                className={`grid transition-all duration-300 ease-in-out ${
                  isExpanded
                    ? 'grid-rows-[1fr] opacity-100 mt-4'
                    : 'grid-rows-[0fr] opacity-0 mt-0'
                }`}
              >
                <div className="overflow-hidden">
                  {loading ? (
                    <p className="text-sm text-gray-600">Cargando ingredientes...</p>
                  ) : (
                    <>
                      {/* Simples */}
                      {ingredientesSimples.length > 0 && (
                        <div className="mb-7">
                          <div className="flex items-center justify-between border-b border-gray-200 pb-2.5 mb-4">
                            <h4 className="text-lg sm:text-xl font-extrabold text-gray-900">
                              🥬 Ingredientes Simples
                            </h4>
                            <span className="text-xs sm:text-sm font-bold text-green-700 bg-green-50 border border-green-200 px-3 py-1 rounded-full">
                              ${simplePrice.toLocaleString('es-CL')} c/u
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                            {ingredientesSimples.map((ing) => {
                              const qty = getIngredientCount(currentHalf?.simpleIngredients, ing.nombre);
                              return (
                                <IngredientChip
                                  key={ing.id}
                                  name={getIngredientDisplayName(ing, tamano)}
                                  rawName={ing.nombre}
                                  price={simplePrice}
                                  type="simple"
                                  selected={qty > 0}
                                  quantity={qty}
                                  maxQuantity={MAX_INGREDIENT_PORTIONS}
                                  onIncrement={() => addIngredient(ing.nombre, 'simple')}
                                  onDecrement={() => removeIngredient(ing.nombre, 'simple')}
                                />
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Premium */}
                      {ingredientesPremium.length > 0 && (
                        <div className="pt-2">
                          <div className="flex items-center justify-between border-b border-gray-200 pb-2.5 mb-4">
                            <h4 className="text-lg sm:text-xl font-extrabold text-gray-900">
                              ✨ Ingredientes Premium
                            </h4>
                            <span className="text-xs sm:text-sm font-bold text-purple-700 bg-purple-50 border border-purple-200 px-3 py-1 rounded-full">
                              ${premiumPrice.toLocaleString('es-CL')} c/u
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                            {ingredientesPremium.map((ing) => {
                              const qty = getIngredientCount(currentHalf?.premiumIngredients, ing.nombre);
                              return (
                                <IngredientChip
                                  key={ing.id}
                                  name={getIngredientDisplayName(ing, tamano, true)}
                                  rawName={ing.nombre}
                                  price={premiumPrice}
                                  type="premium"
                                  selected={qty > 0}
                                  quantity={qty}
                                  maxQuantity={MAX_INGREDIENT_PORTIONS}
                                  onIncrement={() => addIngredient(ing.nombre, 'premium')}
                                  onDecrement={() => removeIngredient(ing.nombre, 'premium')}
                                />
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Ajustes especiales individuales para la mitad activa */}
      {(() => {
        const halfKey = activeHalf === 1 ? 'half1' : 'half2';
        const currentHalf = config[halfKey] || {
          baseType: 'menu' as const,
          variety: null,
          simpleIngredients: [] as string[],
          premiumIngredients: [] as string[],
        };
        const halfAdjCount =
          (currentHalf.sinOregano ? 1 : 0) +
          (currentHalf.sinQueso ? 1 : 0) +
          (currentHalf.sinSalsaTomate ? 1 : 0);

        const toggleHalfAdjustment = (field: 'sinOregano' | 'sinQueso' | 'sinSalsaTomate') => {
          const nextHalf = {
            ...currentHalf,
            [field]: !currentHalf[field],
          };
          const otherHalf = config[activeHalf === 1 ? 'half2' : 'half1'];
          const anyHalfHasAdj = Boolean(
            nextHalf.sinOregano ||
            nextHalf.sinQueso ||
            nextHalf.sinSalsaTomate ||
            otherHalf?.sinOregano ||
            otherHalf?.sinQueso ||
            otherHalf?.sinSalsaTomate
          );
          onUpdate({
            [halfKey]: nextHalf,
            ...(anyHalfHasAdj
              ? {
                  customizations: {
                    sinOregano: false,
                    sinQueso: false,
                    sinSalsaTomate: false,
                  },
                }
              : {}),
          });
        };

        return (
          <div className="mb-6">
            <button
              type="button"
              onClick={() => setShowHalfAdjustments((prev) => !prev)}
              aria-expanded={showHalfAdjustments}
              className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border-2 transition-all duration-200 text-left shadow-xs ${
                showHalfAdjustments
                  ? 'border-pink-500 bg-pink-50/90 text-pink-900'
                  : 'border-pink-300 bg-gradient-to-r from-pink-50 to-fuchsia-50 hover:border-pink-500 hover:shadow-sm text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal className="w-5 h-5 text-pink-600 shrink-0" />
                <div className="min-w-0">
                  <span className="block font-bold text-sm sm:text-base text-gray-900 leading-tight">
                    Ajustes especiales — Mitad {activeHalf} (Sin orégano, sin queso, sin salsa)
                  </span>
                  <span className="block text-xs text-gray-600 mt-0.5">
                    {showHalfAdjustments
                      ? `Toca para ocultar los ajustes de la Mitad ${activeHalf}`
                      : `Opcional: quita ingredientes base solo en la Mitad ${activeHalf}`}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {halfAdjCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-pink-600 text-white">
                    {halfAdjCount} {halfAdjCount === 1 ? 'activo' : 'activos'}
                  </span>
                )}
                <ChevronDown
                  className={`w-5 h-5 text-pink-600 transition-transform duration-300 ${
                    showHalfAdjustments ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </div>
            </button>

            <div
              className={`grid transition-all duration-300 ease-in-out ${
                showHalfAdjustments
                  ? 'grid-rows-[1fr] opacity-100 mt-3'
                  : 'grid-rows-[0fr] opacity-0 mt-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  {[
                    { key: 'sinOregano' as const, label: 'Sin orégano', icon: '🌿' },
                    { key: 'sinQueso' as const, label: 'Sin queso', icon: '🧀' },
                    { key: 'sinSalsaTomate' as const, label: 'Sin salsa de tomate', icon: '🍅' },
                  ].map((opt) => {
                    const active = Boolean(currentHalf[opt.key]);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleHalfAdjustment(opt.key)}
                        className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border-2 text-left transition-all ${
                          active
                            ? 'border-pink-500 bg-pink-50 text-pink-900 font-bold shadow-xs'
                            : 'border-gray-200 bg-white text-gray-800 hover:border-pink-300'
                        }`}
                      >
                        <span className="flex items-center gap-2 text-sm">
                          <span aria-hidden="true">{opt.icon}</span>
                          <span>{opt.label}</span>
                        </span>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
                            active ? 'bg-pink-600 text-white' : 'border border-gray-300 text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Botones */}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-between items-center gap-3 pt-6 border-t">
        <button
          onClick={onBack}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 text-gray-600 hover:text-gray-900 font-medium transition-colors"
        >
          ← Volver
        </button>
        <button
          onClick={handleNextStep}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-gradient-to-r from-pink-500 to-pink-600 hover:from-pink-600 hover:to-pink-700 text-white font-bold rounded-xl shadow-lg hover:shadow-xl transition-all transform hover:scale-105"
        >
          {half === 1 ? 'Siguiente Mitad (Mitad 2) →' : 'Siguiente →'}
        </button>
      </div>

      <DuoInfoModal
        open={missingVarietyHalf !== null}
        halfNumber={missingVarietyHalf}
        onClose={() => setMissingVarietyHalf(null)}
      />
    </div>
  );
}
