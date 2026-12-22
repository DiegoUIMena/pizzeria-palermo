import { useEffect, useMemo, useState } from 'react'
import { listenToAllOrders, type Order } from '@/lib/orders'
import { collection, getDocs, orderBy, query, limit } from 'firebase/firestore'
import { adminDb as db } from '@/lib/firebase-admin-client'
import { listenIngredientes, type Ingrediente } from '@/lib/inventory'
import { addDays, subDays, startOfDay, isWithinInterval, format, subWeeks, subMonths } from 'date-fns'
import { es } from 'date-fns/locale'

export type Periodo = 'semana' | 'mes' | 'trimestre' | 'anual'

interface KPIStats {
  ventasTotal: number
  ventasCrecimiento: number
  ticketPromedio: number
  ticketCrecimiento: number
  clientesNuevos: number
  clientesCrecimiento: number
  tiempoEntrega: number // minutos promedio
  tiempoEntregaCrecimiento: number
}

export interface SalesPoint { label: string; value: number }
export interface ProductShare { name: string; value: number }
export interface TopProduct { nombre: string; unidades: number; porcentaje: number }
export interface InventoryItem { id: string; nombre: string; stockActual: number; stockMinimo: number; stockMaximo?: number }
export interface ClientesPoint { month: string; nuevos: number; total: number }

interface VentasResumen {
  ventas: number
  ventasCrecimiento: number
  pedidos: number
  pedidosCrecimiento: number
  ticket: number
  ticketCrecimiento: number
}

interface ClientesResumen {
  activos: number
  activosCrecimiento: number
  retencion: number
  retencionCrecimiento: number
  valorCliente: number
  valorClienteCrecimiento: number
}

interface ClientesSegmentacion {
  frecuencia: { label: string; porcentaje: number; count: number }[]
  ticket: { label: string; porcentaje: number; count: number }[]
}

interface UseAdminReportsReturn {
  orders: Order[]
  loading: boolean
  error: string | null
  kpis: KPIStats
  getSalesSeries: (periodo: Periodo, opts?: { month?: number; year?: number; granularity?: 'daily'|'weekly'|'monthly' }) => SalesPoint[]
  getProductShare: (periodo: Periodo) => ProductShare[]
  inventory: InventoryItem[]
  clientesSeries: ClientesPoint[]
  getTopProducts: (periodo: Periodo) => TopProduct[]
  getVentasResumen: (periodo: Periodo) => VentasResumen
  getCriticalInventory: () => InventoryItem[]
  getHighRotationInventory: () => (InventoryItem & { rotacion: 'Alta' | 'Media' | 'Baja' })[]
  getClientesResumen: (periodo: Periodo) => ClientesResumen
  getClientesSegmentacion: (periodo: Periodo) => ClientesSegmentacion
}

// Robust conversion from stored timestamp to JS Date.
// Accepts ISO strings, Date objects, Firestore Timestamp (has toDate()),
// or plain objects with 'seconds' (unix seconds).
const toDate = (v?: any): Date | null => {
  if (!v && v !== 0) return null
  // Date instance
  if (v instanceof Date) return v
  // ISO string
  if (typeof v === 'string') {
    const d = new Date(v)
    return isNaN(d.getTime()) ? null : d
  }
  // Firestore Timestamp (has toDate)
  if (typeof v === 'object') {
    if (typeof v.toDate === 'function') {
      try {
        const d = v.toDate()
        return d instanceof Date && !isNaN(d.getTime()) ? d : null
      } catch (e) {
        return null
      }
    }
    // Plain object with seconds / nanoseconds
    if (typeof v.seconds === 'number') {
      return new Date(v.seconds * 1000)
    }
  }
  return null
}

const currencyRound = (v: number) => Math.round(v)

