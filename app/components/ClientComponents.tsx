"use client"

import { usePathname } from "next/navigation"
import ClosedBanner from "./ClosedBanner"
import FloatingOrderTracker from "./FloatingOrderTracker"
import { ChatbotWidget } from "./ChatbotWidget"
import ScrollDownIndicator from "./ScrollDownIndicator"

export function ClientComponents() {
  const pathname = usePathname()
  const isAdminPage = pathname?.startsWith("/admin")

  if (isAdminPage) {
    return null
  }

  return (
    <>
      <ClosedBanner />
      <FloatingOrderTracker />
      <ChatbotWidget />
      <ScrollDownIndicator />
    </>
  )
}

