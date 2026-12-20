"use client"

import React from "react"

/**
 * Tasa de acumulación de Puntos Palermo.
 * Debe mantenerse sincronizada con `POINTS_CONFIG.pointsPerPeso` en `functions/src/utils/points-system.ts`
 * (1 punto por cada $1.000 CLP).
 */
export const PALERMO_POINTS_PER_PESO = 0.001

export function calculatePalermoPoints(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0
  return Math.floor(amount * PALERMO_POINTS_PER_PESO)
}

interface CartPointsBannerProps {
  /** Monto total de la compra sobre el cual se calculan los puntos */
  amount: number
  /** Indica si el usuario inició sesión */
  isAuthenticated: boolean
  /** RUT del usuario (presente cuando ya activó su cuenta de Puntos Palermo) */
  userRut?: string | null
  /** Indica si el total aún se está calculando en el servidor */
  isLoading?: boolean
}

export function CartPointsBanner({
  amount,
  isAuthenticated,
  userRut,
  isLoading = false,
}: CartPointsBannerProps) {
  if (isLoading) return null

  const points = calculatePalermoPoints(amount)
  if (points <= 0) return null

  const hasActivePointsAccount = isAuthenticated && Boolean(userRut && userRut.trim().length > 0)
  const pointsLabel = `${points.toLocaleString("es-CL")} ${points === 1 ? "Punto Palermo" : "Puntos Palermo"}`

  // Estilo diferenciado sutilmente: verde/ámbar cuando ya acumula, ámbar llamativo cuando es oportunidad de activar/registrar
  const containerClasses = hasActivePointsAccount
    ? "bg-gradient-to-r from-amber-50 via-yellow-50/90 to-pink-50/60 border-amber-300/80 text-amber-950"
    : "bg-gradient-to-r from-amber-50/90 to-orange-50/70 border-amber-200 text-amber-950"

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-2.5 sm:gap-3 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl border shadow-xs transition-all ${containerClasses}`}
    >
      <img
        src="/iconos/puntos.webp"
        alt="Puntos Palermo"
        className="w-8 h-8 sm:w-9 sm:h-9 object-contain flex-shrink-0 drop-shadow-xs"
      />

      <p className="text-[11px] sm:text-xs leading-snug font-medium">
        {!isAuthenticated ? (
          <>
            Si te registras podrías acumular{" "}
            <span className="font-extrabold text-pink-600">{pointsLabel}</span>{" "}
            por esta compra.
          </>
        ) : !hasActivePointsAccount ? (
          <>
            Aún no activas tu cuenta con tu RUT para acumular puntos. Por esta compra podrías acumular{" "}
            <span className="font-extrabold text-pink-600">{pointsLabel}</span>.
          </>
        ) : (
          <>
            Con esta compra acumulas{" "}
            <span className="font-extrabold text-pink-600">{pointsLabel}</span>.
          </>
        )}
      </p>
    </div>
  )
}
