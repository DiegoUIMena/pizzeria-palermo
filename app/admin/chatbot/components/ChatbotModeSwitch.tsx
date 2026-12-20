"use client"

import { useEffect, useState } from "react"
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore"
import { adminDb as db } from "@/lib/firebase-admin-client"
import { Switch } from "@/components/ui/switch"
import { Sparkles, Wrench, Loader2 } from "lucide-react"

export type ChatbotMode = "ai" | "manual"

const CHATBOT_CONFIG_DOC_PATH = ["tenants", "pizzeria-palermo"] as const

export function ChatbotModeSwitch() {
  const [mode, setMode] = useState<ChatbotMode>("manual")
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const configRef = doc(db, ...CHATBOT_CONFIG_DOC_PATH)
    const unsubscribe = onSnapshot(
      configRef,
      (snapshot) => {
        const data = snapshot.data()
        const currentMode: ChatbotMode = data?.chatbotMode === "ai" ? "ai" : "manual"
        setMode(currentMode)
        setLoading(false)
      },
      (err) => {
        console.error("Error escuchando chatbotMode en Firestore:", err)
        setError("No se pudo leer el modo del chatbot.")
        setLoading(false)
      }
    )

    return () => unsubscribe()
  }, [])

  const handleToggleMode = async (checked: boolean) => {
    if (updating) return
    const nextMode: ChatbotMode = checked ? "ai" : "manual"
    const previousMode = mode

    setUpdating(true)
    setError(null)
    setMode(nextMode)

    try {
      const configRef = doc(db, ...CHATBOT_CONFIG_DOC_PATH)
      await setDoc(
        configRef,
        {
          chatbotMode: nextMode,
          chatbotModeUpdatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    } catch (err) {
      console.error("Error actualizando chatbotMode:", err)
      setMode(previousMode)
      setError("Error al actualizar el modo del chatbot. Verifica permisos de administrador.")
    } finally {
      setUpdating(false)
    }
  }

  const isAiMode = mode === "ai"

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        isAiMode
          ? "bg-purple-50/70 border-purple-200"
          : "bg-gray-50 border-gray-200"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              isAiMode
                ? "bg-purple-600 text-white"
                : "bg-gray-200 text-gray-700"
            }`}
          >
            {isAiMode ? (
              <Sparkles className="w-5 h-5" />
            ) : (
              <Wrench className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-gray-900">
                Motor del Chatbot (Híbrido IA / Manual)
              </h3>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  isAiMode
                    ? "bg-purple-100 text-purple-800"
                    : "bg-gray-200 text-gray-700"
                }`}
              >
                {isAiMode ? "Modo IA · Palermito (Gemini 1.5 Flash)" : "Modo Manual · Reglas locales"}
              </span>
            </div>
            <p className="text-xs text-gray-600 mt-1">
              {isAiMode
                ? "Activo con Genkit (gemini-1.5-flash, máx. 150 tokens). Palermito guía a los clientes en Delivery y Armar Pizza."
                : "Usa las respuestas preestablecidas sin consumir tokens de IA (costo $0 en LLM)."}
            </p>
            {error && (
              <p className="text-xs text-red-600 font-medium mt-1">{error}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
          {(loading || updating) && (
            <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
          )}
          <span className="text-xs font-medium text-gray-600">Manual</span>
          <Switch
            checked={isAiMode}
            onCheckedChange={handleToggleMode}
            disabled={loading || updating}
            aria-label="Cambiar modo del chatbot entre Manual e IA"
          />
          <span className="text-xs font-semibold text-purple-700">IA</span>
        </div>
      </div>
    </div>
  )
}
