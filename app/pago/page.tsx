"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

/**
 * Ruta legacy redirigida al flujo real de pago en el carrito.
 * Evita que usuarios accedan al flujo de pago simulado antiguo.
 */
export default function PagoRedirectPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/")
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event("openCart"))
    }, 300)
    return () => clearTimeout(timer)
  }, [router])

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="text-center space-y-3">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-pink-600 mx-auto" />
        <p className="text-gray-700 font-medium">Redirigiendo al proceso de pago en tu carrito...</p>
      </div>
    </div>
  )
}
