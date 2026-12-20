"use client"

import { ShoppingCart } from "lucide-react"
import { Button } from "@/components/ui/button"

interface PizzaConfigFooterProps {
  isAdding: boolean
  loading: boolean
  isEditing: boolean
  currentTotal: number
  onSave: () => void
}

export function PizzaConfigFooter({
  isAdding,
  loading,
  isEditing,
  currentTotal,
  onSave,
}: PizzaConfigFooterProps) {
  return (
    <div className="border-t bg-gray-50 p-4 flex-shrink-0">
      <Button
        onClick={onSave}
        disabled={isAdding || loading}
        className="w-full bg-pink-600 hover:bg-pink-700 text-white font-bold py-3 rounded-lg text-base"
      >
        {isAdding ? (
          "Guardando..."
        ) : loading ? (
          "Cargando datos..."
        ) : (
          <>
            <ShoppingCart className="w-4 h-4 mr-2" />
            {isEditing
              ? `Actualizar pedido $${currentTotal.toLocaleString()}`
              : `Agregar a mi pedido $${currentTotal.toLocaleString()}`}
          </>
        )}
      </Button>
    </div>
  )
}
