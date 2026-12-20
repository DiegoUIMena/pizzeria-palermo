"use client"

import type { ComponentType } from "react"
import { Progress } from "@/components/ui/progress"

export type OrderStepState = "completed" | "current" | "pending"

export interface OrderProgressStep {
  key: string
  label: string
  icon: ComponentType<{ className?: string }>
  state: OrderStepState
}

interface OrderProgressStepsProps {
  progress: number
  estimatedLabel: string
  steps: OrderProgressStep[]
  currentStatusLabel?: string
}

export function OrderProgressSteps({
  progress,
  estimatedLabel,
  steps,
  currentStatusLabel,
}: OrderProgressStepsProps) {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="font-medium text-gray-700">
            Progreso del pedido
            {currentStatusLabel ? <span className="sr-only">: {currentStatusLabel}</span> : null}
          </span>
          <span className="text-gray-600">{estimatedLabel}</span>
        </div>
        <Progress value={progress} className="h-2" aria-label={`Progreso del pedido: ${progress}%`} />
      </div>

      <ol
        className={`grid grid-cols-2 ${steps.length === 5 ? "md:grid-cols-5" : "md:grid-cols-4"} gap-3`}
        aria-label="Etapas del pedido"
      >
        {steps.map((step) => {
          const Icon = step.icon
          const isDone = step.state === "completed"
          const isCurrent = step.state === "current"

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? "step" : undefined}
              className={`rounded-xl border p-3 text-center transition-all ${
                isDone
                  ? "border-green-300 bg-green-50"
                  : isCurrent
                    ? "border-pink-300 bg-pink-50 shadow-md"
                    : "border-gray-200 bg-gray-50"
              }`}
            >
              <div
                aria-hidden="true"
                className={`mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full ${
                  isDone
                    ? "bg-green-500 text-white"
                    : isCurrent
                      ? "bg-pink-500 text-white animate-pulse"
                      : "bg-white text-gray-400 border border-gray-200"
                }`}
              >
                <Icon className="h-7 w-7" />
              </div>
              <p className="text-sm font-semibold text-gray-800">{step.label}</p>
              <p className="text-xs text-gray-500 mt-1">
                {isDone ? "Completado" : isCurrent ? "En curso" : "Pendiente"}
              </p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
