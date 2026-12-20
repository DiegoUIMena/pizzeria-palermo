"use client"

import Image from "next/image"
import { Button } from "@/components/ui/button"

interface CartEmptyViewProps {
  onClose?: () => void
}

export function CartEmptyView({ onClose }: CartEmptyViewProps) {
  return (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col bg-white">
      <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between flex-shrink-0">
        <h2 className="text-xl font-bold text-gray-800">Tu Carrito</h2>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-20 h-20 bg-pink-50 rounded-full flex items-center justify-center shadow-inner">
          <Image
            src="/iconos/header/carro.svg"
            alt="Carrito vacío"
            width={46}
            height={46}
            className="opacity-40"
          />
        </div>
        <div>
          <p className="text-lg font-bold text-gray-800">Tu carrito está vacío</p>
          <p className="text-sm text-gray-500 mt-1 max-w-xs">
            Agrega tus pizzas y acompañamientos favoritos para comenzar tu pedido.
          </p>
        </div>
        {onClose && (
          <Button
            onClick={onClose}
            className="bg-pink-600 hover:bg-pink-700 text-white font-bold px-6 py-2 rounded-lg shadow-md transition-all active:scale-95"
          >
            Ver Menú
          </Button>
        )}
      </div>
    </div>
  )
}