// Validar si una orden está efectivamente pagada (excluye cancelados, rechazados, fallidos y pendientes)
export const isOrderPaid = (o: Order): boolean => {
  // 1. Excluir pedidos cancelados, pagos rechazados, fallidos y reembolsados
  if (o.estado === "Cancelado" || o.estado === "Pago Rechazado") return false
  if ((o as any).paymentStatus === "cancelled" || (o as any).paymentStatus === "failed" || (o as any).paymentStatus === "refunded") return false
  if (o.webpay?.status === "rejected") return false

  // 2. Excluir pedidos en standby de efectivo delivery o explícitamente en Pago Pendiente
  if ((o as any).deliveryCashPending === true || o.estado === "Pago Pendiente") return false

  // 3. Pagado confirmado (prioridad sobre metodoPago === "Por Pagar" en pedidos ya cobrados)
  if (o.paymentStatus === "paid") return true

  // 4. Excluir pedidos pendientes de pago no confirmados
  if (o.paymentStatus === "pending" || o.metodoPago === "Por Pagar") return false

  // 5. Pedidos históricos ya entregados sin paymentStatus explícito (Efectivo, Transferencia, Webpay)
  if (o.estado === "Entregado") return true

  return false
}

export function useAdminReports(): UseAdminReportsReturn {
  const [orders, setOrders] = useState<Order[]>([])
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const unsub = listenToAllOrders((all) => {
      setOrders(all)
      // Diagnostic logging in non-production to help debug missing "Actual" series
      try {
        if (process.env.NODE_ENV !== 'production') {
          const sample = all.slice(0, 5).map(o => ({ id: o.id, created: o.timestamps?.created }))
          // eslint-disable-next-line no-console
          console.log('[useAdminReports] received orders:', all.length, 'sample timestamps:', sample)
        }
      } catch (err) {
        // ignore logging errors
      }
      setLoading(false)
    })
    return () => unsub()
  }, [])

  // Listener en tiempo real para ingredientes (sustituye colección legacy 'inventory')
  useEffect(() => {
    const unsub = listenIngredientes((ings: Ingrediente[]) => {
      setInventory(ings.map(i => ({
        id: i.id,
        nombre: i.nombre,
        stockActual: i.stockActual,
        stockMinimo: i.stockMinimo,
        stockMaximo: i.stockMaximo
      })))
    })
    return () => unsub()
  }, [])

  // Helpers para filtrar períodos relativos
  const filterOrdersByPeriodo = (periodo: Periodo): Order[] => {
    if (!orders.length) return []
    const now = new Date()
    let start: Date
    switch (periodo) {
      case 'semana':
        start = subDays(startOfDay(now), 6) // últimos 7 días
        break
      case 'mes':
        start = subDays(startOfDay(now), 29)
        break
      case 'trimestre':
        start = subWeeks(startOfDay(now), 12 - 1) // 12 semanas (~ trimestre extendido)
        break
      case 'anual':
        start = subMonths(startOfDay(now), 11)
        break
    }
    return orders.filter(o => {
      if (!isOrderPaid(o)) return false
      const d = toDate(o.timestamps?.created)
      return d && d >= start && d <= now
    })
  }

  const computeKPI = useMemo((): KPIStats => {
    // Usamos periodo actual: últimos 30 días, previo 30 días
    const now = new Date()
    const startCurrent = subDays(startOfDay(now), 29)
    const startPrev = subDays(startCurrent, 30)
    const endPrev = subDays(startCurrent, 1)

    let ventasActual = 0, ventasPrev = 0
    let pedidosActual = 0, pedidosPrev = 0
    let clientesNuevosActual = 0, clientesNuevosPrev = 0
    let totalTiempoEntregaActual = 0, entregadosActual = 0
    let totalTiempoEntregaPrev = 0, entregadosPrev = 0

    // Map de primer pedido por usuario
    const firstOrderDate: Record<string, Date> = {}
    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const created = toDate(o.timestamps?.created)
      if (!created) return
      if (!firstOrderDate[o.userId] || firstOrderDate[o.userId] > created) {
        firstOrderDate[o.userId] = created
      }
    })

    const getDeliveryMinutes = (o: Order): number | null => {
      const esDelivery = o.tipoEntrega === 'Delivery' || Number((o as any).valorDelivery || 0) > 0
      if (!esDelivery) return null
      if (typeof o.deliveryDurationSeconds === 'number' && Number.isFinite(o.deliveryDurationSeconds) && o.deliveryDurationSeconds >= 0) {
        return o.deliveryDurationSeconds / 60
      }
      const deliveryStarted = toDate(o.deliveryStartedAt || o.timestamps?.deliveryStarted)
      const delivered = toDate(o.deliveryCompletedAt || o.timestamps?.delivered)
      if (deliveryStarted && delivered && delivered.getTime() >= deliveryStarted.getTime()) {
        return (delivered.getTime() - deliveryStarted.getTime()) / 60000
      }
      return null
    }

    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const created = toDate(o.timestamps?.created)
      if (!created) return
      const deliveryMinutes = getDeliveryMinutes(o)
      const isFirst = firstOrderDate[o.userId]?.getTime() === created.getTime()
      // Periodo actual
      if (created >= startCurrent) {
        ventasActual += o.total || 0
        pedidosActual++
        if (isFirst) clientesNuevosActual++
        if (deliveryMinutes !== null) {
          totalTiempoEntregaActual += deliveryMinutes
          entregadosActual++
        }
      } else if (created >= startPrev && created <= endPrev) {
        ventasPrev += o.total || 0
        pedidosPrev++
        if (isFirst) clientesNuevosPrev++
        if (deliveryMinutes !== null) {
          totalTiempoEntregaPrev += deliveryMinutes
          entregadosPrev++
        }
      }
    })

    const ticketActual = pedidosActual ? ventasActual / pedidosActual : 0
    const ticketPrev = pedidosPrev ? ventasPrev / pedidosPrev : 0
    const tiempoActual = entregadosActual ? totalTiempoEntregaActual / entregadosActual : 0
    const tiempoPrev = entregadosPrev ? totalTiempoEntregaPrev / entregadosPrev : 0

    const growth = (curr: number, prev: number) => {
      if (!prev) return curr ? 100 : 0
      return ((curr - prev) / prev) * 100
    }

    return {
      ventasTotal: currencyRound(ventasActual),
      ventasCrecimiento: parseFloat(growth(ventasActual, ventasPrev).toFixed(1)),
      ticketPromedio: currencyRound(ticketActual),
      ticketCrecimiento: parseFloat(growth(ticketActual, ticketPrev).toFixed(1)),
      clientesNuevos: clientesNuevosActual,
      clientesCrecimiento: parseFloat(growth(clientesNuevosActual, clientesNuevosPrev).toFixed(1)),
      tiempoEntrega: parseFloat(tiempoActual.toFixed(1)),
      tiempoEntregaCrecimiento: parseFloat(growth(tiempoActual, tiempoPrev).toFixed(1)),
    }
  }, [orders])

  const getSalesSeries = (periodo: Periodo, opts?: { month?: number; year?: number; granularity?: 'daily'|'weekly'|'monthly' }): SalesPoint[] => {
    // If caller provided explicit month/year (e.g., to view historical month), filter orders by that exact month
    let filtered: Order[] = []
    if (periodo === 'mes' && typeof opts?.month === 'number' && typeof opts?.year === 'number') {
      const y = opts.year
      const m = opts.month // expected 0-based
      const start = new Date(y, m, 1)
      const end = new Date(y, m + 1, 0, 23, 59, 59, 999)
      filtered = orders.filter(o => {
        if (!isOrderPaid(o)) return false
        const d = toDate(o.timestamps?.created)
        return d ? d >= start && d <= end : false
      })
    } else if (periodo === 'anual' && typeof opts?.year === 'number') {
      const y = opts.year
      const start = new Date(y, 0, 1)
      const end = new Date(y, 11, 31, 23, 59, 59, 999)
      filtered = orders.filter(o => {
        if (!isOrderPaid(o)) return false
        const d = toDate(o.timestamps?.created)
        return d ? d >= start && d <= end : false
      })
    } else {
      filtered = filterOrdersByPeriodo(periodo)
    }
    // DEV: log filtered orders and a small sample to debug empty series
    try {
      if (process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.log('[useAdminReports][getSalesSeries] periodo:', periodo, 'opts:', opts, 'filteredCount:', filtered.length)
        // print first 5 orders (id, created, total) if present
        const sampleOrders = filtered.slice(0,5).map(o => ({ id: o.id, created: o.timestamps?.created, total: o.total }))
        // eslint-disable-next-line no-console
        console.log('[useAdminReports][getSalesSeries] sample orders:', sampleOrders)
      }
    } catch (e) {}
    if (!filtered.length) return []
    const now = new Date()
    const map: Record<string, number> = {}
    const pushPoint = (label: string, value: number) => { map[label] = (map[label] || 0) + value }

    switch (periodo) {
      case 'semana': {
        for (let i = 6; i >= 0; i--) {
          const day = subDays(startOfDay(now), i)
          const lab = format(day, 'EEE', { locale: es })
          map[lab] = 0
        }
        filtered.forEach(o => {
          const d = toDate(o.timestamps?.created)!
          const lab = format(d, 'EEE', { locale: es })
          pushPoint(lab, o.total || 0)
        })
        break
      }
      case 'mes': { // agrupar por semana relativa
        // If caller asked for daily granularity, return one point per day (use opts.month/year if provided)
        if (opts?.granularity === 'daily') {
          // If month/year provided, aggregate for that month
          if (typeof opts.month === 'number' && typeof opts.year === 'number') {
            const year = opts.year
            const month = opts.month // 0-based expected by caller
            // determine days in month
            const daysInMonth = new Date(year, month + 1, 0).getDate()
            for (let d = 1; d <= daysInMonth; d++) {
              const label = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`
              map[label] = 0
            }
            filtered.forEach(o => {
              const dt = toDate(o.timestamps?.created)!
              if (!dt) return
              if (dt.getFullYear() === year && dt.getMonth() === month) {
                const label = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`
                // DEV: log push for debugging missing values
                try {
                  if (process.env.NODE_ENV !== 'production') {
                    // eslint-disable-next-line no-console
                    console.log('[useAdminReports][getSalesSeries] pushing point', { label, value: o.total })
                  }
                } catch (e) {}
                pushPoint(label, o.total || 0)
              }
            })
            break
          }
          // default daily: last 30 days
          const start = subDays(startOfDay(now), 29)
          for (let i = 0; i < 30; i++) {
            const d = addDays(start, i)
            const label = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
            map[label] = 0
          }
          filtered.forEach(o => {
            const d = toDate(o.timestamps?.created)!
            const label = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
            pushPoint(label, o.total || 0)
          })
          break
        }
        // default behavior: aggregate by 5 relative weeks
        for (let w = 1; w <= 5; w++) map[`Sem ${w}`] = 0
        const start = subDays(startOfDay(now), 29)
        filtered.forEach(o => {
          const d = toDate(o.timestamps?.created)!
          const diff = Math.floor((d.getTime() - start.getTime()) / 86400000)
          const w = Math.min(4, Math.floor(diff / 7)) + 1
          pushPoint(`Sem ${w}`, o.total || 0)
        })
        break
      }
      case 'trimestre': { // 12 semanas
        for (let w = 1; w <= 12; w++) map[`W${w}`] = 0
        const start = subWeeks(startOfDay(now), 11)
        filtered.forEach(o => {
          const d = toDate(o.timestamps?.created)!
          const diffWeeks = Math.floor((d.getTime() - start.getTime()) / (7 * 86400000))
          const label = `W${diffWeeks + 1}`
          if (map[label] !== undefined) pushPoint(label, o.total || 0)
        })
        break
      }
      case 'anual': {
        // If year is provided, generate ISO date labels for that specific year's 12 months
        if (typeof opts?.year === 'number') {
          const year = opts.year
          // Generate ISO date labels for all 12 months
          for (let monthIdx = 0; monthIdx < 12; monthIdx++) {
            const isoLabel = `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`
            map[isoLabel] = 0
          }
          // Aggregate orders by month using ISO date format
          filtered.forEach(o => {
            const d = toDate(o.timestamps?.created)
            if (!d) return
            const isoLabel = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
            pushPoint(isoLabel, o.total || 0)
          })
        } else {
          // Default: last 12 months from now using ISO dates
          for (let i = 11; i >= 0; i--) {
            const m = subMonths(startOfDay(now), i)
            const isoLabel = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-01`
            map[isoLabel] = 0
          }
          filtered.forEach(o => {
            const d = toDate(o.timestamps?.created)
            if (!d) return
            const m = new Date(d.getFullYear(), d.getMonth(), 1)
            const isoLabel = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-01`
            pushPoint(isoLabel, o.total || 0)
          })
        }
        break
      }
    }
    return Object.entries(map).map(([label, value]) => ({ label, value }))
  }

  const getProductShare = (periodo: Periodo): ProductShare[] => {
    const filtered = filterOrdersByPeriodo(periodo)
    if (!filtered.length) return []
    const counts: Record<string, number> = {}
    filtered.forEach(o => {
      o.items?.forEach(item => {
        const key = item.nombre || item.pizzaType || 'Producto'
        counts[key] = (counts[key] || 0) + (item.cantidad || 1)
      })
    })
    const entries = Object.entries(counts).sort((a,b)=>b[1]-a[1])
    const top = entries.slice(0,5)
    const others = entries.slice(5)
    const total = entries.reduce((acc,[,v])=>acc+v,0)
    const data: ProductShare[] = top.map(([name,value])=>({ name, value: parseFloat(((value/total)*100).toFixed(1)) }))
    if (others.length) {
      const otherVal = others.reduce((acc,[,v])=>acc+v,0)
      data.push({ name: 'Otros', value: parseFloat(((otherVal/total)*100).toFixed(1)) })
    }
    return data
  }

  const getTopProducts = (periodo: Periodo): TopProduct[] => {
    const filtered = filterOrdersByPeriodo(periodo)
    if (!filtered.length) return []
    const counts: Record<string, number> = {}
    filtered.forEach(o => {
      o.items?.forEach(item => {
        const key = item.nombre || item.pizzaType || 'Producto'
        counts[key] = (counts[key] || 0) + (item.cantidad || 1)
      })
    })
    const entries = Object.entries(counts).sort((a,b)=>b[1]-a[1])
    const total = entries.reduce((acc,[,v])=>acc+v,0) || 1
    return entries.slice(0,5).map(([nombre, unidades]) => ({
      nombre,
      unidades,
      porcentaje: parseFloat(((unidades/total)*100).toFixed(1))
    }))
  }

  const getPeriodBounds = (periodo: Periodo) => {
    const now = new Date()
    let days: number
    switch (periodo) {
      case 'semana': days = 7; break
      case 'mes': days = 30; break
      case 'trimestre': days = 84; break // 12 semanas
      case 'anual': days = 365; break
    }
    const startCurrent = subDays(startOfDay(now), days - 1)
    const startPrev = subDays(startCurrent, days)
    const endPrev = subDays(startCurrent, 1)
    return { startCurrent, startPrev, endPrev, now }
  }

  const growthPct = (curr: number, prev: number) => {
    if (!prev) return curr ? 100 : 0
    return ((curr - prev) / prev) * 100
  }

  const getVentasResumen = (periodo: Periodo): VentasResumen => {
    const { startCurrent, startPrev, endPrev, now } = getPeriodBounds(periodo)
    let ventasCurr=0, ventasPrev=0, pedidosCurr=0, pedidosPrev=0
    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const created = toDate(o.timestamps?.created)
      if (!created) return
      if (created >= startCurrent && created <= now) {
        ventasCurr += o.total || 0
        pedidosCurr++
      } else if (created >= startPrev && created <= endPrev) {
        ventasPrev += o.total || 0
        pedidosPrev++
      }
    })
    const ticketCurr = pedidosCurr ? ventasCurr / pedidosCurr : 0
    const ticketPrev = pedidosPrev ? ventasPrev / pedidosPrev : 0
    return {
      ventas: currencyRound(ventasCurr),
      ventasCrecimiento: parseFloat(growthPct(ventasCurr, ventasPrev).toFixed(1)),
      pedidos: pedidosCurr,
      pedidosCrecimiento: parseFloat(growthPct(pedidosCurr, pedidosPrev).toFixed(1)),
      ticket: currencyRound(ticketCurr),
      ticketCrecimiento: parseFloat(growthPct(ticketCurr, ticketPrev).toFixed(1)),
    }
  }

  const getCriticalInventory = () => {
    return inventory.filter(i => i.stockActual === 0 || i.stockActual <= i.stockMinimo).sort((a,b)=>a.stockActual-b.stockActual)
  }

  const getHighRotationInventory = () => {
    // No tenemos histórico de consumo aquí; aproximamos rotación usando stockMinimo (asumiendo que mayor stockMinimo => mayor salida esperada)
    const sorted = [...inventory].sort((a,b)=>b.stockMinimo - a.stockMinimo).slice(0,5)
    const maxMin = sorted[0]?.stockMinimo || 1
    return sorted.map(i => {
      const ratio = i.stockMinimo / maxMin
      let rotacion: 'Alta' | 'Media' | 'Baja'
      if (ratio >= 0.66) rotacion = 'Alta'
      else if (ratio >= 0.33) rotacion = 'Media'
      else rotacion = 'Baja'
      return { ...i, rotacion }
    })
  }

  const getClientesResumen = (periodo: Periodo): ClientesResumen => {
    const { startCurrent, startPrev, endPrev, now } = getPeriodBounds(periodo)
    const firstOrderDate: Record<string, Date> = {}
    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const created = toDate(o.timestamps?.created)
      if (!created) return
      if (!firstOrderDate[o.userId] || firstOrderDate[o.userId] > created) firstOrderDate[o.userId] = created
    })
    const activosCurr = new Set<string>()
    const activosPrev = new Set<string>()
    let ventasCurr = 0, ventasPrev = 0
    const returningCurr = new Set<string>()
    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const created = toDate(o.timestamps?.created)
      if (!created) return
      if (created >= startCurrent && created <= now) {
        activosCurr.add(o.userId)
        ventasCurr += o.total || 0
        if (firstOrderDate[o.userId] && firstOrderDate[o.userId] < startCurrent) returningCurr.add(o.userId)
      } else if (created >= startPrev && created <= endPrev) {
        activosPrev.add(o.userId)
        ventasPrev += o.total || 0
      }
    })
    const nuevosCurr = [...activosCurr].filter(u => firstOrderDate[u] && firstOrderDate[u] >= startCurrent).length
    const nuevosPrev = [...activosPrev].filter(u => firstOrderDate[u] && firstOrderDate[u] >= startPrev && firstOrderDate[u] <= endPrev).length
    const returningPrev = activosPrev.size - nuevosPrev
    const retencionCurr = activosCurr.size ? ((activosCurr.size - nuevosCurr) / activosCurr.size) * 100 : 0
    const retencionPrev = activosPrev.size ? (returningPrev / activosPrev.size) * 100 : 0
    const valorClienteCurr = activosCurr.size ? ventasCurr / activosCurr.size : 0
    const valorClientePrev = activosPrev.size ? ventasPrev / activosPrev.size : 0
    return {
      activos: activosCurr.size,
      activosCrecimiento: parseFloat(growthPct(activosCurr.size, activosPrev.size).toFixed(1)),
      retencion: parseFloat(retencionCurr.toFixed(1)),
      retencionCrecimiento: parseFloat(growthPct(retencionCurr, retencionPrev).toFixed(1)),
      valorCliente: currencyRound(valorClienteCurr),
      valorClienteCrecimiento: parseFloat(growthPct(valorClienteCurr, valorClientePrev).toFixed(1)),
    }
  }

  const getClientesSegmentacion = (periodo: Periodo): ClientesSegmentacion => {
    const { startCurrent, now } = getPeriodBounds(periodo)
    const pedidosPorCliente: Record<string, { pedidos: number; total: number }> = {}
    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const created = toDate(o.timestamps?.created)
      if (!created) return
      if (created >= startCurrent && created <= now) {
        if (!pedidosPorCliente[o.userId]) pedidosPorCliente[o.userId] = { pedidos: 0, total: 0 }
        pedidosPorCliente[o.userId].pedidos++
        pedidosPorCliente[o.userId].total += o.total || 0
      }
    })
    const activos = Object.keys(pedidosPorCliente)
    const freqCounts = { frecuentes: 0, regulares: 0, ocasionales: 0 }
    const ticketCounts = { premium: 0, medio: 0, basico: 0 }
    activos.forEach(id => {
      const { pedidos, total } = pedidosPorCliente[id]
      if (pedidos >= 4) freqCounts.frecuentes++
      else if (pedidos >= 2) freqCounts.regulares++
      else freqCounts.ocasionales++
      const ticketProm = total / pedidos
      if (ticketProm >= 25000) ticketCounts.premium++
      else if (ticketProm >= 15000) ticketCounts.medio++
      else ticketCounts.basico++
    })
    const denom = activos.length || 1
    const pct = (v: number) => parseFloat(((v / denom) * 100).toFixed(1))
    return {
      frecuencia: [
        { label: 'Clientes frecuentes (4+ pedidos/periodo)', porcentaje: pct(freqCounts.frecuentes), count: freqCounts.frecuentes },
        { label: 'Clientes regulares (2-3 pedidos/periodo)', porcentaje: pct(freqCounts.regulares), count: freqCounts.regulares },
        { label: 'Clientes ocasionales (1 pedido/periodo)', porcentaje: pct(freqCounts.ocasionales), count: freqCounts.ocasionales },
      ],
      ticket: [
        { label: 'Premium ($25,000+)', porcentaje: pct(ticketCounts.premium), count: ticketCounts.premium },
        { label: 'Medio ($15,000-$25,000)', porcentaje: pct(ticketCounts.medio), count: ticketCounts.medio },
        { label: 'Básico (< $15,000)', porcentaje: pct(ticketCounts.basico), count: ticketCounts.basico },
      ]
    }
  }

  const clientesSeries: ClientesPoint[] = useMemo(() => {
    if (!orders.length) return []
    const now = new Date()
    const months: string[] = []
    const monthStart = subMonths(startOfDay(now), 11)
    for (let i = 0; i < 12; i++) {
      const m = addDays(monthStart, i * 30) // approx month; later labeling by real month of order
      months.push(format(subMonths(now, 11 - i), 'MMM', { locale: es }))
    }
    // Map first order date per user
    const firstOrder: Record<string, Date> = {}
    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const d = toDate(o.timestamps?.created)
      if (!d) return
      if (!firstOrder[o.userId] || firstOrder[o.userId] > d) firstOrder[o.userId] = d
    })
    const byMonth: Record<string, { nuevos: Set<string>; activos: Set<string> }> = {}
    months.forEach(m => { byMonth[m] = { nuevos: new Set(), activos: new Set() } })
    orders.forEach(o => {
      if (!isOrderPaid(o)) return
      const d = toDate(o.timestamps?.created)
      if (!d) return
      const label = format(d, 'MMM', { locale: es })
      if (!byMonth[label]) return
      byMonth[label].activos.add(o.userId)
      const first = firstOrder[o.userId]
      if (first && format(first, 'MMM', { locale: es }) === label) {
        byMonth[label].nuevos.add(o.userId)
      }
    })
    return months.map(m => ({ month: m, nuevos: byMonth[m].nuevos.size, total: byMonth[m].activos.size }))
  }, [orders])

  return { orders, loading, error, kpis: computeKPI, getSalesSeries, getProductShare, inventory, clientesSeries, getTopProducts, getVentasResumen, getCriticalInventory, getHighRotationInventory, getClientesResumen, getClientesSegmentacion }
}
