'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface PedidosErrorProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function PedidosError({ error, reset }: PedidosErrorProps) {
  useEffect(() => {
    console.error('[AdminPedidosErrorBoundary] Error capturado en /admin/pedidos:', {
      name: error?.name,
      message: error?.message,
      digest: error?.digest,
      stack: error?.stack,
      timestamp: new Date().toISOString(),
      url: typeof window !== 'undefined' ? window.location.href : undefined,
    })
  }, [error])

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-gray-900 p-6 shadow-sm text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-full bg-red-100 dark:bg-red-950 flex items-center justify-center text-red-600 dark:text-red-400">
          <AlertTriangle className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Error en el panel de pedidos
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Ocurrió un error inesperado al renderizar el panel. Los pedidos en Firestore no se vieron afectados.
          </p>
        </div>

        {error?.message && (
          <div className="rounded-md bg-gray-100 dark:bg-gray-800 p-3 text-left text-xs font-mono text-gray-700 dark:text-gray-300 break-words max-h-28 overflow-y-auto">
            {error.message}
            {error.digest ? `\nDigest: ${error.digest}` : ''}
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-2">
          <Button onClick={reset} variant="default" className="gap-2">
            <RotateCcw className="w-4 h-4" />
            Reintentar
          </Button>
          <Button
            onClick={() => window.location.reload()}
            variant="outline"
          >
            Recargar página
          </Button>
        </div>
      </div>
    </div>
  )
}
