"use client"

import React from "react"
import { Check, Minus, Pizza, Plus } from "lucide-react"
import { MAX_INGREDIENT_PORTIONS } from "@/lib/ingredient-portions"

interface PosIngredientCardProps {
  name: string
  displayName?: string
  iconUrl?: string | null
  isAgotado: boolean
  quantity: number
  maxQuantity?: number
  variant: "simple" | "premium"
  compact?: boolean
  onIncrement: () => void
  onDecrement: () => void
}

export function PosIngredientCard({
  name,
  displayName,
  iconUrl,
  isAgotado,
  quantity,
  maxQuantity = MAX_INGREDIENT_PORTIONS,
  variant,
  compact = false,
  onIncrement,
  onDecrement,
}: PosIngredientCardProps) {
  const isSelected = quantity > 0
  const canIncrement = !isAgotado && quantity < maxQuantity

  const label = displayName || name
  const specialPriceMatch = label.match(/^(.*?)\s*\(\s*(\+\$[\d.,]+)\s*\)$/)
  const cleanName = specialPriceMatch ? specialPriceMatch[1].trim() : label
  const specialPrice = specialPriceMatch ? specialPriceMatch[2] : null

  const theme =
    variant === "premium"
      ? {
          selectedCard:
            "!bg-amber-50 dark:!bg-[#2b2010] !border-2 !border-amber-500 !ring-2 !ring-amber-500/30 dark:!ring-amber-500/40 !shadow-md dark:!shadow-lg dark:!shadow-amber-900/40 is-selected",
          badge: "bg-amber-500 text-gray-950",
          text: isSelected
            ? "text-amber-900 dark:text-amber-300"
            : "text-slate-800 dark:text-gray-200 group-hover:text-slate-950 dark:group-hover:text-white",
          price: "text-amber-700 dark:text-amber-400",
          stepperBg: "bg-white/95 dark:bg-[#151922]/90 border-amber-300 dark:border-amber-500/50",
          stepperBtn: "text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20",
        }
      : {
          selectedCard:
            "!bg-pink-50 dark:!bg-[#2b1424] !border-2 !border-pink-500 !ring-2 !ring-pink-500/30 dark:!ring-pink-500/50 !shadow-md dark:!shadow-lg dark:!shadow-pink-900/40 is-selected",
          badge: "bg-pink-600 text-white",
          text: isSelected
            ? "text-pink-900 dark:text-pink-300"
            : "text-slate-800 dark:text-gray-200 group-hover:text-slate-950 dark:group-hover:text-white",
          price: "text-pink-700 dark:text-pink-400",
          stepperBg: "bg-white/95 dark:bg-[#151922]/90 border-pink-300 dark:border-pink-500/50",
          stepperBtn: "text-pink-700 dark:text-pink-300 hover:bg-pink-100 dark:hover:bg-pink-500/20",
        }

  const handleCardClick = () => {
    if (isAgotado) return
    if (canIncrement) {
      onIncrement()
    }
  }

  return (
    <div
      role="button"
      tabIndex={isAgotado ? -1 : 0}
      aria-disabled={isAgotado}
      aria-pressed={isSelected}
      onClick={handleCardClick}
      onKeyDown={(e) => {
        if (isAgotado) return
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          handleCardClick()
        }
      }}
      className={`pos-ingredient-card group relative flex flex-col items-center justify-between p-1.5 pt-1.5 pb-1 rounded-2xl overflow-hidden !transition-all !duration-200 select-none text-center ${
        compact
          ? isSelected
            ? "h-[122px]"
            : "h-[104px]"
          : isSelected
          ? "h-[132px] sm:h-[138px]"
          : "h-[116px] sm:h-[122px]"
      } ${
        isAgotado
          ? "!opacity-45 !grayscale !cursor-not-allowed !border !border-slate-200 dark:!border-gray-800 !bg-slate-100 dark:!bg-[#151922]"
          : isSelected
          ? `${theme.selectedCard} cursor-pointer`
          : "!bg-white dark:!bg-[#1c202a] !border !border-slate-200 dark:!border-[#2e3444] hover:!border-pink-400 dark:hover:!border-gray-400 hover:!bg-slate-50 dark:hover:!bg-[#242936] hover:!shadow-md cursor-pointer"
      }`}
    >
      {/* Badge de cantidad / Check */}
      {isSelected && !isAgotado && (
        <div
          className={`absolute top-1.5 right-1.5 z-10 min-w-[18px] h-[18px] px-1 rounded-full ${theme.badge} flex items-center justify-center shadow-md text-[10px] font-extrabold`}
        >
          {quantity > 1 ? `x${quantity}` : <Check className="w-2.5 h-2.5 stroke-[3]" />}
        </div>
      )}

      {/* Badge de Agotado */}
      {isAgotado && (
        <span className="absolute top-1.5 right-1.5 z-10 text-[8px] font-bold bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-400 border border-red-300 dark:border-red-800/80 px-1 py-0.5 rounded shadow">
          Agotado
        </span>
      )}

      {/* Imagen */}
      <div className="w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden px-0.5">
        {iconUrl ? (
          <img
            src={iconUrl}
            alt={name}
            className="pos-ingredient-img w-full h-full object-contain filter drop-shadow-md"
            loading="lazy"
          />
        ) : (
          <Pizza className="w-10 h-10 text-gray-500 group-hover:text-pink-400 !transition-colors" />
        )}
      </div>

      {/* Nombre y precio especial */}
      <div className="w-full shrink-0 flex flex-col items-center px-1 pb-0.5 z-10">
        <span
          className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider leading-tight line-clamp-1 truncate w-full text-center !transition-colors ${theme.text}`}
        >
          {cleanName}
        </span>
        {specialPrice && (
          <span className={`text-[10px] font-extrabold leading-tight ${theme.price}`}>
            {specialPrice}
          </span>
        )}
      </div>

      {/* Stepper - / qty / + cuando está seleccionado */}
      {isSelected && !isAgotado && (
        <div
          className={`mt-1 w-full flex items-center justify-between rounded-lg border px-1 py-0.5 z-20 ${theme.stepperBg}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onDecrement()
            }}
            aria-label={`Quitar una porción de ${cleanName}`}
            className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${theme.stepperBtn}`}
          >
            <Minus className="w-3 h-3 stroke-[2.5]" />
          </button>
          <span className={`text-[11px] font-extrabold ${theme.text}`}>
            {quantity}
          </span>
          <button
            type="button"
            disabled={!canIncrement}
            onClick={(e) => {
              e.stopPropagation()
              onIncrement()
            }}
            aria-label={`Agregar otra porción de ${cleanName}`}
            className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
              canIncrement ? theme.stepperBtn : "text-gray-600 cursor-not-allowed"
            }`}
          >
            <Plus className="w-3 h-3 stroke-[2.5]" />
          </button>
        </div>
      )}
    </div>
  )
}
