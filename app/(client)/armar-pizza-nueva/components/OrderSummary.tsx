"use client";

import { PizzaConfig } from './PizzaBuilderWizard';
import { useEffect, useMemo, useState } from 'react';
import { usePizzaBuilderData } from '../hooks/usePizzaBuilderData';
import { functions } from '@/lib/firebase';
import { httpsCallable } from 'firebase/functions';
import { groupIngredientsWithCount, formatIngredientWithCount } from '@/lib/ingredient-portions';

function normalizeMenuName(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function groupIdsWithQuantity(ids?: string[]): Array<[string, number]> {
  if (!ids || ids.length === 0) return [];
  const counts = new Map<string, number>();
  ids.forEach((id) => {
    counts.set(id, (counts.get(id) || 0) + 1);
  });
  return Array.from(counts.entries());
}

interface OrderSummaryProps {
  config: PizzaConfig;
  onAddToCart?: () => void;
}

export function OrderSummary({ config, onAddToCart }: OrderSummaryProps) {
  const { getPreciosSegunTamano, getIngredientPrice, pizzasParaNormal, pizzasParaDuo, salsas, bebidas, otrosExtras } = usePizzaBuilderData();
  const [serverPrice, setServerPrice] = useState<number | null>(null);
  const [isServerPriceLoading, setIsServerPriceLoading] = useState(false);
  const [serverPriceError, setServerPriceError] = useState<string | null>(null);

  // Función para calcular el precio
  const localPrice = useMemo(() => {
    let total = 0;

    if (!config.size) return 0;

    const tamano = config.size as 'mediana' | 'familiar';
    const precios = getPreciosSegunTamano(tamano);

    if (config.type === 'normal') {
      // Precio base según tipo
      if (config.baseType === 'custom') {
        total = precios.baseCustom;
      } else if (config.variety) {
        // Buscar el precio real de la variedad
        const targetName = normalizeMenuName(config.variety);
        const pizzaEncontrada = pizzasParaNormal.find((p) => normalizeMenuName(p.nombre) === targetName);
        
        if (pizzaEncontrada) {
          total = tamano === 'mediana' 
            ? pizzaEncontrada.precioMediana 
            : pizzaEncontrada.precio;
        } else {
          // Fallback al precio base del menú
          total = precios.baseMenu;
        }
      }

      // Agregar ingredientes simples
      config.simpleIngredients.forEach(ing => {
        total += getIngredientPrice(ing, tamano, false);
      });

      // Agregar ingredientes premium
      config.premiumIngredients.forEach(ing => {
        total += getIngredientPrice(ing, tamano, true);
      });
    } else if (config.type === 'duo' && config.half1 && config.half2) {
      // Calcular precio de cada mitad
      const calculateHalfPrice = (half: any) => {
        let halfTotal = 0;
        if (half.baseType === 'custom') {
          halfTotal = precios.baseCustom;
        } else if (half.variety) {
          // Buscar el precio real de la variedad
          const targetName = normalizeMenuName(half.variety);
          const pizzaEncontrada = pizzasParaDuo.find((p) => normalizeMenuName(p.nombre) === targetName);
          if (pizzaEncontrada) {
            halfTotal = tamano === 'mediana' 
              ? pizzaEncontrada.precioMediana 
              : pizzaEncontrada.precio;
          } else {
            halfTotal = precios.baseMenu;
          }
        }
        half.simpleIngredients.forEach((ing: string) => {
          halfTotal += getIngredientPrice(ing, tamano, false);
        });
        half.premiumIngredients.forEach((ing: string) => {
          halfTotal += getIngredientPrice(ing, tamano, true);
        });
        return halfTotal;
      };

      const price1 = calculateHalfPrice(config.half1);
      const price2 = calculateHalfPrice(config.half2);
      
      // El precio final es el MAYOR de las dos mitades
      total = Math.max(price1, price2);
    }

    // Agregar precio de extras (salsas, bebidas, otros)
    if (config.extrasSeleccionados) {
      // Sumar salsas
      config.extrasSeleccionados.salsas?.forEach(salsaId => {
        const salsa = salsas.find(s => s.id === salsaId);
        if (salsa) total += salsa.precio;
      });

      // Sumar bebidas (soportando variantes con sufijo -familiar / -mediana)
      config.extrasSeleccionados.bebidas?.forEach(bebidaId => {
        // Buscar por id exacto
        let bebida = bebidas.find(b => b.id === bebidaId);
        // Si no existe, puede ser una variante con sufijo
        if (!bebida) {
          const m = String(bebidaId).match(/^(.*)-(familiar|mediana)$/);
          if (m) {
            const baseId = m[1];
            bebida = bebidas.find(b => b.id === baseId);
          }
        }
        if (bebida) total += bebida.precio;
      });

      // Sumar otros
      config.extrasSeleccionados.otros?.forEach(extraId => {
        const extra = otrosExtras.find(e => e.id === extraId);
        if (extra) total += extra.precio;
      });
    }

    return total;
  }, [config, getPreciosSegunTamano, pizzasParaNormal, pizzasParaDuo, salsas, bebidas, otrosExtras]);

  const orderItems = useMemo(() => {
    if (!config.size) return [];

    const items: Array<{ nombre: string; cantidad: number; precio: number; size?: string; ingredients?: string[]; premiumIngredients?: string[]; pizzaType?: string; selectedMenuPizza?: string | null }> = [];

    let pizzaType: string | undefined;
    let nombre = '';

    if (config.type === 'normal') {
      pizzaType = 'premium';
      nombre = config.baseType === 'menu' && config.variety ? config.variety : 'Pizza Personalizada';
    } else if (config.type === 'duo') {
      pizzaType = 'duo';
      nombre = 'Pizza DUO';
    }

    const baseItem: {
      nombre: string;
      cantidad: number;
      precio: number;
      size?: string;
      ingredients?: string[];
      premiumIngredients?: string[];
      pizzaType?: string;
      selectedMenuPizza?: string | null;
      half1?: PizzaConfig['half1'];
      half2?: PizzaConfig['half2'];
    } = {
      nombre,
      cantidad: 1,
      precio: 0,
      size: config.size,
      ingredients: config.simpleIngredients,
      premiumIngredients: config.premiumIngredients,
      pizzaType,
      selectedMenuPizza: config.baseType === 'menu' ? (config.variety || null) : null,
    };

    if (config.type === 'duo') {
      baseItem.half1 = config.half1;
      baseItem.half2 = config.half2;
    }

    items.push(baseItem);

    groupIdsWithQuantity(config.extrasSeleccionados?.salsas).forEach(([salsaId, qty]) => {
      const salsa = salsas.find((s) => s.id === salsaId);
      if (salsa) {
        items.push({ nombre: salsa.nombre, cantidad: qty, precio: salsa.precio });
      }
    });

    groupIdsWithQuantity(config.extrasSeleccionados?.bebidas).forEach(([bebidaId, qty]) => {
      // Soportar variantes con sufijo -familiar / -mediana
      let bebida = bebidas.find((b) => b.id === bebidaId) as any;
      let displayName: string | null = null;
      if (!bebida) {
        const m = String(bebidaId).match(/^(.*)-(familiar|mediana)$/);
        if (m) {
          const baseId = m[1];
          const variant = m[2];
          bebida = bebidas.find((b) => b.id === baseId) as any;
          if (bebida) {
            displayName = variant === 'familiar' ? `${bebida.nombre} Tradicional` : `${bebida.nombre} Zero`;
          }
        }
      }

      if (bebida) {
        items.push({ nombre: displayName || bebida.nombre, cantidad: qty, precio: bebida.precio });
      }
    });

    groupIdsWithQuantity(config.extrasSeleccionados?.otros).forEach(([extraId, qty]) => {
      const extra = otrosExtras.find((e) => e.id === extraId);
      if (extra) {
        items.push({ nombre: extra.nombre, cantidad: qty, precio: extra.precio });
      }
    });

    return items;
  }, [config, salsas, bebidas, otrosExtras]);

  useEffect(() => {
    let isActive = true;

    if (!orderItems.length) {
      setServerPrice(null);
      setServerPriceError(null);
      setIsServerPriceLoading(false);
      return () => {
        isActive = false;
      };
    }

    const calculateServerPrice = async () => {
      setIsServerPriceLoading(true);
      setServerPriceError(null);

      try {
        const calculatePriceFn = httpsCallable(functions, 'calculatePrice');
        const response = await calculatePriceFn({
          items: orderItems,
          tipoEntrega: 'Retiro',
        });

        const data = response.data as any;
        if (!isActive) return;

        if (data?.success) {
          setServerPrice(Number(data.total || 0));
        } else {
          setServerPrice(null);
          setServerPriceError('No se pudo calcular el total en el servidor');
        }
      } catch (error) {
        if (!isActive) return;
        setServerPrice(null);
        setServerPriceError('No se pudo calcular el total en el servidor');
      } finally {
        if (isActive) setIsServerPriceLoading(false);
      }
    };

    calculateServerPrice();

    return () => {
      isActive = false;
    };
  }, [orderItems]);

  const price = serverPrice ?? localPrice;

  return (
    <div className="bg-white rounded-2xl shadow-xl p-6 border-2 border-pink-100">
      <div className="flex items-center gap-2 mb-6">
        <span className="text-2xl">🛒</span>
        <h3 className="text-xl font-bold text-gray-900">Resumen del pedido</h3>
      </div>

      {/* Contenido del pedido */}
      <div className="space-y-4 mb-6">
        {/* Tipo de pizza */}
        {config.type && (() => {
          let duoPizzaPrice = 0;
          if (config.type === 'duo' && config.size && config.half1 && config.half2) {
            const tamano = config.size as 'mediana' | 'familiar';
            const precios = getPreciosSegunTamano(tamano);
            const calcHalf = (half: any) => {
              let halfTotal = 0;
              if (half.baseType === 'custom') {
                halfTotal = precios.baseCustom;
              } else if (half.variety) {
                const targetName = normalizeMenuName(half.variety);
                const pizzaEncontrada = pizzasParaDuo.find((p) => normalizeMenuName(p.nombre) === targetName);
                halfTotal = pizzaEncontrada
                  ? (tamano === 'mediana' ? pizzaEncontrada.precioMediana : pizzaEncontrada.precio)
                  : precios.baseMenu;
              }
              (half.simpleIngredients || []).forEach((ing: string) => {
                halfTotal += getIngredientPrice(ing, tamano, false);
              });
              (half.premiumIngredients || []).forEach((ing: string) => {
                halfTotal += getIngredientPrice(ing, tamano, true);
              });
              return halfTotal;
            };
            duoPizzaPrice = Math.max(calcHalf(config.half1), calcHalf(config.half2));
          }

          return (
            <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
              <span className="text-lg">🍕</span>
              <div className="flex-1">
                <p className="font-semibold text-gray-900">
                  {config.type === 'normal' ? 'Pizza Completa' : 'Pizza DUO'}
                </p>
                {config.size && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-600 capitalize">{config.size}</span>
                    {config.type === 'duo' && duoPizzaPrice > 0 && (
                      <span className="text-pink-600 font-semibold">
                        ${duoPizzaPrice.toLocaleString('es-CL')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Base seleccionada */}
        {config.type === 'normal' && config.baseType && (() => {
          const tamano = config.size as 'mediana' | 'familiar' | null;
          let basePrice = 0;
          if (tamano) {
            const precios = getPreciosSegunTamano(tamano);
            if (config.baseType === 'custom') {
              basePrice = precios.baseCustom;
            } else if (config.variety) {
              const targetName = normalizeMenuName(config.variety);
              const pizzaEncontrada = pizzasParaNormal.find((p) => normalizeMenuName(p.nombre) === targetName);
              basePrice = pizzaEncontrada
                ? (tamano === 'mediana' ? pizzaEncontrada.precioMediana : pizzaEncontrada.precio)
                : precios.baseMenu;
            }
          }

          return (
            <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
              <span className="text-lg">📋</span>
              <div className="flex-1">
                <p className="font-medium text-gray-800">
                  {config.baseType === 'menu' ? 'Del Menú' : 'Personalizada'}
                </p>
                {config.baseType === 'menu' ? (
                  config.variety && (
                    <div className="flex justify-between items-center text-sm mt-0.5">
                      <span className="text-gray-600">{config.variety}</span>
                      {basePrice > 0 && (
                        <span className="text-pink-600 font-semibold">
                          ${basePrice.toLocaleString('es-CL')}
                        </span>
                      )}
                    </div>
                  )
                ) : (
                  basePrice > 0 && (
                    <div className="flex justify-between items-center text-sm mt-0.5">
                      <span className="text-gray-600">Base</span>
                      <span className="text-pink-600 font-semibold">
                        ${basePrice.toLocaleString('es-CL')}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          );
        })()}

        {/* Configuración DUO */}
        {config.type === 'duo' && (
          <>
            {config.half1 && (
              <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
                <span className="text-lg">◀️</span>
                <div className="flex-1">
                  <p className="font-medium text-gray-800">Mitad 1</p>
                  <p className="text-sm text-gray-600">
                    {config.half1.variety || 'Personalizada'}
                  </p>
                  {(config.half1.simpleIngredients.length > 0 || config.half1.premiumIngredients.length > 0) && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {groupIngredientsWithCount(config.half1.simpleIngredients).map(({ name, count }) => (
                        <span
                          key={`h1-s-${name}`}
                          className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full"
                        >
                          {formatIngredientWithCount(name, count)}
                        </span>
                      ))}
                      {groupIngredientsWithCount(config.half1.premiumIngredients).map(({ name, count }) => (
                        <span
                          key={`h1-p-${name}`}
                          className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full"
                        >
                          {formatIngredientWithCount(name, count)}
                        </span>
                      ))}
                    </div>
                  )}
                  {(config.half1.sinOregano || config.half1.sinQueso || config.half1.sinSalsaTomate) && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {config.half1.sinOregano && (
                        <span className="text-xs bg-pink-100 text-pink-700 font-medium px-2 py-0.5 rounded-full">
                          Sin orégano
                        </span>
                      )}
                      {config.half1.sinQueso && (
                        <span className="text-xs bg-pink-100 text-pink-700 font-medium px-2 py-0.5 rounded-full">
                          Sin queso
                        </span>
                      )}
                      {config.half1.sinSalsaTomate && (
                        <span className="text-xs bg-pink-100 text-pink-700 font-medium px-2 py-0.5 rounded-full">
                          Sin salsa de tomate
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            {config.half2 && (
              <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
                <span className="text-lg">▶️</span>
                <div className="flex-1">
                  <p className="font-medium text-gray-800">Mitad 2</p>
                  <p className="text-sm text-gray-600">
                    {config.half2.variety || 'Personalizada'}
                  </p>
                  {(config.half2.simpleIngredients.length > 0 || config.half2.premiumIngredients.length > 0) && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {groupIngredientsWithCount(config.half2.simpleIngredients).map(({ name, count }) => (
                        <span
                          key={`h2-s-${name}`}
                          className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full"
                        >
                          {formatIngredientWithCount(name, count)}
                        </span>
                      ))}
                      {groupIngredientsWithCount(config.half2.premiumIngredients).map(({ name, count }) => (
                        <span
                          key={`h2-p-${name}`}
                          className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full"
                        >
                          {formatIngredientWithCount(name, count)}
                        </span>
                      ))}
                    </div>
                  )}
                  {(config.half2.sinOregano || config.half2.sinQueso || config.half2.sinSalsaTomate) && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {config.half2.sinOregano && (
                        <span className="text-xs bg-pink-100 text-pink-700 font-medium px-2 py-0.5 rounded-full">
                          Sin orégano
                        </span>
                      )}
                      {config.half2.sinQueso && (
                        <span className="text-xs bg-pink-100 text-pink-700 font-medium px-2 py-0.5 rounded-full">
                          Sin queso
                        </span>
                      )}
                      {config.half2.sinSalsaTomate && (
                        <span className="text-xs bg-pink-100 text-pink-700 font-medium px-2 py-0.5 rounded-full">
                          Sin salsa de tomate
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* Ingredientes extras (solo para normal) */}
        {config.type === 'normal' &&
          (config.simpleIngredients.length > 0 || config.premiumIngredients.length > 0) && (() => {
            const tamano = (config.size || 'mediana') as 'mediana' | 'familiar';
            return (
              <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
                <span className="text-lg">🥬</span>
                <div className="flex-1">
                  <p className="font-medium text-gray-800">Ingredientes</p>
                  <div className="mt-1.5 space-y-1.5">
                    {groupIngredientsWithCount(config.simpleIngredients).map(({ name, count }) => (
                      <div key={`s-${name}`} className="flex justify-between items-center text-sm">
                        <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                          {formatIngredientWithCount(name, count)}
                        </span>
                        <span className="text-pink-600 font-semibold text-sm">
                          ${(getIngredientPrice(name, tamano, false) * count).toLocaleString('es-CL')}
                        </span>
                      </div>
                    ))}
                    {groupIngredientsWithCount(config.premiumIngredients).map(({ name, count }) => (
                      <div key={`p-${name}`} className="flex justify-between items-center text-sm">
                        <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                          {formatIngredientWithCount(name, count)}
                        </span>
                        <span className="text-pink-600 font-semibold text-sm">
                          ${(getIngredientPrice(name, tamano, true) * count).toLocaleString('es-CL')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

        {/* Customizaciones */}
        {(config.customizations.sinOregano ||
          config.customizations.sinQueso ||
          config.customizations.sinSalsaTomate) && (
          <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
            <span className="text-lg">⚙️</span>
            <div className="flex-1">
              <p className="font-medium text-gray-800">Personalizaciones</p>
              <ul className="text-xs text-gray-600 mt-1 space-y-1">
                {config.customizations.sinOregano && <li>• Sin orégano</li>}
                {config.customizations.sinQueso && <li>• Sin queso</li>}
                {config.customizations.sinSalsaTomate && <li>• Sin salsa de tomate</li>}
              </ul>
            </div>
          </div>
        )}

        {/* Extras: Salsas */}
        {config.extrasSeleccionados?.salsas && config.extrasSeleccionados.salsas.length > 0 && (
          <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
            <span className="text-lg">🥫</span>
            <div className="flex-1">
              <p className="font-medium text-gray-800">Salsas</p>
              <div className="mt-1 space-y-1">
                {groupIdsWithQuantity(config.extrasSeleccionados.salsas).map(([salsaId, qty]) => {
                  const salsa = salsas.find(s => s.id === salsaId);
                  return salsa ? (
                    <div key={salsaId} className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">
                        {qty > 1 ? `${qty}x ` : ''}{salsa.nombre}
                      </span>
                      <span className="text-pink-600 font-semibold">
                        ${(salsa.precio * qty).toLocaleString('es-CL')}
                      </span>
                    </div>
                  ) : null;
                })}
              </div>
            </div>
          </div>
        )}

        {/* Extras: Bebidas */}
        {config.extrasSeleccionados?.bebidas && config.extrasSeleccionados.bebidas.length > 0 && (
          <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
            <span className="text-lg">🥤</span>
            <div className="flex-1">
              <p className="font-medium text-gray-800">Bebidas</p>
              <div className="mt-1 space-y-1">
                {groupIdsWithQuantity(config.extrasSeleccionados.bebidas).map(([bebidaId, qty]) => {
                  let bebida = bebidas.find(b => b.id === bebidaId);
                  let displayName: string | null = null;
                  if (!bebida) {
                    const m = String(bebidaId).match(/^(.*)-(familiar|mediana)$/);
                    if (m) {
                      const baseId = m[1];
                      const variant = m[2];
                      bebida = bebidas.find(b => b.id === baseId);
                      if (bebida) {
                        displayName = variant === 'familiar' ? `${bebida.nombre} Tradicional` : `${bebida.nombre} Zero`;
                      }
                    }
                  }
                  return bebida ? (
                    <div key={bebidaId} className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">
                        {qty > 1 ? `${qty}x ` : ''}{displayName || bebida.nombre}
                      </span>
                      <span className="text-pink-600 font-semibold">
                        ${(bebida.precio * qty).toLocaleString('es-CL')}
                      </span>
                    </div>
                  ) : null;
                })}
              </div>
            </div>
          </div>
        )}

        {/* Extras: Otros */}
        {config.extrasSeleccionados?.otros && config.extrasSeleccionados.otros.length > 0 && (
          <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
            <span className="text-lg">🍰</span>
            <div className="flex-1">
              <p className="font-medium text-gray-800">Acompañamientos</p>
              <div className="mt-1 space-y-1">
                {groupIdsWithQuantity(config.extrasSeleccionados.otros).map(([extraId, qty]) => {
                  const extra = otrosExtras.find(e => e.id === extraId);
                  return extra ? (
                    <div key={extraId} className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">
                        {qty > 1 ? `${qty}x ` : ''}{extra.nombre}
                      </span>
                      <span className="text-pink-600 font-semibold">
                        ${(extra.precio * qty).toLocaleString('es-CL')}
                      </span>
                    </div>
                  ) : null;
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Precio total */}
      <div className="pt-4 border-t-2 border-pink-200">
        <div className="flex justify-between items-center mb-4">
          <span className="text-lg font-semibold text-gray-700">Total</span>
          <span className="text-3xl font-bold text-pink-600">
            {isServerPriceLoading ? 'Calculando...' : `$${price.toLocaleString('es-CL')}`}
          </span>
        </div>
        {serverPriceError && (
          <div className="text-xs text-red-600 text-center mb-3">{serverPriceError}</div>
        )}

        {/* Botón de agregar al carrito */}
        {onAddToCart && (() => {
          const isDuoReady =
            config.type !== 'duo' ||
            ((config.half1?.baseType === 'custom' || Boolean(config.half1?.variety)) &&
              (config.half2?.baseType === 'custom' || Boolean(config.half2?.variety)));
          const isReadyToAdd = price > 0 && !isServerPriceLoading && isDuoReady;

          return (
            <>
              <style jsx>{`
                @keyframes addToCartGlow {
                  0%, 100% {
                    box-shadow: 0 0 0 0 rgba(236, 72, 153, 0.65), 0 8px 20px rgba(236, 72, 153, 0.35);
                  }
                  50% {
                    box-shadow: 0 0 0 8px rgba(236, 72, 153, 0), 0 8px 28px rgba(236, 72, 153, 0.6);
                  }
                }
                .add-to-cart-ready {
                  animation: addToCartGlow 1.7s ease-in-out infinite;
                }
              `}</style>
              <button
                onClick={onAddToCart}
                className={`
                  hidden lg:block w-full py-4 rounded-xl font-bold text-lg transition-all duration-300
                  ${
                    isReadyToAdd
                      ? 'bg-gradient-to-r from-pink-500 to-fuchsia-600 hover:from-pink-600 hover:to-fuchsia-700 text-white shadow-lg hover:shadow-xl transform hover:scale-105 add-to-cart-ready'
                      : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  }
                `}
                disabled={!isReadyToAdd}
              >
                {isReadyToAdd ? 'Agregar al Carrito 🛒' : 'Configura tu pizza'}
              </button>
            </>
          );
        })()}
      </div>

      {/* Info adicional */}
      <div className="mt-4 p-3 bg-blue-50 rounded-lg">
        <p className="text-xs text-blue-700 text-center">
          💡 Los precios se actualizan en tiempo real
        </p>
      </div>
    </div>
  );
}
