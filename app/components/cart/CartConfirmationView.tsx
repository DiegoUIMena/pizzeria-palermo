"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

interface CartConfirmationViewProps {
  orderNumber: string | number
  isAuthenticated: boolean
  guestTrackingUrl: string | null
  onResetAndClose: () => void
  onClose?: () => void
}

export function CartConfirmationView({
  orderNumber,
  isAuthenticated,
  guestTrackingUrl,
  onResetAndClose,
  onClose,
}: CartConfirmationViewProps) {
  const router = useRouter()
  const trackingHref = isAuthenticated ? "/seguimiento" : guestTrackingUrl

  useEffect(() => {
    if (!trackingHref) return
    const timer = setTimeout(() => {
      onResetAndClose()
      router.push(trackingHref)
    }, 1800)
    return () => clearTimeout(timer)
  }, [trackingHref, onResetAndClose, router])

  return (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col bg-white overflow-y-auto">
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
        <div className="flex justify-center mb-6">
          <div className="bg-green-100 p-6 rounded-full shadow-lg">
            <CheckCircle className="h-20 w-20 text-green-600" strokeWidth={1.5} />
          </div>
        </div>

        <h2 className="text-2xl font-bold text-green-600 mb-6">¡Pedido Confirmado!</h2>

        <div className="bg-pink-50 py-6 px-8 rounded-lg border-2 border-pink-300 shadow-md w-full max-w-xs">
          <h3 className="text-sm uppercase tracking-wider font-medium text-gray-600 mb-3">Número de Pedido</h3>
          <div className="text-5xl font-extrabold text-pink-600">{orderNumber}</div>
        </div>

        {trackingHref && (
          <p className="mt-4 text-xs text-gray-500">
            Redirigiendo al seguimiento de tu pedido...
          </p>
        )}

        <div className="mt-5 w-full max-w-xs space-y-2.5">
          {trackingHref && (
            <Link
              href={trackingHref}
              onClick={() => onResetAndClose()}
              className="block w-full"
            >
              <Button className="w-full bg-pink-600 hover:bg-pink-700 text-white font-bold py-3 rounded-lg shadow-sm">
                Seguir mi pedido en vivo
              </Button>
            </Link>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={onResetAndClose}
            className="w-full border-gray-300 text-gray-700 hover:bg-gray-50 font-semibold py-2.5 rounded-lg"
          >
            Cerrar y volver al menú
          </Button>
        </div>
      </div>
    </div>
  )
}
