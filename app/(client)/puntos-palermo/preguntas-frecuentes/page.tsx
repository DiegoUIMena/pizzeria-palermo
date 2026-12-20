import type { Metadata } from "next"
import Link from "next/link"
import { Sparkles, ArrowRight } from "lucide-react"
import FaqAccordionSection, { type FaqCategory } from "@/app/components/FaqAccordionSection"

export const metadata: Metadata = {
  title: "Preguntas Frecuentes Puntos Palermo | Palermo Pizzas",
  description:
    "Conoce cómo funciona el programa Puntos Palermo: cómo unirte, cuántos puntos acumulas por compra, vigencia de 90 días y cómo canjear productos gratis.",
}

const PUNTOS_FAQ_CATEGORIES: FaqCategory[] = [
  {
    title: "Sobre el Programa",
    subtitle: "Cómo funciona y cómo empezar a acumular puntos",
    items: [
      {
        id: "que-es-puntos",
        question: "¿Qué es Puntos Palermo?",
        answer:
          "Puntos Palermo es el programa de fidelización gratuito de Palermo Pizzas para clientes registrados en palermopizzas.web.app. Te premia acumulando puntos en cada compra para que luego los canjees por productos gratis de nuestro catálogo.",
      },
      {
        id: "como-unirse",
        question: "¿Cómo me uno al programa?",
        answer:
          "Solo debes crear tu cuenta gratis registrándote en nuestro sitio web. Verás que al registrarte aparecerá el ícono de Puntos Palermo al lado del ícono de tu usuario. Debes dirigirte a la pantalla de Puntos Palermo y habilitar por única vez tu cuenta para acumular Puntos Palermo ingresando el número de tu RUT y listo. Una vez activada, desde tu primera compra con sesión iniciada comenzarás a acumular puntos automáticamente. Las compras realizadas en modo invitado no acumulan Puntos Palermo.",
      },
      {
        id: "por-que-rut",
        question: "¿Por qué debo ingresar mi RUT para activar Puntos Palermo?",
        answer:
          "El RUT se solicita por única vez para vincular tu cuenta de Puntos Palermo de forma personal e intransferible. Esto nos permite proteger tu saldo para que solo tú puedas acumular y canjear tus puntos, evitar cuentas duplicadas manteniendo el programa justo para todos, y validar tu identidad rápidamente si necesitas soporte con un pedido o canje. Tus datos son confidenciales y se utilizan únicamente para el funcionamiento del programa.",
      },
      {
        id: "cuantos-puntos",
        question: "¿Cuántos puntos acumulo por cada compra?",
        answer:
          "Acumulas 1 Punto Palermo por cada $1.000 de compra en tus pedidos realizados con tu cuenta registrada.",
      },
      {
        id: "cuando-acreditan",
        question: "¿Cuándo se acreditan mis puntos en la cuenta?",
        answer:
          "En compras pagadas online (tarjeta o transferencia confirmada), los puntos se acreditan al aprobarse el pago. En pedidos pagados en efectivo, los puntos se suman automáticamente cuando el pedido es marcado como Entregado.",
      },
    ],
  },
  {
    title: "Canjes y Vigencia",
    subtitle: "Cómo usar tus puntos y cuánto tiempo duran",
    items: [
      {
        id: "como-canjear",
        question: "¿Cómo canjeo mis Puntos Palermo?",
        answer:
          "Inicia sesión, ingresa a tu sección Puntos Palermo y elige el producto disponible en el catálogo de canjes. Al confirmar el canje, se descuentan los puntos correspondientes y el producto se agrega directamente a tu carrito con costo $0.",
      },
      {
        id: "vigencia-puntos",
        question: "¿Los Puntos Palermo tienen fecha de vencimiento?",
        answer:
          "Sí. Cada acumulación de puntos tiene una vigencia de 90 días corridos desde la fecha en que fue generada. Al momento de canjear, el sistema utiliza automáticamente los puntos más antiguos primero.",
      },
      {
        id: "ver-saldo-historial",
        question: "¿Dónde puedo revisar mi saldo y el historial de mis puntos?",
        answer:
          "Iniciando sesión y entrando a Puntos Palermo en tu perfil podrás consultar tu saldo vigente, el historial detallado de puntos acumulados y canjeados, y todos los productos disponibles para canje.",
      },
      {
        id: "transferibles-dinero",
        question: "¿Los puntos son transferibles o canjeables por dinero?",
        answer:
          "No. Los Puntos Palermo son personales e intransferibles, no pueden cederse a otras cuentas ni canjearse por dinero en efectivo; solo son válidos para productos del catálogo de canje vigente.",
      },
      {
        id: "anulacion-reembolso",
        question: "¿Qué pasa con mis puntos si se anula o reembolsa un pedido?",
        answer:
          "Si un pedido es cancelado o reembolsado, los puntos generados por esa compra se ajustan automáticamente para mantener tu saldo actualizado.",
      },
    ],
  },
]

