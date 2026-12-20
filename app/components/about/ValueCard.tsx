"use client"

import React from "react"

interface ValueCardProps {
  iconPath: string
  title: string
  description: string
}

export default function ValueCard({ iconPath, title, description }: ValueCardProps) {
  return (
    <div className="flex flex-row lg:flex-col items-center sm:items-start lg:items-center lg:text-center gap-4 lg:gap-5 p-2 lg:p-4 w-full min-w-0 transition-transform duration-300 hover:scale-[1.02]">
      
      {/* Pictograma SVG Rosa */}
      <div className="w-28 h-28 sm:w-32 sm:h-32 lg:w-28 lg:h-28 xl:w-32 xl:h-32 flex-shrink-0 flex items-center justify-center bg-gray-50 rounded-2xl p-3.5 sm:p-4 border border-gray-100/50 shadow-sm">
        <img
          src={iconPath}
          alt={title}
          className="w-full h-full object-contain"
        />
      </div>

      {/* Textos */}
      <div className="flex-1 min-w-0 flex flex-col justify-center lg:items-center">
        <h3 className="font-extrabold text-sm sm:text-base text-gray-900 tracking-tight leading-snug uppercase mb-1.5 break-words">
          {title}
        </h3>
        <p className="text-gray-500 text-xs sm:text-sm leading-relaxed font-medium">
          {description}
        </p>
      </div>

    </div>
  )
}
