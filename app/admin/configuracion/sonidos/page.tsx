"use client"

import { useEffect, useRef, useState } from "react"
import { Volume2, Bell, Clock, Loader2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  syncAdminSoundConfigWithAvailable,
  saveAdminSoundConfig,
  type AdminSoundConfig,
  type AdminSoundOption,
} from "@/lib/admin-sounds-config"

export default function AdminSonidosConfigPage() {
  const [loading, setLoading] = useState(true)
  const [config, setConfig] = useState<AdminSoundConfig>({
    nuevoPedido: "/sounds/nuevo_pedido.mp3",
    tiempoLimite: "/sounds/tiempo_limite.mp3",
  })
  const [nuevoPedidoSounds, setNuevoPedidoSounds] = useState<AdminSoundOption[]>([])
  const [tiempoLimiteSounds, setTiempoLimiteSounds] = useState<AdminSoundOption[]>([])
  const [playingId, setPlayingId] = useState<string | null>(null)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    let active = true
    syncAdminSoundConfigWithAvailable()
      .then((res) => {
        if (!active) return
        setConfig(res.config)
        setNuevoPedidoSounds(res.nuevoPedidoSounds)
        setTiempoLimiteSounds(res.tiempoLimiteSounds)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      if (previewAudioRef.current) {
        previewAudioRef.current.pause()
        previewAudioRef.current = null
      }
    }
  }, [])

  const handlePressSound = (category: keyof AdminSoundConfig, sound: AdminSoundOption) => {
    // 1. Seleccionar y guardar inmediatamente
    const next: AdminSoundConfig = {
      ...config,
      [category]: sound.src,
    }
    setConfig(next)
    saveAdminSoundConfig(next)

    // 2. Reproducir sonido con feedback animado
    if (previewAudioRef.current) {
      previewAudioRef.current.pause()
      previewAudioRef.current.currentTime = 0
    }

    const audio = new Audio(sound.src)
    previewAudioRef.current = audio
    setPlayingId(sound.id)

    audio.onended = () => {
      setPlayingId((current) => (current === sound.id ? null : current))
    }
    audio.onerror = () => {
      setPlayingId((current) => (current === sound.id ? null : current))
    }

    audio.play().catch(() => {
      setPlayingId(null)
    })
  }

  const renderCategoryCard = (
    title: string,
    categoryKey: keyof AdminSoundConfig,
    sounds: AdminSoundOption[],
    Icon: typeof Bell
  ) => {
    const selectedSrc = config[categoryKey]

    return (
      <Card className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 shadow-sm">
        <CardHeader className="border-b border-slate-100 dark:border-gray-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <CardTitle className="text-lg font-bold text-slate-900 dark:text-white">
              {title}
            </CardTitle>
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-pink-500" />
            </div>
          ) : sounds.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-gray-400 text-center py-6">
              No hay archivos de audio disponibles en esta categoría.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              {sounds.map((sound, idx) => {
                const isSelected = selectedSrc === sound.src
                const isPlaying = playingId === sound.id

                return (
                  <button
                    key={sound.id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${title} — opción ${idx + 1}`}
                    onClick={() => handlePressSound(categoryKey, sound)}
                    className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 ${
                      isSelected
                        ? "bg-pink-600 text-white shadow-lg shadow-pink-600/35 ring-4 ring-pink-500/25 scale-95 translate-y-0.5"
                        : "bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 border border-slate-200 dark:border-gray-700 shadow-sm hover:border-pink-400 hover:text-pink-600 dark:hover:text-pink-400 hover:-translate-y-0.5 hover:shadow-md"
                    }`}
                  >
                    {isPlaying && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-2xl bg-pink-500/30 animate-ping"
                      />
                    )}
                    <Volume2
                      className={`w-7 h-7 sm:w-8 sm:h-8 relative z-10 transition-transform duration-200 ${
                        isPlaying ? "scale-110" : ""
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="w-full py-2 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Sonidos
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderCategoryCard("Pedidos Entrantes", "nuevoPedido", nuevoPedidoSounds, Bell)}
        {renderCategoryCard("Tiempo Límite", "tiempoLimite", tiempoLimiteSounds, Clock)}
      </div>
    </div>
  )
}
