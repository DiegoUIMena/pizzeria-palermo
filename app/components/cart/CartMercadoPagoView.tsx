"use client"

import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CheckoutStepBar } from "../CheckoutStepBar"
import { MercadoPagoBrick } from "../MercadoPagoBrick"

interface CartMercadoPagoViewProps {
  orderNumber: string | number
  amount: number
  payerEmail: string
  preferenceId?: string
  errorMessage: string | null
  onBack: () => void
  onSubmitPayment: (formData: any) => Promise<void>
}

export function CartMercadoPagoView({
  orderNumber,
  amount,
  payerEmail,
  preferenceId,
  errorMessage,
  onBack,
  onSubmitPayment,
}: CartMercadoPagoViewProps) {
  return (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col bg-white relative">
      <div className="p-4 border-b border-gray-200 bg-gray-50 flex-shrink-0">
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Volver a métodos de pago"
            onClick={onBack}
            className="mr-2 hover:bg-gray-200"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-lg font-bold text-gray-800">Pago con Tarjeta</h2>
            <p className="text-xs text-gray-500">Pedido {orderNumber}</p>
          </div>
        </div>
      </div>
      <CheckoutStepBar currentStep={3} />
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="bg-gray-50 p-3.5 rounded-lg border border-gray-200 flex justify-between items-center">
          <span className="text-sm font-medium text-gray-700">Total a pagar:</span>
          <span className="text-lg font-extrabold text-pink-600">
            ${amount.toLocaleString("es-CL")}
          </span>
        </div>

        <MercadoPagoBrick
          amount={amount}
          payerEmail={payerEmail}
          orderNumber={String(orderNumber)}
          preferenceId={preferenceId}
          onSubmitPayment={onSubmitPayment}
          errorMessage={errorMessage}
        />
      </div>
    </div>
  )
}