export default function PuntosPalermoFaqPage() {
  return (
    <main className="min-h-screen py-12 sm:py-16 px-4 sm:px-6 lg:px-8 bg-transparent antialiased">
      <div className="max-w-4xl mx-auto space-y-12">
        {/* Hero visual */}
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1a1a1a] via-gray-900 to-pink-950 p-8 sm:p-12 text-white shadow-lg border border-pink-500/20">
          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-pink-500/20 border border-pink-400/30 px-4 py-1.5 text-xs sm:text-sm font-semibold tracking-wide uppercase text-pink-200">
              <Sparkles className="h-4 w-4 text-pink-400" />
              Programa de Fidelización
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Preguntas Frecuentes <span className="text-pink-400">Puntos Palermo</span>
            </h1>
            <p className="text-base sm:text-xl font-light text-gray-200 leading-relaxed">
              Acumula 1 punto por cada $1.000 en tus compras registradas y canjéalos por tus favoritos a costo $0.
            </p>
            <div className="pt-2">
              <Link
                href="/perfil/puntos"
                className="inline-flex items-center gap-2 rounded-full bg-pink-600 px-6 py-3 text-sm sm:text-base font-semibold text-white shadow-md hover:bg-pink-500 transition-colors"
              >
                Ir a mis Puntos Palermo
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
          <div
            className="pointer-events-none absolute -right-12 -bottom-12 h-60 w-60 rounded-full bg-pink-500/20 blur-3xl"
            aria-hidden="true"
          />
        </header>

        {/* Acordeones por categoría */}
        <FaqAccordionSection categories={PUNTOS_FAQ_CATEGORIES} />

        {/* Enlace cruzado a Ayuda general */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-gray-900">
              ¿Buscas ayuda sobre pedidos, delivery o pagos?
            </h3>
            <p className="text-sm sm:text-base font-light text-gray-600 mt-1">
              Visita nuestra sección general de Preguntas Frecuentes.
            </p>
          </div>
          <Link
            href="/preguntas-frecuentes"
            className="inline-flex items-center gap-2 rounded-full border border-pink-600 px-6 py-3 text-sm sm:text-base font-semibold text-pink-600 hover:bg-pink-50 transition-colors shrink-0"
          >
            Ver Preguntas Frecuentes
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Bloque de contacto */}
        <footer className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 text-center shadow-sm space-y-4">
          <h3 className="text-xl sm:text-2xl font-bold text-gray-900">
            ¿Necesitas ayuda con tus puntos?
          </h3>
          <p className="text-base sm:text-lg font-light text-gray-600 max-w-xl mx-auto">
            Escríbenos a través de nuestro formulario de contacto y revisaremos tu cuenta o canje a la brevedad.
          </p>
          <div className="flex items-center justify-center pt-2">
            <Link
              href="/contacto"
              className="inline-flex items-center gap-2 rounded-full bg-pink-600 px-7 py-3.5 text-sm sm:text-base font-semibold text-white shadow-sm hover:bg-pink-700 transition-colors"
            >
              Ir al formulario de contacto
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </footer>
      </div>
    </main>
  )
}
