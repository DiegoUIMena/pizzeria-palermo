import type { Metadata } from "next"
import Link from "next/link"
import { HelpCircle, ArrowRight } from "lucide-react"
import FaqAccordionSection, { type FaqCategory } from "@/app/components/FaqAccordionSection"

export const metadata: Metadata = {
  title: "Preguntas Frecuentes | Palermo Pizzas",
  description:
    "Resuelve tus dudas sobre pedidos online, delivery, retiro en local, medios de pago, anulaciones y privacidad en Palermo Pizzas.",
}

const FAQ_CATEGORIES: FaqCategory[] = [
  {
    title: "Pedidos y Menú",
    subtitle: "Cómo comprar y personalizar tus pizzas en nuestra plataforma",
    items: [
      {
        id: "cuenta-obligatoria",
        question: "¿Necesito crear una cuenta para comprar?",
        answer:
          "No es obligatorio. Puedes comprar como invitado ingresando tu nombre, celular y correo electrónico, o crear una cuenta gratis para guardar tus direcciones, revisar tu historial y acumular Puntos Palermo en cada pedido.",
      },
      {
        id: "armar-pizza-duo",
        question: "¿Puedo armar mi propia pizza o pedir mitad y mitad?",
        answer:
          "Sí. En nuestra sección Arma tu Pizza puedes crear tu combinación personalizada o elegir la opción Dúo (mitad y mitad) combinando variedades e ingredientes disponibles. Algunas especialidades como 4 Estaciones mantienen receta fija.",
      },
      {
        id: "minimo-compra",
        question: "¿Cuál es el monto mínimo de compra para Delivery?",
        answer:
          "No existe monto mínimo de compra requerido para el servicio de Delivery. Todos los precios publicados en nuestro sitio web incluyen IVA.",
      },
      {
        id: "propina-servicio",
        question: "¿Se cobra propina o porcentaje de servicio?",
        answer:
          "No aplicamos ningún porcentaje de servicio en la facturación. La propina es 100% voluntaria y queda sujeta exclusivamente a la decisión de cada cliente.",
      },
    ],
  },
  {
    title: "Delivery, Cobertura y Retiro",
    subtitle: "Zonas de reparto, tiempos estimados y seguimiento en vivo",
    items: [
      {
        id: "cobertura-tarifa",
        question: "¿Cómo sé si llegan a mi dirección y cuánto cuesta el despacho?",
        answer:
          "Al seleccionar Delivery en el carrito e ingresar tu dirección en la sección 'Dirección de entrega', el sistema valida automáticamente si estás dentro de nuestra zona de reparto y te informa la tarifa exacta antes de confirmar tu compra.",
      },
      {
        id: "fuera-cobertura",
        question: "¿Qué hago si mi dirección está fuera de la zona de reparto?",
        answer:
          "Si te encuentras fuera de nuestra área de cobertura de delivery, siempre puedes realizar tu pedido en línea seleccionando la opción 'Retiro en local' y pasar a buscarlo directamente en nuestro mostrador.",
      },
      {
        id: "tiempos-seguimiento",
        question: "¿Cuánto demora mi pedido y cómo puedo seguir su avance?",
        answer:
          "Los tiempos de entrega pueden variar según la demanda del momento, la cantidad de productos y las condiciones climáticas. Puedes seguir el estado en vivo de tu pedido (Recibido, Confirmado, En preparación, Listo o En camino) desde 'Mis compras' si estás registrado, o desde el seguimiento en vivo exclusivo de tu pedido si compraste como invitado.",
      },
      {
        id: "direccion-erronea",
        question: "¿Qué pasa si ingresé mal mi dirección de entrega?",
        answer:
          "Es responsabilidad del cliente entregar una dirección completa y con referencias claras. Si no es posible concretar la entrega por datos erróneos, podremos contactarte y una nueva coordinación de despacho podrá estar sujeta al cobro de un nuevo servicio de delivery.",
      },
    ],
  },
  {
    title: "Medios de Pago",
    subtitle: "Opciones disponibles para pagar online o al recibir",
    items: [
      {
        id: "medios-pago",
        question: "¿Qué métodos de pago aceptan?",
        answer:
          "Aceptamos tarjetas de débito y crédito a través de Mercado Pago, transferencia bancaria y efectivo.",
      },
      {
        id: "pago-efectivo",
        question: "Si pago en efectivo, ¿debo indicar con cuánto voy a pagar?",
        answer:
          "Solo cuando eliges Delivery te pedimos indicar con cuánto vas a pagar para que el repartidor lleve tu vuelto exacto. Si eliges Retiro en local, no es necesario: pagas directamente en caja al retirar tu pedido.",
      },
    ],
  },
  {
    title: "Anulaciones, Postventa y Privacidad",
    subtitle: "Cambios, devoluciones y cuidado de tus datos personales",
    items: [
      {
        id: "anular-pedido",
        question: "¿Puedo anular o modificar mi pedido después de confirmarlo?",
        answer:
          "De acuerdo con nuestros Términos y Condiciones, puedes solicitar la anulación parcial o total dentro de un plazo máximo de 5 minutos desde la confirmación, llamando directamente al local.",
      },
      {
        id: "postventa-devoluciones",
        question: "¿Qué hago si tuve un problema con mi pedido o un cobro duplicado?",
        answer:
          "Comunícate de inmediato con nuestro servicio al cliente escribiendo al WhatsApp +56 9 7199 5481 o a través de nuestra sección de Contacto en el sitio web. Para evaluar cambios o compensaciones, coordinaremos el retiro del producto o solicitaremos respaldo fotográfico según corresponda.",
      },
      {
        id: "privacidad-datos",
        question: "¿Cómo protegen mis datos personales?",
        answer:
          "Tratamos tus datos conforme a la Ley N.º 19.628 y la Ley N.º 19.496 exclusivamente para gestionar tus pedidos, despachos y beneficios. Puedes solicitar la modificación o eliminación de tus datos en cualquier momento a través de nuestra sección de Contacto en el sitio web.",
      },
    ],
  },
  {
    title: "Empresas y Presupuestos",
    subtitle: "Pedidos corporativos, eventos, facturación y propuestas a medida",
    items: [
      {
        id: "empresas-servicio",
        question: "¿Palermo ofrece servicios de venta de pizzas a empresas?",
        answer:
          "¡Sí! En Pizzería Palermo también ofrecemos servicios de venta de pizzas para empresas, instituciones y organizaciones. Contamos con alternativas para pedidos corporativos, reuniones, eventos y otras actividades empresariales. Si necesitas una solución gastronómica para tu empresa, podemos preparar una propuesta adaptada a tus requerimientos.",
      },
      {
        id: "empresas-facturas",
        question: "¿Palermo emite facturas por los pedidos de empresas?",
        answer:
          "¡Sí! Emitimos factura para los servicios y pedidos empresariales que lo requieran. Solo debes indicarnos esta necesidad al momento de solicitar tu presupuesto o coordinar tu pedido.",
      },
      {
        id: "empresas-presupuesto",
        question: "¿Cómo puedo solicitar un presupuesto para mi empresa?",
        answer: (
          <div className="space-y-3">
            <p>Puedes solicitar un presupuesto a través de cualquiera de nuestros canales de contacto:</p>
            <ul className="list-disc pl-6 space-y-1.5">
              <li>
                <Link
                  href="/contacto"
                  className="font-semibold text-pink-600 underline underline-offset-2 hover:text-pink-700 transition-colors"
                >
                  Página de contacto
                </Link>
                : desde nuestro sitio web, recuerda seleccionar en tipo de mensaje{" "}
                <span className="font-medium text-gray-800">&quot;Presupuesto&quot;</span>.
              </li>
              <li>
                Correo electrónico:{" "}
                <a
                  href="mailto:palermopizzas.cl@gmail.com"
                  className="font-medium text-pink-600 hover:text-pink-700 underline underline-offset-2 transition-colors"
                >
                  palermopizzas.cl@gmail.com
                </a>
              </li>
              <li>
                WhatsApp:{" "}
                <a
                  href="https://wa.me/56971995481"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-pink-600 hover:text-pink-700 underline underline-offset-2 transition-colors"
                >
                  +56 9 7199 5481
                </a>
              </li>
            </ul>
            <p>
              Cuéntanos qué necesitas, la cantidad de personas o pizzas, la fecha y cualquier requerimiento especial.
              Nuestro equipo evaluará tu solicitud y te responderá con una propuesta.
            </p>
          </div>
        ),
      },
    ],
  },
]

