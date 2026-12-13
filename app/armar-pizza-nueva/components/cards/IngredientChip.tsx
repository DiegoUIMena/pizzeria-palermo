"use client";

import { Check, Minus, Pizza, Plus } from 'lucide-react';
import { getIngredientIconUrl } from '@/lib/ingredient-icons';
import { MAX_INGREDIENT_PORTIONS } from '@/lib/ingredient-portions';

interface IngredientChipProps {
  name: string;
  rawName?: string;
  price: number;
  type: 'simple' | 'premium';
  selected: boolean;
  quantity?: number;
  maxQuantity?: number;
  onClick?: () => void;
  onIncrement?: () => void;
  onDecrement?: () => void;
}

export function IngredientChip({
  name,
  rawName,
  type,
  selected,
  quantity,
  maxQuantity = MAX_INGREDIENT_PORTIONS,
  onClick,
  onIncrement,
  onDecrement,
}: IngredientChipProps) {
  const iconUrl = getIngredientIconUrl(rawName || name);
  const currentQty = typeof quantity === 'number' ? quantity : selected ? 1 : 0;
  const isSelected = currentQty > 0;
  const supportsQuantity = Boolean(onIncrement && onDecrement);
  const canIncrement = currentQty < maxQuantity;

  // Separar nombre y precio especial si viene con formato "Nombre (+$6.000)"
  const specialPriceMatch = name.match(/^(.*?)\s*\(\s*(\+\$[\d.,]+)\s*\)$/);
  const displayName = specialPriceMatch ? specialPriceMatch[1].trim() : name;
  const specialPrice = specialPriceMatch ? specialPriceMatch[2] : null;

  const styles = {
    simple: {
      card: isSelected
        ? 'bg-green-50 border-2 border-green-500 ring-2 ring-green-200 shadow-md'
        : 'bg-white border border-gray-200 hover:border-green-400 hover:bg-green-50/40 hover:shadow-md',
      badge: 'bg-green-500 text-white',
      text: isSelected ? 'text-green-800' : 'text-gray-800 group-hover:text-gray-900',
      priceText: isSelected ? 'text-green-700' : 'text-green-600',
      iconFallback: 'text-green-500/60 group-hover:text-green-600',
      stepperBg: 'bg-white/95 border-green-300',
      stepperBtn: 'text-green-700 hover:bg-green-100 active:bg-green-200',
    },
    premium: {
      card: isSelected
        ? 'bg-purple-50 border-2 border-purple-500 ring-2 ring-purple-200 shadow-md'
        : 'bg-white border border-purple-200/80 hover:border-purple-400 hover:bg-purple-50/40 hover:shadow-md',
      badge: 'bg-purple-600 text-white',
      text: isSelected ? 'text-purple-900' : 'text-gray-800 group-hover:text-gray-900',
      priceText: isSelected ? 'text-purple-800' : 'text-purple-700',
      iconFallback: 'text-purple-500/60 group-hover:text-purple-600',
      stepperBg: 'bg-white/95 border-purple-300',
      stepperBtn: 'text-purple-700 hover:bg-purple-100 active:bg-purple-200',
    },
  };

  const current = styles[type];

  const handleCardClick = () => {
    if (supportsQuantity && onIncrement) {
      if (currentQty === 0) {
        onIncrement();
      } else if (canIncrement) {
        onIncrement();
      }
      return;
    }
    onClick?.();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleCardClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardClick();
        }
      }}
      aria-pressed={isSelected}
      aria-label={`${displayName}${currentQty > 0 ? `, ${currentQty} ${currentQty === 1 ? 'porción' : 'porciones'}` : ''}`}
      className={`
        group relative flex flex-col items-center justify-between
        p-2 pt-2.5 pb-2 rounded-2xl overflow-hidden cursor-pointer
        transition-all duration-200 select-none text-center
        ${supportsQuantity && isSelected ? 'h-[138px] sm:h-[146px]' : 'h-[118px] sm:h-[126px]'} w-full
        transform hover:-translate-y-0.5
        ${current.card}
      `}
    >
      {/* Indicador de selección / cantidad */}
      {isSelected && (
        <div
          className={`absolute top-1.5 right-1.5 z-10 min-w-[20px] h-5 px-1 rounded-full ${current.badge} flex items-center justify-center shadow-sm text-[11px] font-extrabold`}
        >
          {currentQty > 1 ? `x${currentQty}` : <Check className="w-3 h-3 stroke-[3]" />}
        </div>
      )}

      {/* Imagen del ingrediente */}
      <div className="w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden px-1">
        {iconUrl ? (
          <img
            src={iconUrl}
            alt={rawName || name}
            className="w-full h-full object-contain drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <Pizza className={`w-11 h-11 transition-colors ${current.iconFallback}`} />
        )}
      </div>

      {/* Nombre del ingrediente */}
      <div className="w-full shrink-0 flex flex-col items-center px-1 pt-1 z-10">
        <span
          className={`text-[11px] sm:text-xs font-bold leading-tight line-clamp-2 w-full text-center transition-colors ${current.text}`}
        >
          {displayName}
        </span>
        {specialPrice && (
          <span
            className={`text-xs sm:text-sm font-extrabold leading-tight mt-0.5 ${current.priceText}`}
          >
            {specialPrice}
          </span>
        )}
      </div>

      {/* Controles de cantidad (- / qty / +) cuando está seleccionado */}
      {supportsQuantity && isSelected && (
        <div
          className={`mt-1.5 w-full flex items-center justify-between rounded-lg border px-1 py-0.5 z-20 ${current.stepperBg}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDecrement?.();
            }}
            aria-label={`Quitar una porción de ${displayName}`}
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${current.stepperBtn}`}
          >
            <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
          <span className={`text-xs font-extrabold px-1 ${current.text}`}>
            {currentQty}
          </span>
          <button
            type="button"
            disabled={!canIncrement}
            onClick={(e) => {
              e.stopPropagation();
              onIncrement?.();
            }}
            aria-label={`Agregar otra porción de ${displayName}`}
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
              canIncrement
                ? current.stepperBtn
                : 'text-gray-300 cursor-not-allowed'
            }`}
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
      )}
    </div>
  );
}
