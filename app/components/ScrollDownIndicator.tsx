"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"

const SCROLL_HINT_ROUTES = new Set([
  "/",
  "/armar-pizza-nueva",
  "/nosotros",
  "/locales",
  "/contacto",
  "/preguntas-frecuentes",
  "/puntos-palermo/preguntas-frecuentes",
  "/terminos",
  "/privacidad",
  "/perfil",
  "/perfil/puntos",
  "/pedidos",
])

export default function ScrollDownIndicator() {
  const pathname = usePathname()
  const [hasScrolled, setHasScrolled] = useState(false)
  const baselineScrollYRef = useRef(0)

  const shouldShowOnRoute = Boolean(pathname && SCROLL_HINT_ROUTES.has(pathname))

  useEffect(() => {
    if (!shouldShowOnRoute) return

    let hashTimer: ReturnType<typeof setTimeout> | null = null

    if (
      typeof window !== "undefined" &&
      (window.location.hash === "#promo-section" || window.location.hash === "#nuestro-local")
    ) {
      // Al llegar a una sección con ancla (#promo-section o #nuestro-local), mostrar el indicador desde esa posición
      hashTimer = setTimeout(() => {
        baselineScrollYRef.current = window.scrollY
        setHasScrolled(false)
      }, 1100)
    } else {
      baselineScrollYRef.current = 0
      setHasScrolled(window.scrollY > 30)
    }

    const handleScroll = () => {
      if (window.scrollY > baselineScrollYRef.current + 30) {
        setHasScrolled(true)
      }
    }

    const handleShowHint = () => {
      baselineScrollYRef.current = window.scrollY
      setHasScrolled(false)
    }

    window.addEventListener("scroll", handleScroll, { passive: true })
    window.addEventListener("palermo:show-scroll-hint", handleShowHint)
    return () => {
      if (hashTimer) clearTimeout(hashTimer)
      window.removeEventListener("scroll", handleScroll)
      window.removeEventListener("palermo:show-scroll-hint", handleShowHint)
    }
  }, [pathname, shouldShowOnRoute])

  if (!shouldShowOnRoute) return null

  const handleClick = () => {
    setHasScrolled(true)
    window.scrollBy({
      top: Math.round(window.innerHeight * 0.72),
      behavior: "smooth",
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Desplazar hacia abajo para ver más contenido"
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center justify-center rounded-full p-2 transition-all duration-500 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 ${
        hasScrolled
          ? "opacity-0 translate-y-4 pointer-events-none"
          : "opacity-95 hover:opacity-100 pointer-events-auto"
      }`}
    >
      <span
        aria-hidden="true"
        className="block w-14 h-14 sm:w-16 sm:h-16 bg-[#e21b70] animate-bounce drop-shadow-md"
        style={{
          WebkitMaskImage: "url('/iconos/down.svg')",
          maskImage: "url('/iconos/down.svg')",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center",
          maskPosition: "center",
          WebkitMaskSize: "contain",
          maskSize: "contain",
        }}
      />
    </button>
  )
}
