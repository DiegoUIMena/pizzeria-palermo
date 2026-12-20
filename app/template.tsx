"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"

let hasNavigatedOnce = false

export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isAdmin = pathname?.startsWith("/admin")
  const [showCurtain, setShowCurtain] = useState(false)

  useEffect(() => {
    if (isAdmin) return

    if (!hasNavigatedOnce) {
      hasNavigatedOnce = true
      return
    }

    setShowCurtain(true)
    const timer = window.setTimeout(() => {
      setShowCurtain(false)
    }, 760)

    return () => window.clearTimeout(timer)
  }, [pathname, isAdmin])

  if (isAdmin) {
    return <>{children}</>
  }

  return (
    <>
      {showCurtain && (
        <div
          key={`curtain-${pathname}`}
          aria-hidden="true"
          className="palermo-curtain fixed inset-0 z-[9998] pointer-events-none flex items-center justify-center bg-[#141414] border-b-4 border-pink-500 shadow-[0_10px_35px_rgba(236,72,153,0.45)]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/iconos/logo_blanco.png"
            alt="Pizzería Palermo"
            className="palermo-curtain-logo w-40 sm:w-52 h-auto object-contain select-none"
          />
        </div>
      )}
      <div key={pathname} className="client-page-transition">
        {children}
      </div>
    </>
  )
}
