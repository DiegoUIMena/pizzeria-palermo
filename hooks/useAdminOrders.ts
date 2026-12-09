import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { Order, getAllOrders, updateOrderStatus, listenToRecentOrders, type UpdateOrderStatusExtraData } from '../lib/orders'

function formatOrderCreatedAt(order: Order): string {
  const createdRaw: any = (order as any)?.timestamps?.created

  let createdDate: Date | null = null

  if (typeof createdRaw === 'string') {
    const parsed = new Date(createdRaw)
    if (!isNaN(parsed.getTime())) {
      createdDate = parsed
    }
  } else if (createdRaw && typeof createdRaw?.toDate === 'function') {
    try {
      createdDate = createdRaw.toDate()
    } catch {
      createdDate = null
    }
  } else if (createdRaw instanceof Date) {
    createdDate = createdRaw
  }

  // Priorizar timestamp UTC real y renderizar en zona horaria local de Chile.
  if (createdDate) {
    return createdDate.toLocaleString('es-CL', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'America/Santiago',
    })
  }

  // Fallback legacy: mantener lo almacenado si no hay timestamp válido.
  return order.fechaCreacion || ''
}

// Claves y helpers para almacenamiento persistente de pedidos entregados (evita reaparición tras cierre)
const ENTREGADOS_CACHE_KEY = 'admin_pedidos_entregados_ids'
const ENTREGADOS_TTL_MS = 48 * 60 * 60 * 1000 // 48 horas

function getEntregadosCache(): Record<string, number> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(ENTREGADOS_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    const now = Date.now()
    const valid: Record<string, number> = {}
    for (const id in parsed) {
      if (now - parsed[id] < ENTREGADOS_TTL_MS) {
        valid[id] = parsed[id]
      }
    }
    return valid
  } catch {
    return {}
  }
}

function registrarEntregadoEnCache(pedidoId: string) {
  if (typeof window === 'undefined') return
  try {
    const cache = getEntregadosCache()
    cache[pedidoId] = Date.now()
    localStorage.setItem(ENTREGADOS_CACHE_KEY, JSON.stringify(cache))
  } catch (e) {
    console.error('Error guardando en cache de entregados:', e)
  }
}

