"use client"

import React from "react"

interface CombinePaymentIconProps {
  active: boolean
  className?: string
}

/**
 * Pictograma vectorial de dos piezas de rompecabezas (basado en public/iconos/combinar.svg).
 * - Inactivo: piezas separadas en gris claro (#9ca3af).
 * - Activo: piezas unidas con animación suave en fucsia de marca (#e6007e).
 */
export function CombinePaymentIcon({ active, className = "w-10 h-6" }: CombinePaymentIconProps) {
  const fillColor = active ? "#e6007e" : "#9ca3af"
  const transitionStyle = "transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1), fill 240ms ease"

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="36 18 336 176"
      className={className}
      aria-hidden="true"
    >
      {/* Pieza derecha */}
      <path
        d="M240.73,71.5c-.67,8.3-7.53,13.46-8.74,21.76-6.48,44.33,56.2,48.1,59.72,9.73,1.27-13.89-6.34-19.38-8.98-31.49h34v109h-109v-38.5c0-2.8-7.29-2.68-9.42-2.41-7.63.97-13.51,7.19-19.52,8.47-33.83,7.19-38.29-38.78-13.11-44.11,16.25-3.44,19.68,7.13,32.66,8.44,2.11.21,9.4.49,9.4-2.39v-38.5h33Z"
        fill={fillColor}
        style={{
          transform: active ? "translateX(0px)" : "translateX(34px)",
          transition: transitionStyle,
        }}
      />
      {/* Pieza izquierda */}
      <path
        d="M199.7,71.5v33c-9.92-.83-15.07-8.43-25.65-8.9-39.74-1.78-43.15,56.98-4.74,60.79,13.22,1.31,18.81-7.43,30.39-8.89v33h-109v-109h39.5c2.09,0,2.57-4.57,2.43-6.36-1.24-15.59-16.68-21.91-6.74-39.94,8.69-15.76,32-15.35,39.99.62,8.89,17.77-6,23.77-7.1,39.34-.13,1.78.3,6.35,2.42,6.35h38.5Z"
        fill={fillColor}
        style={{
          transform: active ? "translateX(0px)" : "translateX(-34px)",
          transition: transitionStyle,
        }}
      />
    </svg>
  )
}