export default function PreguntasFrecuentesPage() {
  return (
    <main className="min-h-screen py-12 sm:py-16 px-4 sm:px-6 lg:px-8 bg-transparent antialiased">
      <div className="max-w-4xl mx-auto space-y-12">
        {/* Hero visual */}
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pink-600 via-pink-500 to-rose-500 p-8 sm:p-12 text-white shadow-lg">
          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs sm:text-sm font-semibold tracking-wide uppercase backdrop-blur-sm">
              <HelpCircle className="h-4 w-4" />
              Centro de Ayuda
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Preguntas Frecuentes
            </h1>
            <p className="text-base sm:text-xl font-light text-pink-50 leading-relaxed">
              Todo lo que necesitas saber sobre tus pedidos, delivery, medios de pago y atención en Palermo Pizzas.
            </p>
          </div>
          <div
            className="pointer-events-none absolute -right-12 -bottom-12 h-56 w-56 rounded-full bg-white/10 blur-2xl"
            aria-hidden="true"
          />
        </header>

        {/* Acordeones por categoría */}
        <FaqAccordionSection categories={FAQ_CATEGORIES} />

        {/* Enlace cruzado a Puntos Palermo */}
        <div className="rounded-2xl border border-pink-200 bg-pink-50/70 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-gray-900">
              ¿Tienes dudas sobre Puntos Palermo?
            </h3>
            <p className="text-sm sm:text-base font-light text-gray-600 mt-1">
              Revisa cómo acumular, revisar tu vigencia y canjear productos gratis en nuestro programa de fidelización.
            </p>
          </div>
          <Link
            href="/puntos-palermo/preguntas-frecuentes"
            className="inline-flex items-center gap-2 rounded-full bg-pink-600 px-6 py-3 text-sm sm:text-base font-semibold text-white shadow-sm hover:bg-pink-700 transition-colors shrink-0"
          >
            Ver FAQ Puntos Palermo
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Bloque de contacto */}
        <footer className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 text-center shadow-sm space-y-4">
          <h3 className="text-xl sm:text-2xl font-bold text-gray-900">
            ¿No encontraste lo que buscabas?
          </h3>
          <p className="text-base sm:text-lg font-light text-gray-600 max-w-xl mx-auto">
            Escríbenos a través de nuestro formulario de contacto y te responderemos a la brevedad.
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
          <div className="pt-4 text-xs sm:text-sm text-gray-400 flex flex-wrap justify-center gap-4">
            <Link href="/terminos" className="hover:text-pink-600 transition-colors">
              Términos y Condiciones
            </Link>
            <span>•</span>
            <Link href="/privacidad" className="hover:text-pink-600 transition-colors">
              Política de Privacidad
            </Link>
          </div>
        </footer>
      </div>
    </main>
  )
}
