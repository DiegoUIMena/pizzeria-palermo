"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

/**
 * Ruta legacy redirigida al seguimiento real de pedidos.
 * Evita mostrar números de pedido o tiempos estimados aleatorios.
 */
export default function ConfirmacionRedirectPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/seguimiento")
  }, [router])

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="text-center space-y-3">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-pink-600 mx-auto" />
        <p className="text-gray-700 font-medium">Redirigiendo al seguimiento de tu pedido...</p>
      </div>
    </div>
  )
}
