export interface GuestOrderSession {
  orderId: string
  orderNumber: number | string
  accessToken: string
  createdAt: string
}

const SESSION_STORAGE_KEY = 'guestOrderSession'
const LEGACY_LOCAL_STORAGE_KEY = 'guestTrackingData'

/**
 * Guarda la sesión de seguimiento de invitado estrictamente aislada por pestaña/ventana
 * usando sessionStorage (nunca localStorage) para evitar contaminación cruzada entre
 * ventanas incógnito o pestañas compartidas.
 */
export function saveGuestOrderSession(session: {
  orderId: string
  orderNumber: number | string
  accessToken: string
}): void {
  if (typeof window === 'undefined') return
  if (!session.orderId || !session.accessToken) return

  const payload: GuestOrderSession = {
    orderId: session.orderId,
    orderNumber: session.orderNumber,
    accessToken: session.accessToken,
    createdAt: new Date().toISOString(),
  }

  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload))
    // Limpiar cualquier dato legado en localStorage que pudiera causar fugas entre pestañas
    window.localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY)
    window.dispatchEvent(new Event('guestOrderCreated'))
  } catch {
    // Ignorar errores de cuota o privacidad del navegador
  }
}

export function getGuestOrderSession(): GuestOrderSession | null {
  if (typeof window === 'undefined') return null

  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      typeof parsed?.orderId === 'string' &&
      parsed.orderId.trim() &&
      typeof parsed?.accessToken === 'string' &&
      parsed.accessToken.trim()
    ) {
      return {
        orderId: parsed.orderId.trim(),
        orderNumber: parsed.orderNumber ?? '',
        accessToken: parsed.accessToken.trim(),
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      }
    }
    return null
  } catch {
    return null
  }
}

export function clearGuestOrderSession(): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
    window.localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY)
    window.dispatchEvent(new Event('guestOrderCleared'))
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function buildGuestTrackingUrl(orderId: string, accessToken: string): string {
  return `/seguimiento-pedido/guest?orderId=${encodeURIComponent(orderId)}&accessToken=${encodeURIComponent(accessToken)}`
}