// Hook para obtener todos los pedidos (Admin) - OPTIMIZADO
export const useAdminOrders = (estadoFiltro?: string) => {
  const [pedidos, setPedidos] = useState<Order[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Guardar el estado optimista localmente para evitar "rebotes"
  const pendingUpdates = useRef<Record<string, Order['estado']>>({})
  // Pedidos recién entregados que permanecen brevemente visibles para mostrar la animación de delivery
  const delayedHideIds = useRef<Set<string>>(new Set())
  const delayedHideData = useRef<Record<string, Partial<Order>>>({})

  // Función para cargar pedidos iniciales (solo para refetch manual)
  const loadOrders = useCallback(async () => {
    try {
      setIsLoading(true)
      setError(null)
      const allOrders = await getAllOrders()
      const entregadosCache = getEntregadosCache()
      // Filtrar solo activos y excluir entregados confirmados
      const estadosActivos = ['Pendiente', 'En preparación', 'En camino', 'Pedido Listo']
      const activosOrders = allOrders.filter(order => 
        estadosActivos.includes(order.estado) && !entregadosCache[order.id!]
      )
      setPedidos(activosOrders)
    } catch (err) {
      setError('Error al cargar pedidos')
      console.error('Error loading admin orders:', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  // ✅ OPTIMIZACIÓN: Escuchar pedidos con filtro dinámico en tiempo real
  useEffect(() => {
    setIsLoading(true)
    const unsubscribe = listenToRecentOrders((updatedOrders) => {
      const entregadosCache = getEntregadosCache()

      // 1. Cruzar los pedidos nuevos con las actualizaciones optimistas pendientes y la caché local
      let finalOrders = updatedOrders.map(order => {
        const orderId = order.id!

        // Si el pedido está en animación de entrega diferida, mantener sus datos optimistas
        if (delayedHideIds.current.has(orderId)) {
          return { ...order, ...(delayedHideData.current[orderId] || {}), estado: "Entregado" as const }
        }

        // Si el pedido ya fue registrado localmente como entregado, asegurar estado inactivo
        if (entregadosCache[orderId]) {
          return { ...order, estado: "Entregado" as const }
        }

        const pendingState = pendingUpdates.current[orderId]
        if (pendingState) {
          // Si el servidor ya nos entregó el estado nuevo, o uno posterior, quitamos el pendiente
          if (order.estado === pendingState || 
             (order.estado !== "Pendiente" && pendingState === "En preparación") ||
             (["Entregado", "Cancelado"].includes(order.estado))) {
            delete pendingUpdates.current[orderId]
            return order
          }
          // De lo contrario, forzar el estado optimista para que la UI no "rebote"
          return { ...order, estado: pendingState }
        }
        return order
      })

      // 2. Si el filtro actual es "activos", excluir inactivos y los registrados en caché de entregados
      //    (excepto los que están en animación de entrega diferida)
      if (!estadoFiltro || estadoFiltro === 'activos') {
        const estadosActivos = ['Pendiente', 'En preparación', 'En camino', 'Pedido Listo']
        finalOrders = finalOrders.filter(o => 
          delayedHideIds.current.has(o.id!) ||
          (estadosActivos.includes(o.estado) && !entregadosCache[o.id!])
        )
      }

      setPedidos(finalOrders)
      setIsLoading(false)
    }, 100, estadoFiltro) // Pasar filtro de estado al listener

    return () => unsubscribe()
  }, [estadoFiltro]) // Re-ejecutar cuando cambie el filtro

  // Función para actualizar estado de un pedido con Optimistic Update y Persistencia Garantizada
  const actualizarEstado = async (
    pedidoId: string,
    nuevoEstado: Order['estado'],
    options?: UpdateOrderStatusExtraData & { delayHideMs?: number }
  ) => {
    try {
      // 🚀 OPTIMISTIC UPDATE: Actualizar UI inmediatamente
      pendingUpdates.current[pedidoId] = nuevoEstado
      const delayHideMs = nuevoEstado === "Entregado" && options?.delayHideMs ? options.delayHideMs : 0

      if (nuevoEstado === "Entregado") {
        if (delayHideMs > 0) {
          delayedHideIds.current.add(pedidoId)
          delayedHideData.current[pedidoId] = {
            estado: "Entregado",
            ...(typeof options?.deliveryDurationSeconds === 'number'
              ? { deliveryDurationSeconds: options.deliveryDurationSeconds }
              : {}),
            ...(options?.deliveryStartedAt ? { deliveryStartedAt: options.deliveryStartedAt } : {}),
            deliveryCompletedAt: new Date().toISOString(),
          }
        } else {
          registrarEntregadoEnCache(pedidoId)
        }
      }
      
      setPedidos(prevPedidos => {
        let next = prevPedidos.map(pedido => {
          if (pedido.id !== pedidoId) return pedido
          const updated: Order = { ...pedido, estado: nuevoEstado }
          if (nuevoEstado === "En camino" && options?.deliveryStartedAt) {
            updated.deliveryStartedAt = options.deliveryStartedAt
            updated.timestamps = {
              ...updated.timestamps,
              deliveryStarted: options.deliveryStartedAt,
            }
          }
          if (nuevoEstado === "Entregado") {
            if (typeof options?.deliveryDurationSeconds === 'number') {
              updated.deliveryDurationSeconds = options.deliveryDurationSeconds
            }
            updated.deliveryCompletedAt = new Date().toISOString()
          }
          return updated
        })
        // Ocultar inmediatamente de la lista si pasó a inactivo (salvo si tiene animación diferida)
        if ((!estadoFiltro || estadoFiltro === 'activos') && delayHideMs === 0) {
          const estadosActivos = ['Pendiente', 'En preparación', 'En camino', 'Pedido Listo']
          next = next.filter(o => estadosActivos.includes(o.estado) || delayedHideIds.current.has(o.id!))
        }
        return next
      })
      
      // Actualizar en el servidor esperando confirmación real
      await updateOrderStatus(pedidoId, nuevoEstado, options)

      // Si había delay de ocultamiento para mostrar la animación, retirar de activos al terminar
      if (delayHideMs > 0) {
        setTimeout(() => {
          delayedHideIds.current.delete(pedidoId)
          delete delayedHideData.current[pedidoId]
          registrarEntregadoEnCache(pedidoId)
          setPedidos(prevPedidos => {
            if (!estadoFiltro || estadoFiltro === 'activos') {
              const estadosActivos = ['Pendiente', 'En preparación', 'En camino', 'Pedido Listo']
              return prevPedidos.filter(o => estadosActivos.includes(o.estado) || delayedHideIds.current.has(o.id!))
            }
            return prevPedidos
          })
        }, delayHideMs)
      }

      // Limpiar pendingUpdate tras confirmación exitosa
      delete pendingUpdates.current[pedidoId]
    } catch (error) {
      console.error('Error al actualizar estado en servidor:', error)
      // Si falló y no era Entregado, revertir optimistic
      if (nuevoEstado !== "Entregado") {
        delete pendingUpdates.current[pedidoId]
      }
      throw error
    }
  }

  return {
    pedidos,
    isLoading,
    error,
    actualizarEstado,
    refetch: loadOrders
  }
}

// Hook para formatear datos de Order a la interfaz esperada por la página admin
export const useFormattedAdminOrders = (estadoFiltro?: string) => {
  const { pedidos, isLoading, error, actualizarEstado } = useAdminOrders(estadoFiltro)

  const formattedPedidos = useMemo(() => pedidos.map(order => {
    // Asegurar que el cliente tenga la estructura correcta
    let clienteFormatted = { nombre: 'Usuario anónimo', telefono: 'No disponible', email: '' };
    
    // Verificar si cliente existe
    if (order.cliente) {
      // Si es un string (algunos sistemas antiguos podrían guardar solo el nombre como string)
      if (typeof order.cliente === 'string') {
        clienteFormatted.nombre = order.cliente;
      } 
      // Si es un objeto (formato normal)
      else if (typeof order.cliente === 'object' && order.cliente !== null) {
        // Usar any para acceder a posibles diferentes nombres de propiedades
        const clienteAny = order.cliente as any;
        
        // Extraer nombre con diferentes posibles nombres de campo
        if (clienteAny.nombre && clienteAny.nombre !== '') 
          clienteFormatted.nombre = clienteAny.nombre;
        else if (clienteAny.name && clienteAny.name !== '') 
          clienteFormatted.nombre = clienteAny.name;
        else if (clienteAny.fullName && clienteAny.fullName !== '') 
          clienteFormatted.nombre = clienteAny.fullName;
        else if (clienteAny.nombreCompleto && clienteAny.nombreCompleto !== '') 
          clienteFormatted.nombre = clienteAny.nombreCompleto;
        
        // Extraer teléfono con diferentes posibles nombres de campo
        if (clienteAny.telefono && clienteAny.telefono !== '') 
          clienteFormatted.telefono = clienteAny.telefono;
        else if (clienteAny.phone && clienteAny.phone !== '') 
          clienteFormatted.telefono = clienteAny.phone;
        else if (clienteAny.tel && clienteAny.tel !== '') 
          clienteFormatted.telefono = clienteAny.tel;
        else if (clienteAny.celular && clienteAny.celular !== '') 
          clienteFormatted.telefono = clienteAny.celular;
        else if (clienteAny.mobile && clienteAny.mobile !== '') 
          clienteFormatted.telefono = clienteAny.mobile;
        
        // Extraer email con diferentes posibles nombres de campo
        if (clienteAny.email && clienteAny.email !== '') 
          clienteFormatted.email = clienteAny.email;
        else if (clienteAny.correo && clienteAny.correo !== '') 
          clienteFormatted.email = clienteAny.correo;
        else if (clienteAny.mail && clienteAny.mail !== '') 
          clienteFormatted.email = clienteAny.mail;
      }
    }
    
    // Si no se pudo obtener un nombre válido, usar partes del ID como último recurso
    if (clienteFormatted.nombre === 'Usuario anónimo' || !clienteFormatted.nombre) {
      if (order.userId && typeof order.userId === 'string') {
        // Si el userId parece un email, usar la parte antes de @
        if (order.userId.includes('@')) {
          const username = order.userId.split('@')[0];
          clienteFormatted.nombre = `Usuario: ${username}`;
          
          // Si no tenemos email, usar el userId completo
          if (!clienteFormatted.email) {
            clienteFormatted.email = order.userId;
          }
        } else if (order.userId.length > 6) {
          // Usar parte del ID como identificador
          clienteFormatted.nombre = `Usuario: ${order.userId.substring(0, 6)}...`;
        }
      }
    }
    
    // Limpiar cualquier string vacío
    if (clienteFormatted.nombre === '') clienteFormatted.nombre = 'Usuario anónimo';
    if (clienteFormatted.telefono === '') clienteFormatted.telefono = 'No disponible';
    
    return {
      id: `${order.orderNumber}`,
      documentId: order.id!, // ID real del documento en Firestore
      paymentStatus: order.paymentStatus || null,
      webpay: order.webpay || null,
      cliente: clienteFormatted,
      direccion: order.direccion,
      items: order.items.map(item => ({
        nombre: item.nombre,
        cantidad: item.cantidad,
        precio: item.precio,
        size: item.size,
        ingredients: item.ingredients,
        premiumIngredients: item.premiumIngredients,
        half1: item.half1,
        half2: item.half2,
        selectedMenuPizza: item.selectedMenuPizza, // ⭐ AGREGADO: Pizza base para Premium/Promo
        sauces: item.sauces,
        drinks: item.drinks,
        extras: item.extras,
        comments: item.comments,
        pizzaType: item.pizzaType,
        pizza1: item.pizza1,
        pizza2: item.pizza2,
        sinOregano: item.sinOregano,
        sinQueso: item.sinQueso,
        sinSalsaTomate: item.sinSalsaTomate
      })),
      total: order.total,
      subtotal: (order as any).subtotal ?? (order as any).priceCalculation?.subtotal,
      valorDelivery: (order as any).valorDelivery ?? (order as any).deliveryFee ?? (order as any).delivery ?? (order as any).priceCalculation?.deliveryFee,
      paymentDetails: order.paymentDetails,
      estado: order.estado,
      tipoEntrega: order.tipoEntrega,
      metodoPago: order.metodoPago,
      pagosCombinados: order.pagosCombinados,
      fechaCreacion: formatOrderCreatedAt(order),
      tiempoEstimado: order.tiempoEstimado,
      tiempoEstimadoMinutos: order.tiempoEstimadoMinutos,
      tiempoEstimadoInicio: order.tiempoEstimadoInicio,
      tiempoEstimadoFin: order.tiempoEstimadoFin,
      deliveryStartedAt: order.deliveryStartedAt || order.timestamps?.deliveryStarted,
      deliveryCompletedAt: order.deliveryCompletedAt || order.timestamps?.delivered,
      deliveryDurationSeconds: order.deliveryDurationSeconds,
      timestamps: order.timestamps,
      notas: order.notas,
      repartidorId: order.repartidorId || (order as any).repartidor?.id,
      repartidorNombre: order.repartidorNombre || (order as any).repartidor?.nombre,
      repartidorIniciales: order.repartidorIniciales || (order as any).repartidor?.iniciales,
      repartidorAsignadoAt: order.repartidorAsignadoAt || (order as any).repartidor?.asignadoAt,
      source: (order as any).source,
      orderChannel: (order as any).orderChannel,
      eraPorPagar: (order as any).eraPorPagar || order.metodoPago === 'Por Pagar'
    };
  }), [pedidos]);

  return {
    pedidos: formattedPedidos,
    isLoading,
    error,
    actualizarEstado
  }
}
