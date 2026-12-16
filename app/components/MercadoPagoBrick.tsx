"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { initMercadoPago, Payment } from "@mercadopago/sdk-react"
import { AlertCircle, Lock, ShieldCheck } from "lucide-react"

interface MercadoPagoBrickProps {
  amount: number
  payerEmail: string
  orderNumber?: number
  preferenceId?: string
  onSubmitPayment: (formData: {
    token: string
    paymentMethodId: string
    paymentType?: string
    issuerId?: string | number
    installments?: number
    deviceId?: string
    payer: {
      email: string
      identification?: {
        type?: string
        number?: string
      }
    }
  }) => Promise<void>
  errorMessage?: string | null
  isProcessing?: boolean
}

let isMpInitialized = false

export const MercadoPagoBrick = React.memo(function MercadoPagoBrick({
  amount,
  payerEmail,
  orderNumber,
  preferenceId,
  onSubmitPayment,
  errorMessage,
}: MercadoPagoBrickProps) {
  const [sdkReady, setSdkReady] = useState(false)
  const [configError, setConfigError] = useState<string | null>(null)
  const [brickError, setBrickError] = useState<string | null>(null)

  // Mantener referencias estables para evitar que el Brick se desmonte/refresque al re-renderizar el padre
  const onSubmitRef = useRef(onSubmitPayment)
  const payerEmailRef = useRef(payerEmail)

  useEffect(() => {
    onSubmitRef.current = onSubmitPayment
  }, [onSubmitPayment])

  useEffect(() => {
    payerEmailRef.current = payerEmail
  }, [payerEmail])

  useEffect(() => {
    const publicKey = process.env.NEXT_PUBLIC_MP_PUBLIC_KEY
    if (!publicKey) {
      setConfigError(
        "Falta configurar NEXT_PUBLIC_MP_PUBLIC_KEY en las variables de entorno del sitio."
      )
      return
    }

    if (!isMpInitialized) {
      initMercadoPago(publicKey, { locale: "es-CL" })
      isMpInitialized = true
    }

    // Cargar script de seguridad de Mercado Pago para generar Device ID (window.MP_DEVICE_SESSION_ID)
    if (typeof document !== "undefined" && !document.getElementById("mp-security-js")) {
      const script = document.createElement("script")
      script.id = "mp-security-js"
      script.src = "https://www.mercadopago.com/v2/security.js"
      script.setAttribute("view", "checkout")
      script.async = true
      document.head.appendChild(script)
    }

    setSdkReady(true)
  }, [])

  const roundedAmount = Math.round(amount)

  const initialization = useMemo(
    () => ({
      amount: roundedAmount,
      ...(preferenceId ? { preferenceId } : {}),
      payer: {
        email: payerEmail || undefined,
      },
    }),
    [roundedAmount, payerEmail, preferenceId]
  )

  const customization = useMemo(
    () => ({
      paymentMethods: {
        creditCard: "all" as const,
        debitCard: "all" as const,
        ...(preferenceId ? { mercadoPago: "all" as const } : {}),
        maxInstallments: 12,
      },
      visual: {
        style: {
          theme: "default" as const,
        },
      },
    }),
    [preferenceId]
  )

  const handleBrickSubmit = useCallback(
    async ({ selectedPaymentMethod, formData }: any) => {
      setBrickError(null)
      if (selectedPaymentMethod === "wallet_purchase") {
        // Mercado Pago maneja la redirección automáticamente cuando se elige dinero en cuenta
        return
      }
      const raw = formData as any
      if (!raw?.token || !raw?.payment_method_id) {
        setBrickError("No se pudieron validar los datos de la tarjeta. Intenta nuevamente.")
        return
      }
      const deviceId =
        typeof window !== "undefined" ? (window as any).MP_DEVICE_SESSION_ID : undefined

      await onSubmitRef.current({
        token: String(raw.token),
        paymentMethodId: String(raw.payment_method_id),
        paymentType: selectedPaymentMethod || raw.payment_type_id,
        issuerId: raw.issuer_id,
        installments: Number(raw.installments) || 1,
        deviceId: deviceId ? String(deviceId) : undefined,
        payer: {
          email: String(raw.payer?.email || payerEmailRef.current || ""),
          identification: raw.payer?.identification,
        },
      })
    },
    []
  )

  const handleBrickError = useCallback((error: unknown) => {
    console.error("Error en Mercado Pago Payment Brick:", error)
    setBrickError("Ocurrió un error al cargar el formulario de pago. Intenta recargar.")
  }, [])

  if (configError) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-start gap-2">
        <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Pasarela no configurada</p>
          <p className="text-xs mt-1">{configError}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Encabezado de seguridad */}
      <div className="flex items-center justify-between bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5 text-xs text-sky-900">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-sky-600 flex-shrink-0" />
          <span className="font-medium">
            Pago seguro con Mercado Pago
            {orderNumber ? ` · Pedido ${orderNumber}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-1 text-sky-700 font-semibold">
          <Lock className="w-3.5 h-3.5" />
          <span>SSL</span>
        </div>
      </div>

      {/* Mensaje de error si el pago fue rechazado (permite reintentar con otra tarjeta) */}
      {(errorMessage || brickError) && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">No se pudo completar el pago</p>
            <p className="text-xs mt-0.5">{errorMessage || brickError}</p>
          </div>
        </div>
      )}

      {/* Contenedor oficial de Payment Brick con props memoizadas */}
      {sdkReady ? (
        <div className="rounded-xl overflow-hidden border border-gray-200 bg-white p-1">
          <Payment
            initialization={initialization}
            customization={customization}
            onSubmit={handleBrickSubmit}
            onError={handleBrickError}
          />
        </div>
      ) : (
        <div className="p-6 text-center text-sm text-gray-500">
          Cargando formulario seguro de pago...
        </div>
      )}
    </div>
  )
})
