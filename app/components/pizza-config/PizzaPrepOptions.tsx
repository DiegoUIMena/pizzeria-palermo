"use client"

interface PizzaPrepOptionsProps {
  sinOregano: boolean
  sinQueso: boolean
  sinSalsaTomate: boolean
  onToggleOregano: () => void
  onToggleQueso: () => void
  onToggleSalsaTomate: () => void
}

export function PizzaPrepOptions({
  sinOregano,
  sinQueso,
  sinSalsaTomate,
  onToggleOregano,
  onToggleQueso,
  onToggleSalsaTomate,
}: PizzaPrepOptionsProps) {
  return (
    <div>
      <h3 className="font-semibold text-gray-800 mb-3">Opciones de Personalización</h3>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={sinOregano}
          onClick={onToggleOregano}
          className={`px-3 py-1.5 text-xs rounded-md border transition-all cursor-pointer ${
            sinOregano
              ? 'bg-pink-600 text-white border-pink-600 font-semibold'
              : 'bg-white text-gray-700 border-gray-300 hover:border-pink-400'
          }`}
        >
          Sin Orégano
        </button>

        <button
          type="button"
          aria-pressed={sinQueso}
          onClick={onToggleQueso}
          className={`px-3 py-1.5 text-xs rounded-md border transition-all cursor-pointer ${
            sinQueso
              ? 'bg-pink-600 text-white border-pink-600 font-semibold'
              : 'bg-white text-gray-700 border-gray-300 hover:border-pink-400'
          }`}
        >
          Sin Queso
        </button>

        <button
          type="button"
          aria-pressed={sinSalsaTomate}
          onClick={onToggleSalsaTomate}
          className={`px-3 py-1.5 text-xs rounded-md border transition-all cursor-pointer ${
            sinSalsaTomate
              ? 'bg-pink-600 text-white border-pink-600 font-semibold'
              : 'bg-white text-gray-700 border-gray-300 hover:border-pink-400'
          }`}
        >
          Sin Salsa Tomate
        </button>
      </div>
    </div>
  )
}
