"use client"

import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams, useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { OrderProgressSteps } from "../../components/OrderProgressSteps"
import { Button } from "@/components/ui/button"
import { ArrowLeft, CheckCircle, Clock, Package, Store, Truck } from "lucide-react"
import { useAuth } from "../../context/AuthContext"
import { useFormattedOrders } from "../../../hooks/useUserOrders"
import type { FormattedOrder } from "../../../lib/types"

const ACTIVE_ORDER_STATUSES = new Set<FormattedOrder["status"]>([
  "Pago Pendiente",
  "Pendiente",
  "En preparación",
  "En camino",
  "Pedido Listo",
])

type StepState = "completed" | "current" | "pending"

function normalizeStatus(status: string) {
  return status
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

function getTrackingSteps(order: FormattedOrder) {
  const status = normalizeStatus(order.status)
  const isDelivery = order.deliveryType === "Delivery"
  const baseSteps = [
    { key: "received", label: "Pedido recibido", icon: Package },
    { key: "confirmed", label: "Pedido confirmado", icon: CheckCircle },
    { key: "preparing", label: "En preparación", icon: Clock },
    { key: "ready", label: "Pedido listo", icon: Store },
  ]
  const steps = isDelivery
    ? [...baseSteps, { key: "onTheWay", label: "En camino", icon: Truck }]
    : baseSteps

  const reached = {
    received: ["pago pendiente", "pendiente", "en preparacion", "pedido listo", "en camino", "entregado"].includes(status),
    confirmed: ["en preparacion", "pedido listo", "en camino", "entregado"].includes(status),
    preparing: ["en preparacion", "pedido listo", "en camino", "entregado"].includes(status),
    ready: ["pedido listo", "en camino", "entregado"].includes(status),
    onTheWay: ["en camino", "entregado"].includes(status),
  }

  const reachedCount = steps.filter((step) => reached[step.key as keyof typeof reached]).length
  const currentIndex = Math.min(Math.max(reachedCount, 1), steps.length) - 1

  return {
    progress: Math.round((reachedCount / steps.length) * 100),
    steps: steps.map((step, index) => {
      let state: StepState = "pending"
      if (reached[step.key as keyof typeof reached]) state = "completed"
      else if (index === currentIndex) state = "current"
      return { ...step, state }
    }),
  }
}

function getStatusColor(status: FormattedOrder["status"]) {
  switch (status) {
    case "Pago Pendiente":
      return "bg-yellow-500"
    case "Pendiente":
      return "bg-gray-600"
    case "En preparación":
      return "bg-pink-500"
    case "En camino":
      return "bg-blue-600"
    case "Pedido Listo":
      return "bg-green-600"
    case "Entregado":
      return "bg-green-600"
    default:
      return "bg-gray-500"
  }
}

function SeguimientoContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const requestedOrderId = searchParams.get("id")
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const { orders, isLoading, error } = useFormattedOrders(user?.id)

  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(requestedOrderId)

  const activeOrder = useMemo(() => {
    const activeOrders = orders.filter((order) => ACTIVE_ORDER_STATUSES.has(order.status))
    if (requestedOrderId) {
      const activeMatch = activeOrders.find((order) => order.documentId === requestedOrderId)
      if (activeMatch) return activeMatch
      const deliveredMatch = orders.find(
        (order) => order.documentId === requestedOrderId && normalizeStatus(order.status) === "entregado"
      )
      return deliveredMatch || null
    }
    if (activeOrders.length > 0) {
      return activeOrders[0]
    }
    if (trackedOrderId) {
      const recentlyDelivered = orders.find(
        (order) => order.documentId === trackedOrderId && normalizeStatus(order.status) === "entregado"
      )
      if (recentlyDelivered) return recentlyDelivered
    }
    return null
  }, [orders, requestedOrderId, trackedOrderId])

  useEffect(() => {
    if (activeOrder?.documentId && ACTIVE_ORDER_STATUSES.has(activeOrder.status)) {
      setTrackedOrderId(activeOrder.documentId)
    }
  }, [activeOrder?.documentId, activeOrder?.status])

  const [playedSound, setPlayedSound] = useState<Set<string>>(new Set())
  const [needSoundFallback, setNeedSoundFallback] = useState(false)
  const audioUnlockedRef = useRef(false)

  // Desbloquear canal de audio al primer clic o toque en la pantalla
  useEffect(() => {
    const unlockAudio = () => {
      if (audioUnlockedRef.current) return
      const silentAudio = new Audio("/sounds/notification.mp3")
      silentAudio.volume = 0
      silentAudio
        .play()
        .then(() => {
          audioUnlockedRef.current = true
        })
        .catch(() => {})

      window.removeEventListener("click", unlockAudio)
      window.removeEventListener("touchstart", unlockAudio)
    }

    window.addEventListener("click", unlockAudio)
    window.addEventListener("touchstart", unlockAudio)

    return () => {
      window.removeEventListener("click", unlockAudio)
      window.removeEventListener("touchstart", unlockAudio)
    }
  }, [])

  // Reproducir sonido cuando el pedido está listo para retiro o en camino
  useEffect(() => {
    if (!activeOrder) return
    const orderKey = activeOrder.documentId || activeOrder.id
    const isReadyForPickup =
      activeOrder.deliveryType !== "Delivery" && activeOrder.status === "Pedido Listo"
    const isReadyForDelivery =
      activeOrder.deliveryType === "Delivery" && activeOrder.status === "En camino"

    if ((isReadyForPickup || isReadyForDelivery) && !playedSound.has(orderKey)) {
      const audio = new Audio("/sounds/notification.mp3")
      audio
        .play()
        .then(() => {
          setPlayedSound((prev) => new Set(prev).add(orderKey))
          audio.onended = () => {
            setTimeout(() => {
              const secondAudio = new Audio("/sounds/notification.mp3")
              secondAudio.play().catch(() => {})
            }, 1500)
          }
        })
        .catch(() => {
          setNeedSoundFallback(true)
        })
    }
  }, [activeOrder?.status, activeOrder?.documentId, activeOrder?.id, activeOrder?.deliveryType, playedSound])

  // Fallback si el navegador bloqueó el autoplay hasta la primera interacción
  useEffect(() => {
    if (!needSoundFallback || !activeOrder) return
    const orderKey = activeOrder.documentId || activeOrder.id

    const playAudioFallback = () => {
      const audio = new Audio("/sounds/notification.mp3")
      audio
        .play()
        .then(() => {
          setPlayedSound((prev) => new Set(prev).add(orderKey))
          setNeedSoundFallback(false)
          audio.onended = () => {
            setTimeout(() => {
              const secondAudio = new Audio("/sounds/notification.mp3")
              secondAudio.play().catch(() => {})
            }, 1500)
          }
        })
        .catch(() => {})
    }

    const unlockHandler = () => {
      playAudioFallback()
      window.removeEventListener("click", unlockHandler)
      window.removeEventListener("touchstart", unlockHandler)
    }

    window.addEventListener("click", unlockHandler)
    window.addEventListener("touchstart", unlockHandler)

    return () => {
      window.removeEventListener("click", unlockHandler)
      window.removeEventListener("touchstart", unlockHandler)
    }
  }, [needSoundFallback, activeOrder, playedSound])

  const [deliveredRedirectCountdown, setDeliveredRedirectCountdown] = useState<number>(6)
  const isDeliveredOrder = activeOrder ? normalizeStatus(activeOrder.status) === "entregado" : false

  useEffect(() => {
    if (!isDeliveredOrder) return
    setDeliveredRedirectCountdown(6)
    const interval = setInterval(() => {
      setDeliveredRedirectCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          router.push("/")
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [isDeliveredOrder, router])

  const tracking = activeOrder ? getTrackingSteps(activeOrder) : null

  return (
    <div className="min-h-screen bg-gray-50">

      <main className="container mx-auto px-4 py-12">
        <div className="max-w-3xl mx-auto">
          <Link href="/" className="flex items-center text-gray-600 mb-6 hover:text-pink-600 transition-colors">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver al inicio
          </Link>

          <h1 className="text-3xl font-bold text-gray-800 mb-2">Seguimiento de pedido</h1>
          <p className="text-gray-600 mb-8">Estado en vivo de tu pedido en curso.</p>

          {authLoading || isLoading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-500 mx-auto mb-4"></div>
              <p className="text-gray-600">Cargando seguimiento...</p>
            </div>
          ) : !isAuthenticated ? (
            <Card className="border-gray-200">
              <CardContent className="text-center py-12">
                <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h2 className="text-xl font-semibold text-gray-800 mb-2">Inicia sesión para ver tu pedido</h2>
                <p className="text-gray-600 mb-6">El seguimiento de clientes registrados se muestra con tu sesión activa.</p>
                <Link href="/auth?redirect=/seguimiento">
                  <Button className="bg-pink-600 text-white hover:bg-pink-700">Iniciar sesión</Button>
                </Link>
              </CardContent>
            </Card>
          ) : error ? (
            <Card className="border-red-200 bg-red-50">
              <CardContent className="py-8">
                <p className="font-semibold text-red-700">No se pudo cargar el seguimiento.</p>
                <p className="text-sm text-red-600 mt-1">{error}</p>
              </CardContent>
            </Card>
          ) : activeOrder && tracking ? (
            <Card className="border-pink-200 shadow-sm">
              <CardHeader className="border-b border-pink-100 bg-white">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-gray-900 flex items-center gap-2">
                      <Package className="h-5 w-5 text-pink-600" />
                      Pedido {activeOrder.id}
                    </CardTitle>
                    <p className="text-sm text-gray-500 mt-1">{activeOrder.date}</p>
                  </div>
                  <Badge className={`${getStatusColor(activeOrder.status)} text-white`}>{activeOrder.status}</Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">
                <OrderProgressSteps
                  progress={tracking.progress}
                  estimatedLabel={
                    activeOrder.hasEstimatedTime && activeOrder.estimatedTime
                      ? activeOrder.estimatedTime
                      : "En actualización"
                  }
                  steps={tracking.steps}
                  currentStatusLabel={activeOrder.status}
                />

                {normalizeStatus(activeOrder.status) === "entregado" ? (
                  <div className='mt-8 p-6 bg-green-50 rounded-2xl border-2 border-green-300 text-center animate-in fade-in slide-in-from-bottom-4 duration-700'>
                    <div className='text-5xl mb-3'>🎉</div>
                    <h3 className='text-xl font-bold text-green-800 mb-2'>¡Pedido Entregado!</h3>
                    <p className='text-base text-green-700 font-medium mb-2'>
                      Gracias por tu compra en Pizzería Palermo. ¡Que lo disfrutes!
                    </p>
                    <p className='text-xs text-green-600 mb-4'>
                      Volviendo al inicio en {deliveredRedirectCountdown} segundos...
                    </p>
                    <Link href='/'>
                      <Button className='bg-pink-600 hover:bg-pink-700 text-white'>
                        Volver al inicio
                      </Button>
                    </Link>
                  </div>
                ) : ((activeOrder.deliveryType === 'Retiro' && activeOrder.status === 'Pedido Listo') || 
                  (activeOrder.deliveryType === 'Delivery' && activeOrder.status === 'En camino')) && (
                  <div className='mt-8 p-6 bg-green-50 rounded-2xl border-2 border-green-200 text-center animate-in fade-in slide-in-from-bottom-4 duration-700'>
                    <div className='text-6xl mb-4 animate-bounce'>👍🏻</div>
                    <h3 className='text-xl font-bold text-green-800 mb-2'>¡Excelente!</h3>
                    <p className='text-lg text-green-700 font-medium'>
                      {activeOrder.deliveryType === 'Retiro' 
                        ? "Ya puedes pasar a retirar tu pedido."
                        : "Tu pedido está en camino, llegará en minutos."}
                    </p>
                  </div>
                )}

                <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span>Entrega: <strong>{activeOrder.deliveryType}</strong></span>
                    <span>Total: <strong>${activeOrder.total.toLocaleString("es-CL")}</strong></span>
                  </div>
                  {activeOrder.deliveryType === "Delivery" && activeOrder.deliveryAddress && (
                    <p className="mt-2">
                      Dirección: {activeOrder.deliveryAddress.calle} {activeOrder.deliveryAddress.numero}, {activeOrder.deliveryAddress.comuna}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-gray-200">
              <CardContent className="text-center py-12">
                <CheckCircle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h2 className="text-xl font-semibold text-gray-800 mb-2">No tienes pedidos en curso</h2>
                <p className="text-gray-600 mb-6">Cuando tengas un pedido activo, aparecerá aquí para seguir su avance.</p>
                <Link href="/pedidos">
                  <Button variant="outline">Ver historial de pedidos</Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </div>
      </main>

    </div>
  )
}

export default function SeguimientoPage() {
  return (
    <Suspense fallback={null}>
      <SeguimientoContent />
    </Suspense>
  )
}