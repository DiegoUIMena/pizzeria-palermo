"use client";

import { Check, Pizza } from 'lucide-react';
import { getIngredientIconUrl } from '@/lib/ingredient-icons';

interface IngredientChipProps {
  name: string;
  rawName?: string;
  price: number;
  type: 'simple' | 'premium';
  selected: boolean;
  onClick: () => void;
}

export function IngredientChip({
  name,
  rawName,
  type,
  selected,
  onClick,
}: IngredientChipProps) {
  const iconUrl = getIngredientIconUrl(rawName || name);

  // Separar nombre y precio especial si viene con formato "Nombre (+$6.000)"
  const specialPriceMatch = name.match(/^(.*?)\s*\(\s*(\+\$[\d.,]+)\s*\)$/);
  const displayName = specialPriceMatch ? specialPriceMatch[1].trim() : name;
  const specialPrice = specialPriceMatch ? specialPriceMatch[2] : null;

  const styles = {
    simple: {
      card: selected
        ? 'bg-green-50 border-2 border-green-500 ring-2 ring-green-200 shadow-md'
        : 'bg-white border border-gray-200 hover:border-green-400 hover:bg-green-50/40 hover:shadow-md',
      badge: 'bg-green-500 text-white',
      text: selected ? 'text-green-800' : 'text-gray-800 group-hover:text-gray-900',
      priceText: selected ? 'text-green-700' : 'text-green-600',
      iconFallback: 'text-green-500/60 group-hover:text-green-600',
    },
    premium: {
      card: selected
        ? 'bg-purple-50 border-2 border-purple-500 ring-2 ring-purple-200 shadow-md'
        : 'bg-white border border-purple-200/80 hover:border-purple-400 hover:bg-purple-50/40 hover:shadow-md',
      badge: 'bg-purple-600 text-white',
      text: selected ? 'text-purple-900' : 'text-gray-800 group-hover:text-gray-900',
      priceText: selected ? 'text-purple-800' : 'text-purple-700',
      iconFallback: 'text-purple-500/60 group-hover:text-purple-600',
    },
  };

  const current = styles[type];

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`
        group relative flex flex-col items-center justify-between
        p-2 pt-2.5 pb-2 rounded-2xl overflow-hidden
        transition-all duration-200 select-none text-center
        h-[118px] sm:h-[126px] w-full
        transform hover:-translate-y-0.5 active:scale-95
        ${current.card}
      `}
    >
      {/* Indicador de selección */}
      {selected && (
        <div
          className={`absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-full ${current.badge} flex items-center justify-center shadow-sm`}
        >
          <Check className="w-3 h-3 stroke-[3]" />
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
            className={`text-sm sm:text-base font-extrabold leading-tight mt-0.5 ${current.priceText}`}
          >
            {specialPrice}
          </span>
        )}
      </div>
    </button>
  );
}
