export interface AdminSoundOption {
  id: string
  filename: string
  src: string
}

export interface AdminSoundConfig {
  nuevoPedido: string
  tiempoLimite: string
}

export const ADMIN_SOUNDS_STORAGE_KEY = "palermo_admin_sound_config"
export const ADMIN_SOUNDS_UPDATED_EVENT = "palermo:admin-sounds-updated"

const MAX_SOUND_INDEX = 10

function buildCandidates(prefix: "nuevo_pedido" | "tiempo_limite"): AdminSoundOption[] {
  const list: AdminSoundOption[] = [
    { id: prefix, filename: `${prefix}.mp3`, src: `/sounds/${prefix}.mp3` },
  ]
  for (let i = 1; i <= MAX_SOUND_INDEX; i++) {
    list.push({
      id: `${prefix}${i}`,
      filename: `${prefix}${i}.mp3`,
      src: `/sounds/${prefix}${i}.mp3`,
    })
  }
  return list
}

export const DEFAULT_ADMIN_SOUND_CONFIG: AdminSoundConfig = {
  nuevoPedido: "/sounds/nuevo_pedido.mp3",
  tiempoLimite: "/sounds/tiempo_limite.mp3",
}

/**
 * Verifica dinámicamente qué archivos .mp3 existen realmente en /public/sounds/
 * para un prefijo dado ("nuevo_pedido" o "tiempo_limite").
 */
export async function discoverAvailableSounds(
  prefix: "nuevo_pedido" | "tiempo_limite"
): Promise<AdminSoundOption[]> {
  if (typeof window === "undefined") return []
  const candidates = buildCandidates(prefix)

  const checks = await Promise.all(
    candidates.map(async (item) => {
      try {
        const res = await fetch(item.src, { method: "HEAD", cache: "no-store" })
        const contentType = res.headers.get("content-type") || ""
        if (res.ok && !contentType.includes("text/html")) {
          return item
        }
        return null
      } catch {
        return null
      }
    })
  )

  return checks.filter((item): item is AdminSoundOption => item !== null)
}

export function pickRandomSound(sounds: AdminSoundOption[], fallback: string): string {
  if (!sounds.length) return fallback
  const index = Math.floor(Math.random() * sounds.length)
  return sounds[index].src
}

export function getAdminSoundConfig(): AdminSoundConfig {
  if (typeof window === "undefined") return DEFAULT_ADMIN_SOUND_CONFIG
  try {
    const raw = localStorage.getItem(ADMIN_SOUNDS_STORAGE_KEY)
    if (!raw) return DEFAULT_ADMIN_SOUND_CONFIG
    const parsed = JSON.parse(raw) as Partial<AdminSoundConfig>
    return {
      nuevoPedido: parsed.nuevoPedido || DEFAULT_ADMIN_SOUND_CONFIG.nuevoPedido,
      tiempoLimite: parsed.tiempoLimite || DEFAULT_ADMIN_SOUND_CONFIG.tiempoLimite,
    }
  } catch {
    return DEFAULT_ADMIN_SOUND_CONFIG
  }
}

export function saveAdminSoundConfig(next: AdminSoundConfig): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(ADMIN_SOUNDS_STORAGE_KEY, JSON.stringify(next))
    window.dispatchEvent(new CustomEvent(ADMIN_SOUNDS_UPDATED_EVENT, { detail: next }))
  } catch {
    // Ignorar errores de almacenamiento
  }
}

/**
 * Valida la configuración guardada contra los archivos realmente existentes.
 * Si el archivo seleccionado fue eliminado, asigna automáticamente otro al azar
 * de la misma categoría y lo persiste.
 */
export async function syncAdminSoundConfigWithAvailable(): Promise<{
  config: AdminSoundConfig
  nuevoPedidoSounds: AdminSoundOption[]
  tiempoLimiteSounds: AdminSoundOption[]
}> {
  const [nuevoPedidoSounds, tiempoLimiteSounds] = await Promise.all([
    discoverAvailableSounds("nuevo_pedido"),
    discoverAvailableSounds("tiempo_limite"),
  ])

  const current = getAdminSoundConfig()
  let nextNuevo = current.nuevoPedido
  let nextLimite = current.tiempoLimite
  let changed = false

  if (
    nuevoPedidoSounds.length > 0 &&
    !nuevoPedidoSounds.some((s) => s.src === current.nuevoPedido)
  ) {
    nextNuevo = pickRandomSound(nuevoPedidoSounds, DEFAULT_ADMIN_SOUND_CONFIG.nuevoPedido)
    changed = true
  }

  if (
    tiempoLimiteSounds.length > 0 &&
    !tiempoLimiteSounds.some((s) => s.src === current.tiempoLimite)
  ) {
    nextLimite = pickRandomSound(tiempoLimiteSounds, DEFAULT_ADMIN_SOUND_CONFIG.tiempoLimite)
    changed = true
  }

  const resolved: AdminSoundConfig = {
    nuevoPedido: nextNuevo,
    tiempoLimite: nextLimite,
  }

  if (changed) {
    saveAdminSoundConfig(resolved)
  }

  return {
    config: resolved,
    nuevoPedidoSounds,
    tiempoLimiteSounds,
  }
}
