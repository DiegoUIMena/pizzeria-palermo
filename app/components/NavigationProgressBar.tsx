"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"

export default function NavigationProgressBar() {
  const pathname = usePathname()
  const [visible, setVisible] = useState(false)
  const [progress, setProgress] = useState(0)

  const trickleTimerRef = useRef<number | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const safetyTimerRef = useRef<number | null>(null)
  const isNavigatingRef = useRef(false)

  const clearTimers = () => {
    if (trickleTimerRef.current) {
      window.clearInterval(trickleTimerRef.current)
      trickleTimerRef.current = null
    }
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    if (safetyTimerRef.current) {
      window.clearTimeout(safetyTimerRef.current)
      safetyTimerRef.current = null
    }
  }

  const finishProgress = () => {
    clearTimers()
    if (!isNavigatingRef.current) return
    isNavigatingRef.current = false
    setProgress(100)
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 240)
  }

  const startProgress = () => {
    clearTimers()
    isNavigatingRef.current = true
    setVisible(true)
    setProgress(18)

    trickleTimerRef.current = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 86) return prev
        const step = prev < 50 ? 10 : prev < 75 ? 5 : 2
        return Math.min(prev + step, 86)
      })
    }, 180)

    // Seguridad: nunca dejar la barra pegada si la navegación se cancela
    safetyTimerRef.current = window.setTimeout(() => {
      finishProgress()
    }, 5000)
  }

  // Completar barra cuando cambia la ruta
  useEffect(() => {
    finishProgress()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // Detectar clics en enlaces internos del cliente
  useEffect(() => {
    if (pathname?.startsWith("/admin")) return

    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return

      const target = e.target as HTMLElement | null
      const anchor = target?.closest("a") as HTMLAnchorElement | null
      if (!anchor) return

      const href = anchor.getAttribute("href")
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return
      }
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) {
        return
      }

      try {
        const url = new URL(anchor.href, window.location.origin)
        if (url.origin !== window.location.origin) return
        if (url.pathname.startsWith("/admin")) return
        // Solo iniciar si cambia el pathname (no en cambios de query en la misma página)
        if (url.pathname === window.location.pathname) return

        startProgress()
      } catch {
        // Ignorar URLs inválidas
      }
    }

    document.addEventListener("click", handleClick, true)
    return () => {
      document.removeEventListener("click", handleClick, true)
      clearTimers()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  if (pathname?.startsWith("/admin") || !visible) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[9999] h-[3px] pointer-events-none bg-transparent"
    >
      <div
        className="h-full bg-gradient-to-r from-pink-500 via-pink-400 to-fuchsia-500 shadow-[0_0_8px_rgba(236,72,153,0.65)] transition-[width,opacity] duration-200 ease-out"
        style={{
          width: `${progress}%`,
          opacity: progress === 100 ? 0 : 1,
        }}
      />
    </div>
  )
}
