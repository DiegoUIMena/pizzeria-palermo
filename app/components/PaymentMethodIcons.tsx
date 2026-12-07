"use client"

import React from "react"

export function MercadoPagoIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Óvalo característico de Mercado Pago */}
      <ellipse cx="18" cy="18" rx="15.5" ry="11.5" stroke="#009EE3" strokeWidth="2.2" fill="#FFFFFF" />
      {/* Apretón de manos minimalista */}
      <path
        d="M9.5 18.2L13.2 14.8C14.1 14 15.4 13.9 16.4 14.5L18.1 15.6C18.8 16 19.6 15.9 20.2 15.3L21.5 14.2C22.4 13.5 23.7 13.6 24.5 14.4L26.6 16.6"
        stroke="#009EE3"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.8 20.1L14.8 22.3C15.9 23.1 17.4 23.1 18.5 22.3L24.2 18.2"
        stroke="#009EE3"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function CashIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      className={`text-emerald-600 ${className}`}
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M11 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8m5-4a5 5 0 1 1-10 0 5 5 0 0 1 10 0"
      />
      <path d="M9.438 11.944c.047.596.518 1.06 1.363 1.116v.44h.375v-.443c.875-.061 1.386-.529 1.386-1.207 0-.613-.43-.992-1.267-1.15l-.55-.105c-.553-.105-.831-.26-.831-.546 0-.318.308-.549.766-.549.49 0 .795.217.855.565h.588c-.052-.568-.472-.996-1.26-1.064v-.442h-.375v.446c-.763.077-1.275.503-1.275 1.113 0 .566.41.933 1.182 1.078l.54.104c.61.115.893.293.893.606 0 .356-.343.61-.854.61-.523 0-.862-.252-.913-.657z" />
      <path d="M14 3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM2 2a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z" />
      <path d="M2 5.5a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5zm0 3a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5m0 2a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 0 1h-1a.5.5 0 0 1-.5-.5m3 0a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 0 1h-1a.5.5 0 0 1-.5-.5m3 0a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 0 1h-1a.5.5 0 0 1-.5-.5m3 0a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 0 1h-1a.5.5 0 0 1-.5-.5" />
    </svg>
  )
}

export function KhipuIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Emblema minimalista Khipu */}
      <rect x="4" y="4" width="28" height="28" rx="8" fill="#6C2BD9" />
      <path
        d="M13 10.5V25.5"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M23 11.2L15.2 18L23.2 25"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="23.5" cy="18" r="1.8" fill="#C4B5FD" />
    </svg>
  )
}
