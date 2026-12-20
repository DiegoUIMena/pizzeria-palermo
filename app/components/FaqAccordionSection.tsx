"use client"

import { useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"

export interface FaqItem {
  id: string
  question: string
  answer: ReactNode
}

export interface FaqCategory {
  title: string
  subtitle?: string
  items: FaqItem[]
}

interface FaqAccordionSectionProps {
  categories: FaqCategory[]
}

export default function FaqAccordionSection({ categories }: FaqAccordionSectionProps) {
  const [openId, setOpenId] = useState<string | null>(categories[0]?.items[0]?.id ?? null)

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id))
  }

  return (
    <div className="space-y-12 sm:space-y-16">
      {categories.map((category) => (
        <section key={category.title} className="space-y-5">
          <div className="flex items-center gap-3">
            <span className="h-7 w-1.5 rounded-full bg-pink-600 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-gray-900 uppercase">
                {category.title}
              </h2>
              {category.subtitle && (
                <p className="text-sm sm:text-base font-normal text-gray-800 mt-0.5">
                  {category.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="divide-y divide-gray-200/80 rounded-2xl border border-gray-200/90 bg-white shadow-sm overflow-hidden">
            {category.items.map((item) => {
              const isOpen = openId === item.id
              const panelId = `faq-panel-${item.id}`
              const buttonId = `faq-btn-${item.id}`

              return (
                <div
                  key={item.id}
                  className={`transition-colors duration-300 ${
                    isOpen ? "bg-pink-50/35" : "bg-white hover:bg-gray-50/70"
                  }`}
                >
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(item.id)}
                    className="w-full px-5 sm:px-8 py-6 sm:py-7 text-left flex items-center justify-between gap-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-500 group"
                  >
                    <span
                      className={`text-lg sm:text-xl md:text-2xl font-bold tracking-tight leading-snug transition-colors duration-300 ${
                        isOpen ? "text-pink-600" : "text-gray-900 group-hover:text-pink-600"
                      }`}
                    >
                      {item.question}
                    </span>

                    <span
                      className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ease-out ${
                        isOpen
                          ? "border-pink-600 bg-pink-600 text-white rotate-180 shadow-sm"
                          : "border-gray-200 bg-gray-50 text-gray-600 group-hover:border-pink-300 group-hover:text-pink-600"
                      }`}
                      aria-hidden="true"
                    >
                      <ChevronDown className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.25]" />
                    </span>
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className={`grid transition-all duration-300 ease-out ${
                      isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="px-5 sm:px-8 pb-7 pt-1 pr-10 sm:pr-16">
                        <div className="text-base sm:text-lg md:text-xl font-light leading-relaxed text-gray-600 whitespace-pre-line">
                          {item.answer}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
