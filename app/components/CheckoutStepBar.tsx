"use client"

import React from "react"
import { Check } from "lucide-react"

interface CheckoutStepBarProps {
  currentStep: 1 | 2 | 3
}

const STEPS = [
  { num: 1, label: "Pedido" },
  { num: 2, label: "Entrega" },
  { num: 3, label: "Pago" },
] as const

export function CheckoutStepBar({ currentStep }: CheckoutStepBarProps) {
  return (
    <nav
      aria-label="Progreso de compra"
      className="px-4 py-2.5 bg-white border-b border-gray-200 flex-shrink-0"
    >
      <ol className="flex items-center justify-between gap-2 max-w-sm mx-auto">
        {STEPS.map((step, idx) => {
          const isCompleted = currentStep > step.num
          const isCurrent = currentStep === step.num
          return (
            <React.Fragment key={step.num}>
              <li
                aria-current={isCurrent ? "step" : undefined}
                className="flex items-center gap-1.5"
              >
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center transition-colors ${
                    isCompleted
                      ? "bg-green-600 text-white"
                      : isCurrent
                      ? "bg-pink-600 text-white ring-2 ring-pink-200"
                      : "bg-gray-100 text-gray-500 border border-gray-300"
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : step.num}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    isCurrent
                      ? "text-pink-600"
                      : isCompleted
                      ? "text-green-700"
                      : "text-gray-500"
                  }`}
                >
                  {step.label}
                </span>
              </li>
              {idx < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`flex-1 h-0.5 rounded-full ${
                    currentStep > step.num ? "bg-green-500" : "bg-gray-200"
                  }`}
                />
              )}
            </React.Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
