"use client";

import { useState, useEffect } from 'react';
import { Minus, Plus, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { PizzaConfig } from '../PizzaBuilderWizard';
import { usePizzaBuilderData } from '../../hooks/usePizzaBuilderData';
import { useBoxInventory } from '@/hooks/useBoxInventory';

// Función auxiliar para obtener la ruta de la imagen de bebida/extra correcta desde Firebase Storage o local
function getExtraImagePath(itemName: string, imagePath?: string): string {
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.firebasestorage.app';
  const lowerName = (itemName || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  // Forzar la imagen correspondiente para variantes de Coca-Cola Zero (lata y botella/1.5L)
  if (lowerName.includes('coca') && lowerName.includes('zero')) {
    if (lowerName.includes('lata') || lowerName.includes('350')) {
      return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/bebidas%2F${encodeURIComponent('coca_cola_lata_zero.jpg')}?alt=media`;
    }
    if (lowerName.includes('1.5') || lowerName.includes('1,5') || lowerName.includes('litro') || lowerName.includes('botella')) {
      return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/bebidas%2F${encodeURIComponent('coca_cola_1.5_litro_zero.jpg')}?alt=media`;
    }
  }

  if (imagePath && imagePath.includes('firebasestorage.googleapis.com')) {
    return imagePath;
  }

  if (imagePath && !imagePath.includes('placeholder') && !imagePath.startsWith('http')) {
    if (imagePath.startsWith('/iconos/')) return imagePath;
    const parts = imagePath.split('/').filter(Boolean);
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

  // Fallback inteligente para nombres genéricos sin imagen
  if (!imagePath || imagePath.includes('placeholder')) {
    const isBebidaFallback = lowerName.includes('coca') || lowerName.includes('sprite') || lowerName.includes('fanta') || lowerName.includes('jugo') || lowerName.includes('bebida') || lowerName.includes('lata') || lowerName.includes('botella') || lowerName.includes('lipton');
    const isAcompFallback = lowerName.includes('salsa') || lowerName.includes('empanada') || lowerName.includes('palo') || lowerName.includes('rollito') || lowerName.includes('gauchito') || lowerName.includes('canela');
    
    const cleanName = itemName.replace(/\s+/g, '_').toLowerCase();
    
    if (isBebidaFallback) {
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/bebidas%2F${encodeURIComponent(cleanName + '.jpg')}?alt=media`;
      return url;
    } else if (isAcompFallback) {
      const acompFile = lowerName.includes('gauchitos x24')
        ? 'Gauchitosx24.webp'
        : lowerName.includes('gauchito')
          ? 'gauchitos.jpg'
          : cleanName + '.jpg';
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/acompa%C3%B1amientos%2F${encodeURIComponent(acompFile)}?alt=media`;
      return url;
    }
  }

  return imagePath || "/placeholder.svg?height=200&width=200"
}

interface Step6CustomizationOptionsProps {
  config: PizzaConfig;
  onUpdate: (updates: Partial<PizzaConfig>) => void;
  onBack: () => void;
}

export function Step6CustomizationOptions({
  config,
  onUpdate,
  onBack,
}: Step6CustomizationOptionsProps) {
  const { salsas, bebidas, otrosExtras, loading } = usePizzaBuilderData();
  const { stockIndividual, loading: boxLoading } = useBoxInventory();

  // Estados locales para extras seleccionados (inicializados desde config)
  const [salsasSeleccionadas, setSalsasSeleccionadas] = useState<string[]>(
    config.extrasSeleccionados?.salsas || []
  );
  const [bebidasSeleccionadas, setBebidasSeleccionadas] = useState<string[]>(
    config.extrasSeleccionados?.bebidas || []
  );
  const [otrosSeleccionados, setOtrosSeleccionados] = useState<string[]>(
    config.extrasSeleccionados?.otros || []
  );
  const [showSpecialAdjustments, setShowSpecialAdjustments] = useState(false);

  // Actualizar config cuando cambien los extras seleccionados
  useEffect(() => {
    onUpdate({
      extrasSeleccionados: {
        salsas: salsasSeleccionadas,
        bebidas: bebidasSeleccionadas,
        otros: otrosSeleccionados,
      },
    });
  }, [salsasSeleccionadas, bebidasSeleccionadas, otrosSeleccionados]);

  const toggleCustomization = (key: 'sinOregano' | 'sinQueso' | 'sinSalsaTomate') => {
    onUpdate({
      customizations: {
        ...config.customizations,
        [key]: !config.customizations[key],
      },
    });
  };

  const getQuantity = (id: string, list: string[]) =>
    list.filter((item) => item === id).length;

  const incrementExtra = (id: string, type: 'salsa' | 'bebida' | 'otro', maxQuantity?: number) => {
    const updater = (prev: string[]) => {
      if (maxQuantity !== undefined && prev.filter((item) => item === id).length >= maxQuantity) {
        return prev;
      }
      return [...prev, id];
    };

    if (type === 'salsa') setSalsasSeleccionadas(updater);
    else if (type === 'bebida') setBebidasSeleccionadas(updater);
    else setOtrosSeleccionados(updater);
  };

  const decrementExtra = (id: string, type: 'salsa' | 'bebida' | 'otro') => {
    const updater = (prev: string[]) => {
      const idx = prev.lastIndexOf(id);
      if (idx === -1) return prev;
      return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
    };

    if (type === 'salsa') setSalsasSeleccionadas(updater);
    else if (type === 'bebida') setBebidasSeleccionadas(updater);
    else setOtrosSeleccionados(updater);
  };

  return (
    <div className="space-y-6">
      {/* Título */}
      <div className="text-center">
        <h2 className="text-3xl font-bold text-gray-900">
          Personaliza tu pizza
        </h2>
      </div>

      {/* Sección de Extras: Salsas */}
      {!loading && salsas.length > 0 && (
        <div className="mt-8">
          <h3 className="font-bold text-gray-900 mb-3 text-lg">
            🥫 Agrega Salsas (Opcional)
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {salsas.map((salsa) => (
              <ExtraCard
                key={salsa.id}
                id={salsa.id}
                nombre={salsa.nombre}
                precio={salsa.precio}
                imagen={getExtraImagePath(salsa.nombre, salsa.imagen)}
                quantity={getQuantity(salsa.id, salsasSeleccionadas)}
                onIncrement={() => incrementExtra(salsa.id, 'salsa')}
                onDecrement={() => decrementExtra(salsa.id, 'salsa')}
              />
            ))}
          </div>
        </div>
      )}

      {/* Sección de Extras: Bebidas */}
      {!loading && bebidas.length > 0 && (
        <div className="mt-8">
          <h3 className="font-bold text-gray-900 mb-3 text-lg">
            🥤 Agrega Bebidas (Opcional)
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {bebidas.map((bebida) => {
              // Si la bebida tiene variantes (por ejemplo Tradicional / Zero), mostrar botones separados
              if (bebida.variantes && !bebida.nombre.toLowerCase().includes('lipton')) {
                const familiarId = `${bebida.id}-familiar`;
                const medianaId = `${bebida.id}-mediana`;
                return [
                  <ExtraCard
                    key={familiarId}
                    id={familiarId}
                    nombre={`${bebida.nombre} Tradicional`}
                    precio={bebida.precio}
                    imagen={getExtraImagePath(`${bebida.nombre} Tradicional`, bebida.imagen)}
                    quantity={getQuantity(familiarId, bebidasSeleccionadas)}
                    onIncrement={() => incrementExtra(familiarId, 'bebida')}
                    onDecrement={() => decrementExtra(familiarId, 'bebida')}
                  />,
                  <ExtraCard
                    key={medianaId}
                    id={medianaId}
                    nombre={`${bebida.nombre} Zero`}
                    precio={bebida.precio}
                    imagen={getExtraImagePath(`${bebida.nombre} Zero`, bebida.imagen)}
                    quantity={getQuantity(medianaId, bebidasSeleccionadas)}
                    onIncrement={() => incrementExtra(medianaId, 'bebida')}
                    onDecrement={() => decrementExtra(medianaId, 'bebida')}
                  />
                ]
              }

              return (
                <ExtraCard
                  key={bebida.id}
                  id={bebida.id}
                  nombre={bebida.nombre}
                  precio={bebida.precio}
                  imagen={getExtraImagePath(bebida.nombre, bebida.imagen)}
                  quantity={getQuantity(bebida.id, bebidasSeleccionadas)}
                  onIncrement={() => incrementExtra(bebida.id, 'bebida')}
                  onDecrement={() => decrementExtra(bebida.id, 'bebida')}
                />
              )
            })}
          </div>
        </div>
      )}

      {/* Sección de Extras: Otros (Gauchitos, Rollitos, etc.) */}
      {!loading && otrosExtras.length > 0 && (
        <div className="mt-8">
          <h3 className="font-bold text-gray-900 mb-3 text-lg">
            🍰 Otros Acompañamientos (Opcional)
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {otrosExtras.map((extra) => {
          // Bloquear Gauchitos si no hay stock de cajas individuales
          const isGauchito = extra.nombre.toLowerCase().includes('gauchito');
          const isOutOfStock = isGauchito && stockIndividual <= 0 && !boxLoading;
          const maxQty = isGauchito && !boxLoading ? stockIndividual : undefined;

          return (
            <ExtraCard
              key={extra.id}
              id={extra.id}
              nombre={extra.nombre}
              precio={extra.precio}
              imagen={getExtraImagePath(extra.nombre, extra.imagen)}
              quantity={getQuantity(extra.id, otrosSeleccionados)}
              onIncrement={() => incrementExtra(extra.id, 'otro', maxQty)}
              onDecrement={() => decrementExtra(extra.id, 'otro')}
              maxQuantity={maxQty}
              disabled={isOutOfStock}
            />
          );
        })}
          </div>
        </div>
      )}

      {/* Ajustes especiales desplegables (ocultos en Dúo si ya se configuraron por mitad) */}
      {(() => {
        const hasHalfSpecialAdjustments =
          config.type === 'duo' &&
          Boolean(
            config.half1?.sinOregano ||
            config.half1?.sinQueso ||
            config.half1?.sinSalsaTomate ||
            config.half2?.sinOregano ||
            config.half2?.sinQueso ||
            config.half2?.sinSalsaTomate
          );

        if (hasHalfSpecialAdjustments) {
          return null;
        }

        const selectedCount = [
          config.customizations.sinOregano,
          config.customizations.sinQueso,
          config.customizations.sinSalsaTomate,
        ].filter(Boolean).length;

        return (
          <div className="mt-8">
            <button
              type="button"
              onClick={() => setShowSpecialAdjustments((prev) => !prev)}
              aria-expanded={showSpecialAdjustments}
              className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border-2 transition-all duration-200 text-left shadow-xs ${
                showSpecialAdjustments
                  ? 'border-pink-500 bg-pink-50/90 text-pink-900'
                  : 'border-pink-300 bg-gradient-to-r from-pink-50 to-fuchsia-50 hover:border-pink-500 hover:shadow-sm text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal className="w-5 h-5 text-pink-600 shrink-0" />
                <div className="min-w-0">
                  <span className="block font-bold text-sm sm:text-base text-gray-900 leading-tight">
                    Ajustes especiales (Sin orégano, sin queso, sin salsa)
                  </span>
                  <span className="block text-xs text-gray-600 mt-0.5">
                    {showSpecialAdjustments
                      ? 'Toca para ocultar los ajustes especiales'
                      : 'Toca aquí si necesitas quitar algún ingrediente base (opcional)'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selectedCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-pink-600 text-white">
                    {selectedCount} {selectedCount === 1 ? 'activo' : 'activos'}
                  </span>
                )}
                <ChevronDown
                  className={`w-5 h-5 text-pink-600 transition-transform duration-300 ${
                    showSpecialAdjustments ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </div>
            </button>

            <div
              className={`grid transition-all duration-300 ease-in-out ${
                showSpecialAdjustments
                  ? 'grid-rows-[1fr] opacity-100 mt-4'
                  : 'grid-rows-[0fr] opacity-0 mt-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="space-y-3">
                  <CustomizationOption
                    label="Sin orégano"
                    description="Tu pizza no llevará orégano"
                    icon="🌿"
                    checked={config.customizations.sinOregano}
                    onChange={() => toggleCustomization('sinOregano')}
                  />

                  <CustomizationOption
                    label="Sin queso"
                    description="Tu pizza no llevará queso"
                    icon="🧀"
                    checked={config.customizations.sinQueso}
                    onChange={() => toggleCustomization('sinQueso')}
                  />

                  <CustomizationOption
                    label="Sin salsa de tomate"
                    description="Tu pizza no llevará salsa de tomate"
                    icon="🍅"
                    checked={config.customizations.sinSalsaTomate}
                    onChange={() => toggleCustomization('sinSalsaTomate')}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Botón de navegación e indicativo final */}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-between items-center gap-3 mt-8 pt-6 border-t">
        <button
          onClick={onBack}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 text-gray-600 hover:text-gray-900 font-medium transition-colors"
        >
          ← Volver
        </button>
        <div className="w-full sm:w-auto flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl bg-gradient-to-r from-pink-50 to-fuchsia-50 border-2 border-pink-400 shadow-sm">
          <span className="text-2xl animate-bounce inline-block" aria-hidden="true">
            👍
          </span>
          <span className="font-bold text-pink-700 text-sm sm:text-base">
            ¡Casi terminas! Agrega al carrito y confirma tu compra.
          </span>
        </div>
      </div>
    </div>
  );
}

interface CustomizationOptionProps {
  label: string;
  description: string;
  icon: string;
  checked: boolean;
  onChange: () => void;
}

function CustomizationOption({
  label,
  description,
  icon,
  checked,
  onChange,
}: CustomizationOptionProps) {
  return (
    <label
      className={`
        flex items-center gap-4 p-4 rounded-xl border-2 cursor-pointer transition-all
        ${checked ? 'border-pink-500 bg-pink-50' : 'border-gray-200 bg-white hover:border-gray-300'}
      `}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="w-5 h-5 text-pink-500 rounded focus:ring-pink-500"
      />
      <span className="text-2xl">{icon}</span>
      <div className="flex-1">
        <p className="font-semibold text-gray-900">{label}</p>
        <p className="text-sm text-gray-600">{description}</p>
      </div>
      {checked && (
        <span className="text-pink-500 font-bold">✓</span>
      )}
    </label>
  );
}

interface ExtraCardProps {
  id: string;
  nombre: string;
  precio: number;
  imagen: string;
  quantity: number;
  onIncrement: () => void;
  onDecrement: () => void;
  maxQuantity?: number;
  disabled?: boolean;
}

function ExtraCard({
  nombre,
  precio,
  imagen,
  quantity,
  onIncrement,
  onDecrement,
  maxQuantity,
  disabled = false,
}: ExtraCardProps) {
  const selected = quantity > 0;
  const reachedMax = maxQuantity !== undefined && quantity >= maxQuantity;

  return (
    <div
      onClick={!disabled && !selected ? onIncrement : undefined}
      role={!disabled && !selected ? 'button' : undefined}
      tabIndex={!disabled && !selected ? 0 : undefined}
      onKeyDown={(e) => {
        if (!disabled && !selected && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onIncrement();
        }
      }}
      className={`
        relative p-3 rounded-xl border-2 transition-all text-left flex flex-col h-full
        ${disabled
          ? 'opacity-60 cursor-not-allowed border-gray-200 bg-gray-50'
          : selected
            ? 'border-green-500 bg-green-50/70 shadow-sm'
            : 'border-gray-200 bg-white hover:border-pink-300 cursor-pointer hover:shadow-sm'
        }
      `}
    >
      {selected && !disabled && (
        <div className="absolute top-2 right-2 min-w-[24px] h-6 px-1.5 bg-green-500 rounded-full flex items-center justify-center shadow-sm z-10">
          <span className="text-white text-xs font-bold">{quantity}</span>
        </div>
      )}
      <div className="flex flex-col gap-2 flex-grow w-full">
        <div className="w-full h-20 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden shrink-0">
          {imagen && imagen !== '/placeholder.svg' ? (
            <img src={imagen} alt={nombre} className="w-full h-full object-cover" />
          ) : (
            <span className="text-3xl">🍽️</span>
          )}
        </div>
        <div className="flex flex-col flex-grow justify-between">
          <p className="font-semibold text-sm text-gray-900 line-clamp-2">{nombre}</p>
          {disabled ? (
            <p className="text-red-600 font-bold text-xs mt-1">Agotado</p>
          ) : (
            <p className="text-pink-600 font-bold text-sm mt-1">
              ${precio.toLocaleString('es-CL')}
            </p>
          )}
        </div>
      </div>

      {/* Selector de cantidad */}
      {!disabled && (
        <div className="mt-2.5 pt-2 border-t border-gray-200/70 flex items-center justify-between gap-2">
          {selected ? (
            <div
              className="flex items-center justify-between w-full bg-white rounded-lg border border-green-300 p-0.5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={onDecrement}
                aria-label={`Quitar una unidad de ${nombre}`}
                className="w-7 h-7 rounded-md flex items-center justify-center text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-sm font-bold text-gray-900 select-none">
                {quantity}
              </span>
              <button
                type="button"
                onClick={onIncrement}
                disabled={reachedMax}
                aria-label={`Agregar una unidad de ${nombre}`}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
                  reachedMax
                    ? 'text-gray-300 cursor-not-allowed'
                    : 'text-green-700 hover:bg-green-100'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIncrement();
              }}
              className="w-full py-1.5 rounded-lg bg-pink-50 hover:bg-pink-100 text-pink-700 text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
