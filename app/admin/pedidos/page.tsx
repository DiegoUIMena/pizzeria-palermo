"use client"

import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import { formatComandaItemName, formatComandaHalfLabel } from "@/lib/comanda-format"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from "@/components/ui/dialog"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select"
import {
  Clock,
  Package,
  Truck,
  Store,
  CheckCircle,
  Search,
  Filter,
  MapPin,
  Phone,
  Mail,
  DollarSign,
  Calendar,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Minus,
  Plus,
  ChevronDown
} from "lucide-react"
import { useFormattedAdminOrders } from "../../../hooks/useAdminOrders"
import { useAlarms } from "../context/AlarmsContext"
import { db } from "@/lib/firebase"
import { doc, updateDoc, deleteField, collection, query, where, onSnapshot } from "firebase/firestore"
import { DeliveryCashStandbyDock, type CashStandbyOrder } from "./components/DeliveryCashStandbyDock"
import { CombinePaymentIcon } from "./components/CombinePaymentIcon"
import { getFunctions, httpsCallable } from "firebase/functions"
import { useToast } from "../../../hooks/use-toast"
import {
  getDeliveryDriverConfig,
  type DeliveryDriverContact,
} from "../../../lib/delivery-driver-config"

interface Pedido {
  id: string
  documentId: string
  cliente: { nombre: string; telefono: string; email: string }
  direccion?: { 
    calle: string; 
    numero: string; 
    comuna: string; 
    referencia?: string;
    lat?: number;
    lng?: number;
  }
  discountCode?: string
  discountAmount?: number
  voucherCode?: string
  voucherDiscount?: number
  items: Array<{ 
    nombre: string; 
    cantidad: number; 
    precio: number;
    size?: string;
    ingredients?: string[];
    premiumIngredients?: string[];
    selectedMenuPizza?: string | null;
    sauces?: string[];
    drinks?: string[];
    extras?: string[];
    comments?: string;
    pizzaType?: string;
    pizza1?: string;
    pizza2?: string;
    half1?: {
      baseType: 'menu' | 'custom';
      variety: string | null;
      simpleIngredients: string[];
      premiumIngredients: string[];
    };
    half2?: {
      baseType: 'menu' | 'custom';
      variety: string | null;
      simpleIngredients: string[];
      premiumIngredients: string[];
    };
    sinOregano?: boolean;
    sinQueso?: boolean;
    sinSalsaTomate?: boolean;
  }>
  total: number
  subtotal?: number
  estado: "Pago Pendiente" | "Pago Rechazado" | "Pendiente" | "En preparación" | "En camino" | "Pedido Listo" | "Entregado" | "Cancelado"
  tipoEntrega: "Delivery" | "Retiro"
  metodoPago: string
  pagosCombinados?: Array<{ metodo: "Efectivo" | "Tarjeta" | "Transferencia"; monto: number }>
  eraPorPagar?: boolean
  fechaCreacion: string
  tiempoEstimado?: string
  tiempoEstimadoMinutos?: number
  tiempoEstimadoInicio?: string
  tiempoEstimadoFin?: string
  deliveryStartedAt?: string
  deliveryCompletedAt?: string
  deliveryDurationSeconds?: number
  timestamps?: {
    created?: string
    ready?: string
    deliveryStarted?: string
    delivered?: string
  }
  notas?: string
  valorDelivery?: number
  requiereVuelto?: boolean
  montoVuelto?: number
  paymentDetails?: {
    cashAmount?: number
    change?: number
  }
  paymentStatus?: "paid" | "pending" | "refunded" | "failed" | null
  webpay?: any
  source?: string
  orderChannel?: string
  repartidorId?: string
  repartidorNombre?: string
  repartidorIniciales?: string
  repartidorAsignadoAt?: string
}

const formatCurrency = (value: number) => `$${Math.round(value).toLocaleString('es-CL')}`

function esPedidoPresencial(pedido: Pedido | null | undefined): boolean {
  if (!pedido) return false
  if (pedido.source === "IN_PERSON") return true
  if (pedido.orderChannel === "POS") return true
  if (pedido.cliente?.email === "caja-pos@pizzeriapalermo.cl") return true
  if (typeof pedido.cliente?.nombre === "string" && pedido.cliente.nombre.toLowerCase().includes("presencial")) return true
  if (typeof pedido.notas === "string" && (/POS\s*-\s*Venta\s+Presencial/i.test(pedido.notas) || /\[Mesa\/Lugar:/i.test(pedido.notas))) return true
  return false
}

function getPedidoMontos(pedido: Pedido | null | undefined) {
  const totalGuardado = Number(pedido?.total || 0)
  const valorDelivery = Math.max(0, Number(pedido?.valorDelivery || 0))
    
  let discountAmount = Number(pedido?.discountAmount || (pedido as any)?.descuento || (pedido as any)?.discount || 0)
  const voucherDiscount = Number(pedido?.voucherDiscount || 0)

  const subtotalGuardado = Number(pedido?.subtotal || 0)
  
  // Cálculo implícito si el backend eliminó los campos de descuento pero guardó subtotal y total
  if (discountAmount === 0 && voucherDiscount === 0 && subtotalGuardado > 0) {
    const implicitDiscount = subtotalGuardado + valorDelivery - totalGuardado;
    if (implicitDiscount > 0) {
      discountAmount = implicitDiscount;
    }
  }

  const totalDescuentos = discountAmount + voucherDiscount

  const subtotal = subtotalGuardado > 0
    ? subtotalGuardado
    : Math.max(0, totalGuardado - valorDelivery + totalDescuentos)

  return {
    subtotal,
    valorDelivery,
    descuentos: totalDescuentos,
    discountCode: pedido?.discountCode,
    discountAmount,
    voucherCode: pedido?.voucherCode,
    voucherDiscount,
    totalConDelivery: totalGuardado,
  }
}

// Helper para extraer únicamente notas especiales legítimas (excluyendo marcas de sistema como POS - Venta Presencial)
export function getSpecialOrderNote(notas?: string): string {
  if (!notas || typeof notas !== 'string') return ''

  let cleaned = notas
    .replace(/\[POS\s*-\s*Venta\s+Presencial\]/gi, '')
    .replace(/POS\s*-\s*Venta\s+Presencial/gi, '')
    .trim()

  cleaned = cleaned
    .replace(/^\|\s*/, '')
    .replace(/\s*\|$/, '')
    .replace(/\s*\|\s*\|+/g, ' | ')
    .trim()

  return cleaned
}

// Helper para detectar si un pedido activo proviene de una fecha anterior
function esPedidoDiaAnterior(fechaCreacionStr?: string): boolean {
  if (!fechaCreacionStr) return false
  try {
    const match = fechaCreacionStr.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/)
    if (match) {
      const dia = parseInt(match[1], 10)
      const mes = parseInt(match[2], 10) - 1
      const anio = parseInt(match[3], 10)
      const fechaPedido = new Date(anio, mes, dia)
      const hoy = new Date()
      hoy.setHours(0, 0, 0, 0)
      return fechaPedido < hoy
    }
  } catch {
    return false
  }
  return false
}

// Claves para almacenamiento en localStorage (mismas que usa GlobalOrderMonitor)
const TIEMPOS_STORAGE_KEY = 'admin_pedidos_tiempos'
const CUENTAS_STORAGE_KEY = 'admin_pedidos_cuentas'
const ULTIMO_UPDATE_KEY = 'admin_pedidos_ultimo_update'
const DELIVERY_STARTS_STORAGE_KEY = 'admin_pedidos_delivery_starts'

function formatDeliveryStopwatch(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

function parseIsoMs(value?: string | null): number | null {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

export default function AdminPedidos() {
  const [filtroEstado, setFiltroEstado] = useState("activos")
  const [busqueda, setBusqueda] = useState("")
  const [tiemposEstimados, setTiemposEstimados] = useState<Record<string, number>>({})
  const [cuentasRegresivas, setCuentasRegresivas] = useState<Record<string, number>>({})
  const [tiemposLocales, setTiemposLocales] = useState<Record<string, number>>({})
  const [pedidosNuevosSinAtender, setPedidosNuevosSinAtender] = useState<Set<string>>(new Set())
  const [pedidosConPocoTiempo, setPedidosConPocoTiempo] = useState<Set<string>>(new Set())
  const [pedidosConFaltaPago, setPedidosConFaltaPago] = useState<Set<string>>(new Set())
  const [pedidosConFaltaRepartidor, setPedidosConFaltaRepartidor] = useState<Set<string>>(new Set())
  const [pedidosConFaltaTiempo, setPedidosConFaltaTiempo] = useState<Set<string>>(new Set())
  const [pedidosConFaltaAceptar, setPedidosConFaltaAceptar] = useState<Set<string>>(new Set())

  const bloquearSiPendiente = (pedido: Pedido): boolean => {
    if (pedido.estado !== "Pendiente") return false;
    setPedidosConFaltaAceptar(prev => {
      const next = new Set(prev);
      next.delete(pedido.documentId);
      return next;
    });
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        setPedidosConFaltaAceptar(prev => new Set(prev).add(pedido.documentId));
        setTimeout(() => {
          setPedidosConFaltaAceptar(prev => {
            const next = new Set(prev);
            next.delete(pedido.documentId);
            return next;
          });
        }, 1450);
      });
    }
    toast({
      title: "Debes aceptar el pedido",
      description: "Primero debes aceptar el pedido (o cancelarlo) antes de interactuar con las demás opciones.",
      variant: "destructive"
    });
    return true;
  }
  // Cronómetro de delivery: timestamp (ms) de inicio cuando pasa a "En camino"
  const [deliveryStartTimes, setDeliveryStartTimes] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {}
    try {
      const raw = localStorage.getItem(DELIVERY_STARTS_STORAGE_KEY)
      return raw ? JSON.parse(raw) : {}
    } catch {
      return {}
    }
  })
  const [deliveryNowMs, setDeliveryNowMs] = useState<number>(() => Date.now())
  // Animación al presionar "Entregado" en pedidos de delivery
  const [deliveryCompletedAnim, setDeliveryCompletedAnim] = useState<Record<string, { durationSeconds: number; arrived: boolean }>>({})
  
  // Estado para el modal de impresión
  const [modalImpresionAbierto, setModalImpresionAbierto] = useState(false)
  const [pedidoAImprimir, setPedidoAImprimir] = useState<Pedido | null>(null)

  // Estado para tracking de botones en proceso (aunque con optimistic update no es necesario)
  const [botonesEnProceso, setBotonesEnProceso] = useState<Set<string>>(new Set())
  const [cashStandbyOrders, setCashStandbyOrders] = useState<CashStandbyOrder[]>([])
  const [morphingToCashStandby, setMorphingToCashStandby] = useState<Set<string>>(new Set())

  // Escuchar en tiempo real todos los pedidos delivery en efectivo pendientes de rendición
  // Persiste aunque se cierre el sistema, cambie el turno o pase al día siguiente
  useEffect(() => {
    const q = query(
      collection(db, "orders"),
      where("deliveryCashPending", "==", true)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: CashStandbyOrder[] = snapshot.docs.map((docSnap) => {
          const data: any = docSnap.data();
          const rawNum =
            data.orderNumber ||
            data.numeroPedido ||
            docSnap.id.slice(-4).toUpperCase();
          const pagosCombinados =
            Array.isArray(data.pagosCombinados) && data.pagosCombinados.length > 0
              ? data.pagosCombinados
              : null;
          const montoEfectivo = pagosCombinados
            ? pagosCombinados
                .filter((p: any) => String(p?.metodo || "").toLowerCase().includes("efectivo"))
                .reduce((acc: number, p: any) => acc + (Number(p?.monto) || 0), 0)
            : Number(data.total || 0);
          const rawDate =
            data.createdAt ||
            data.fechaCreacion ||
            data.fecha ||
            data.timestamp ||
            data.fechaPedido ||
            data.deliveryCashPendingAt;
          let orderDateIso: string | undefined;
          if (rawDate) {
            if (typeof rawDate?.toDate === "function") {
              orderDateIso = rawDate.toDate().toISOString();
            } else if (typeof rawDate?.seconds === "number") {
              orderDateIso = new Date(rawDate.seconds * 1000).toISOString();
            } else if (rawDate instanceof Date) {
              orderDateIso = rawDate.toISOString();
            } else if (typeof rawDate === "string") {
              orderDateIso = rawDate;
            }
          }
          return {
            documentId: docSnap.id,
            orderNumber: String(rawNum).replace("#", "").trim(),
            total: montoEfectivo,
            repartidor:
              data.repartidorNombre ||
              data.repartidorAsignado ||
              data.deliveryDriverName ||
              undefined,
            repartidorIniciales: data.repartidorIniciales || undefined,
            cliente: data.cliente?.nombre || undefined,
            pendingAt: data.deliveryCashPendingAt || undefined,
            orderDate: orderDateIso,
          };
        });
        // Ordenar por fecha de entrada a standby (más antiguo primero)
        list.sort((a, b) => (a.pendingAt || "").localeCompare(b.pendingAt || ""));
        setCashStandbyOrders(list);
      },
      (err) => {
        console.error("Error al escuchar pedidos en standby de efectivo:", err);
      }
    );
    return () => unsubscribe();
  }, []);

  // Estado para repartidores y envío de WhatsApp
  const [repartidores, setRepartidores] = useState<DeliveryDriverContact[]>([])
  const [enviandoWhatsAppId, setEnviandoWhatsAppId] = useState<string | null>(null)

  // Estado para confirmación de cancelación de pedido
  const [pedidoACancelar, setPedidoACancelar] = useState<Pedido | null>(null)
  const [cancelandoPedido, setCancelandoPedido] = useState(false)

  const cargarRepartidores = useCallback(async () => {
    try {
      const config = await getDeliveryDriverConfig()
      setRepartidores(config.contactos || [])
    } catch (err) {
      console.error("Error cargando repartidores:", err)
    }
  }, [])

  useEffect(() => {
    cargarRepartidores()
  }, [cargarRepartidores])

  const repartidoresActivos = useMemo(() => {
    return repartidores.filter(r => r.activo)
  }, [repartidores])

  // Estado para el menú desplegable de repartidores y métodos de pago anclados directamente al botón
  const [menuRepartidorAbiertoId, setMenuRepartidorAbiertoId] = useState<string | null>(null)
  const [menuPagoAbiertoId, setMenuPagoAbiertoId] = useState<string | null>(null)
  const [modoPagoCombinado, setModoPagoCombinado] = useState(false)
  const [pagosCombinadosDraft, setPagosCombinadosDraft] = useState<Partial<Record<"Efectivo" | "Tarjeta" | "Transferencia", string>>>({})
  const [guardandoPagoCombinado, setGuardandoPagoCombinado] = useState(false)

  // Cerrar menú al hacer clic fuera del desplegable
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target && !target.closest("[data-repartidor-dropdown]")) {
        setMenuRepartidorAbiertoId(null)
      }
      if (target && !target.closest("[data-metodo-pago-dropdown]")) {
        setMenuPagoAbiertoId(null)
      }
    }

    if (menuRepartidorAbiertoId || menuPagoAbiertoId) {
      document.addEventListener("mousedown", handleClickOutside)
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [menuRepartidorAbiertoId, menuPagoAbiertoId])

  // Referencias para tracking
  const pedidosNotificadosRef = useRef<Set<string>>(new Set());

  const { pedidos, isLoading, error, actualizarEstado: actualizarEstadoOriginal } = useFormattedAdminOrders(filtroEstado)
  const { toast } = useToast()

  const handleConfirmCashDelivered = useCallback(async (documentId: string) => {
    await updateDoc(doc(db, "orders", documentId), {
      deliveryCashPending: false,
      deliveryCashConfirmedAt: new Date().toISOString(),
      paymentStatus: "paid",
    });
    toast({
      title: "Dinero confirmado",
      description: "La rendición en efectivo del delivery fue registrada y el pedido pasó a Pagado.",
    });
  }, [toast]);
  
  // Usar el contexto global de alarmas
  const { 
    reproducirAlarmaNuevoPedido, 
    reproducirAlarmaTiempoAgotandose, 
    iniciarAlarmaRepetitiva, 
    detenerAlarmaRepetitiva,
    detenerAudiosInmediatamente,
    alarmaActiva 
  } = useAlarms();
  // Función para marcar un pedido como atendido (actualiza la visualización)
  const marcarPedidoAtendido = useCallback((pedidoId: string) => {
    // Actualizar el conjunto de pedidos sin atender
    setPedidosNuevosSinAtender(prev => {
      const nuevos = new Set(prev);
      nuevos.delete(pedidoId);
      
      // 🔇 DETENER AUDIOS SOLO SI NO QUEDAN MÁS PEDIDOS SIN ATENDER
      if (nuevos.size === 0) {
        console.log('✅ Último pedido atendido - deteniendo alarmas');
        detenerAudiosInmediatamente();
      } else {
        console.log(`⏳ Quedan ${nuevos.size} pedido(s) sin atender - alarmas continúan`);
      }
      
      return nuevos;
    });
    
    // Eliminar de los pedidos notificados localmente
    pedidosNotificadosRef.current.delete(pedidoId);
  }, [detenerAudiosInmediatamente]);
  
  // Sincronizar timestamps de inicio de delivery desde Firestore y ticker de 1s
  useEffect(() => {
    const updates: Record<string, number> = {}
    let hasChanges = false
    pedidos.forEach(p => {
      const esDelivery = p.tipoEntrega === "Delivery" || Number(p.valorDelivery || 0) > 0
      if (!esDelivery) return
      if (p.estado === "En camino") {
        const remoteMs =
          parseIsoMs(p.deliveryStartedAt) ??
          parseIsoMs(p.timestamps?.deliveryStarted) ??
          parseIsoMs(p.timestamps?.ready)
        if (remoteMs && !deliveryStartTimes[p.documentId]) {
          updates[p.documentId] = remoteMs
          hasChanges = true
        }
      }
    })
    if (hasChanges) {
      setDeliveryStartTimes(prev => {
        const next = { ...prev, ...updates }
        try {
          localStorage.setItem(DELIVERY_STARTS_STORAGE_KEY, JSON.stringify(next))
        } catch {}
        return next
      })
    }
  }, [pedidos, deliveryStartTimes])

  const hasActiveDelivery = pedidos.some(
    p => (p.tipoEntrega === "Delivery" || Number(p.valorDelivery || 0) > 0) && p.estado === "En camino"
  )

  useEffect(() => {
    if (!hasActiveDelivery) return
    setDeliveryNowMs(Date.now())
    const interval = setInterval(() => {
      setDeliveryNowMs(Date.now())
    }, 1000)
    return () => clearInterval(interval)
  }, [hasActiveDelivery])

  // Función para actualizar estado con atención automática y feedback instantáneo
  const actualizarEstado = useCallback(async (pedidoId: string, nuevoEstado: Pedido['estado']) => {
    const pedidoActual = pedidos.find(p => p.documentId === pedidoId);
    const esDelivery = Boolean(
      pedidoActual && (pedidoActual.tipoEntrega === "Delivery" || Number(pedidoActual.valorDelivery || 0) > 0)
    );

    // 🛡️ VERIFICACIÓN: Si se presiona "Entregado", verificar que no quede como "Por Pagar"
    if (nuevoEstado === "Entregado") {
      if (pedidoActual && (pedidoActual.metodoPago === "Por Pagar" || !pedidoActual.metodoPago)) {
        setPedidosConFaltaPago(prev => new Set(prev).add(pedidoId));
        toast({
          title: "Método de pago requerido",
          description: "El pedido está marcado como 'Por Pagar'. Selecciona Efectivo, Tarjeta o Transferencia en el desplegable al lado de '$ Por Pagar' antes de marcarlo como Entregado.",
          variant: "destructive"
        });
        return;
      }

      // 🛡️ VERIFICACIÓN: Si es Delivery, exigir repartidor seleccionado antes de marcar como Entregado
      if (esDelivery) {
        const tieneRepartidor = Boolean(
          pedidoActual?.repartidorId ||
          pedidoActual?.repartidorIniciales ||
          pedidoActual?.repartidorNombre
        );
        if (!tieneRepartidor) {
          // Reiniciar animación si ya estaba activa y disparar transición a rojo -> color original
          setPedidosConFaltaRepartidor(prev => {
            const next = new Set(prev);
            next.delete(pedidoId);
            return next;
          });
          if (typeof window !== 'undefined') {
            requestAnimationFrame(() => {
              setPedidosConFaltaRepartidor(prev => new Set(prev).add(pedidoId));
              setTimeout(() => {
                setPedidosConFaltaRepartidor(prev => {
                  const next = new Set(prev);
                  next.delete(pedidoId);
                  return next;
                });
              }, 1450);
            });
          }
          toast({
            title: "Repartidor requerido",
            description: "Debes seleccionar un repartidor en el botón de delivery antes de marcar este pedido como Entregado.",
            variant: "destructive"
          });
          return;
        }
      }
    }

    // 🚀 Marcar el pedido como atendido INMEDIATAMENTE (feedback visual)
    marcarPedidoAtendido(pedidoId);

    // 🛵 Lógica especial para Delivery: inicio de cronómetro al pasar a "En camino"
    let extraOptions: { deliveryStartedAt?: string; deliveryDurationSeconds?: number; delayHideMs?: number } | undefined;

    if (esDelivery && nuevoEstado === "En camino") {
      const nowMs = Date.now();
      const startedIso = new Date(nowMs).toISOString();
      extraOptions = { deliveryStartedAt: startedIso };

      setDeliveryStartTimes(prev => {
        const next = { ...prev, [pedidoId]: nowMs };
        try {
          localStorage.setItem(DELIVERY_STARTS_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      setDeliveryNowMs(nowMs);

      // Desaparece el tiempo restante configurado en la barra de progreso
      setCuentasRegresivas(prev => {
        const next = { ...prev };
        delete next[pedidoId];
        return next;
      });
      setPedidosConPocoTiempo(prev => {
        const nuevos = new Set(prev);
        nuevos.delete(pedidoId);
        return nuevos;
      });
    }

    const esEfectivoDelivery =
      esDelivery &&
      nuevoEstado === "Entregado" &&
      String(pedidoActual?.metodoPago || "").toLowerCase().includes("efectivo");

    // 🛵 Lógica especial para Delivery: detener cronómetro, registrar tiempo y disparar animación al pasar a "Entregado"
    if (esDelivery && nuevoEstado === "Entregado") {
      const nowMs = Date.now();
      const startMs =
        deliveryStartTimes[pedidoId] ??
        parseIsoMs(pedidoActual?.deliveryStartedAt) ??
        parseIsoMs(pedidoActual?.timestamps?.deliveryStarted) ??
        parseIsoMs(pedidoActual?.timestamps?.ready);

      const durationSeconds = startMs ? Math.max(0, Math.floor((nowMs - startMs) / 1000)) : 0;
      const startIso = startMs ? new Date(startMs).toISOString() : undefined;

      extraOptions = {
        deliveryDurationSeconds: durationSeconds,
        ...(startIso ? { deliveryStartedAt: startIso } : {}),
      };

      // Bloquear botón durante la animación + guardado
      setBotonesEnProceso(prev => new Set(prev).add(pedidoId));

      // 1. Detener cronómetro y disparar desplazamiento de la moto hacia el cronómetro (1450ms)
      setDeliveryCompletedAnim(prev => ({
        ...prev,
        [pedidoId]: { durationSeconds, arrived: false },
      }));

      // 2. Justo al llegar la moto al cronómetro, transformar el reloj de aguja en check animado
      await new Promise(resolve => setTimeout(resolve, 1380));
      setDeliveryCompletedAnim(prev =>
        prev[pedidoId] ? { ...prev, [pedidoId]: { ...prev[pedidoId], arrived: true } } : prev
      );

      // 3. Pausa visual para apreciar el check animado con la moto fija al lado del cronómetro
      await new Promise(resolve => setTimeout(resolve, 950));

      // 4. Si es Delivery con Efectivo: animar contracción hacia el costado derecho (standby)
      if (esEfectivoDelivery) {
        setMorphingToCashStandby(prev => new Set(prev).add(pedidoId));
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      // Limpiar startTime de localStorage tras finalizar
      setDeliveryStartTimes(prev => {
        const next = { ...prev };
        delete next[pedidoId];
        try {
          localStorage.setItem(DELIVERY_STARTS_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    }
    
    // 🚀 Limpiar estados locales INMEDIATAMENTE para feedback instantáneo
    if (nuevoEstado === "Entregado" || nuevoEstado === "Cancelado") {
      setCuentasRegresivas(prev => {
        const next = { ...prev };
        delete next[pedidoId];
        return next;
      });
      
      setPedidosConPocoTiempo(prev => {
        const nuevos = new Set(prev);
        nuevos.delete(pedidoId);
        return nuevos;
      });

      setPedidosConFaltaPago(prev => {
        const nuevos = new Set(prev);
        nuevos.delete(pedidoId);
        return nuevos;
      });
    }

    // Bloquear el botón mientras se confirma la persistencia
    setBotonesEnProceso(prev => new Set(prev).add(pedidoId));

    try {
      // Si es Delivery en Efectivo, marcar en Firestore como pendiente de rendición de dinero
      if (esEfectivoDelivery) {
        await updateDoc(doc(db, "orders", pedidoId), {
          deliveryCashPending: true,
          deliveryCashPendingAt: new Date().toISOString(),
          paymentStatus: "pending",
        });
      }

      // Actualizar el estado en Firebase esperando confirmación
      await actualizarEstadoOriginal(pedidoId, nuevoEstado, extraOptions);
      if (nuevoEstado === "Entregado") {
        toast({
          title: esEfectivoDelivery ? "Pedido entregado — Esperando efectivo" : "Pedido entregado",
          description: esEfectivoDelivery
            ? "El pedido quedó en espera al costado derecho hasta confirmar la entrega del dinero."
            : esDelivery && extraOptions?.deliveryDurationSeconds !== undefined
            ? `Pedido entregado en ${formatDeliveryStopwatch(extraOptions.deliveryDurationSeconds)}.`
            : "El pedido ha sido marcado como entregado y finalizado correctamente.",
        });
      }
    } catch (error: any) {
      console.error('Error al actualizar estado:', error);
      toast({
        title: "Error al actualizar estado",
        description: error?.message || "No se pudo actualizar el estado del pedido en la base de datos.",
        variant: "destructive"
      });
    } finally {
      setBotonesEnProceso(prev => {
        const next = new Set(prev);
        next.delete(pedidoId);
        return next;
      });
      if (nuevoEstado === "Entregado") {
        setDeliveryCompletedAnim(prev => {
          if (!prev[pedidoId]) return prev;
          const next = { ...prev };
          delete next[pedidoId];
          return next;
        });
        setMorphingToCashStandby(prev => {
          if (!prev.has(pedidoId)) return prev;
          const next = new Set(prev);
          next.delete(pedidoId);
          return next;
        });
      }
    }
  }, [actualizarEstadoOriginal, deliveryStartTimes, marcarPedidoAtendido, pedidos, toast]);

  // Función para reembolsar pedido Webpay
  const reembolsarPedidoWebpay = async (pedidoId: string) => {
    try {
      const functions = getFunctions()
      const refundOrder = httpsCallable(functions, "refundOrder")
      await refundOrder({ orderId: pedidoId })
      toast({
        title: "Reembolso exitoso",
        description: "El pedido fue reembolsado correctamente. El inventario ha sido restaurado.",
      })
    } catch (error: any) {
      toast({
        title: "Error al reembolsar",
        description: error?.message || "No se pudo procesar el reembolso.",
        variant: "destructive",
      })
    }
  }

  // Función para marcar como pagado un pedido pendiente
  const marcarComoPagado = async (pedidoId: string) => {
    try {
      await updateDoc(doc(db, 'orders', pedidoId), {
        paymentStatus: 'paid'
      });
      toast({
        title: "Pago confirmado",
        description: "El pedido ha sido marcado como pagado exitosamente.",
      });
    } catch (error: any) {
      toast({
        title: "Error al marcar pago",
        description: error?.message || "No se pudo actualizar el estado de pago.",
        variant: "destructive",
      });
    }
  }

  // Función para seleccionar método de pago único en pedidos 'Por Pagar'
  const handleSeleccionarMetodoPago = async (pedidoId: string, nuevoMetodo: string) => {
    try {
      await updateDoc(doc(db, 'orders', pedidoId), {
        metodoPago: nuevoMetodo,
        pagosCombinados: deleteField(),
        paymentStatus: 'paid',
        eraPorPagar: true
      });

      setPedidosConFaltaPago(prev => {
        const next = new Set(prev);
        next.delete(pedidoId);
        return next;
      });

      toast({
        title: "Método de pago confirmado",
        description: `Se registró cobro con ${nuevoMetodo}.`,
      });
    } catch (error: any) {
      console.error("Error al actualizar método de pago:", error);
      toast({
        title: "Error al actualizar método",
        description: error?.message || "No se pudo actualizar el método de pago.",
        variant: "destructive"
      });
    }
  }

  // Seleccionar/deseleccionar un método dentro del modo de pago combinado
  const handleToggleMetodoCombinado = (
    metodoId: "Efectivo" | "Tarjeta" | "Transferencia",
    totalPedido: number
  ) => {
    setPagosCombinadosDraft(prev => {
      const next = { ...prev };
      if (metodoId in next) {
        delete next[metodoId];
        return next;
      }
      const seleccionActual = Object.keys(next);
      if (seleccionActual.length === 0) {
        // Primer método: dejar listo para que el cajero escriba el monto parcial
        next[metodoId] = "";
      } else {
        // Siguiente método: autocompletar con el resto pendiente del pedido
        const sumaActual = Object.values(next).reduce(
          (acc, val) => acc + (parseInt(val || "0", 10) || 0),
          0
        );
        const resto = Math.max(0, Math.round(totalPedido) - sumaActual);
        next[metodoId] = resto > 0 ? String(resto) : "";
      }
      return next;
    });
  }

  // Confirmar y guardar pago combinado en Firestore
  const handleConfirmarPagoCombinado = async (pedido: Pedido) => {
    const totalEsperado = Math.round(Number(pedido.total) || 0);
    const ordenMetodos: Array<"Efectivo" | "Tarjeta" | "Transferencia"> = [
      "Efectivo",
      "Tarjeta",
      "Transferencia",
    ];
    const pagosValidos = ordenMetodos
      .filter(m => m in pagosCombinadosDraft)
      .map(m => ({
        metodo: m,
        monto: parseInt(pagosCombinadosDraft[m] || "0", 10) || 0,
      }))
      .filter(p => p.monto > 0);

    if (pagosValidos.length < 2) {
      toast({
        title: "Selecciona al menos 2 métodos",
        description: "Para un pago combinado debes ingresar montos mayores a $0 en al menos dos métodos.",
        variant: "destructive",
      });
      return;
    }

    const sumaTotal = pagosValidos.reduce((acc, p) => acc + p.monto, 0);
    if (sumaTotal !== totalEsperado) {
      toast({
        title: "Los montos no cuadran",
        description: `La suma ($${sumaTotal.toLocaleString("es-CL")}) debe ser igual al total del pedido ($${totalEsperado.toLocaleString("es-CL")}).`,
        variant: "destructive",
      });
      return;
    }

    setGuardandoPagoCombinado(true);
    try {
      const metodoPagoLabel = pagosValidos.map(p => p.metodo).join(" + ");
      await updateDoc(doc(db, 'orders', pedido.documentId), {
        metodoPago: metodoPagoLabel,
        pagosCombinados: pagosValidos,
        paymentStatus: 'paid',
        eraPorPagar: true,
      });

      setPedidosConFaltaPago(prev => {
        const next = new Set(prev);
        next.delete(pedido.documentId);
        return next;
      });
      setMenuPagoAbiertoId(null);
      setModoPagoCombinado(false);
      setPagosCombinadosDraft({});

      const detalle = pagosValidos
        .map(p => `${p.metodo}: $${p.monto.toLocaleString("es-CL")}`)
        .join(" + ");
      toast({
        title: "Pago combinado confirmado",
        description: detalle,
      });
    } catch (error: any) {
      console.error("Error al guardar pago combinado:", error);
      toast({
        title: "Error al registrar pago combinado",
        description: error?.message || "No se pudo guardar el pago combinado.",
        variant: "destructive",
      });
    } finally {
      setGuardandoPagoCombinado(false);
    }
  }

  // Confirmar cancelación de pedido
  const handleConfirmarCancelacion = async () => {
    if (!pedidoACancelar) return;
    setCancelandoPedido(true);
    try {
      await actualizarEstado(pedidoACancelar.documentId, "Cancelado");
      toast({
        title: "Pedido cancelado",
        description: `El pedido ${pedidoACancelar.id.replace('#', '')} ha sido cancelado.`,
      });
      setPedidoACancelar(null);
    } catch (error: any) {
      console.error("Error al cancelar pedido:", error);
      toast({
        title: "Error al cancelar",
        description: error?.message || "No se pudo cancelar el pedido.",
        variant: "destructive"
      });
    } finally {
      setCancelandoPedido(false);
    }
  };

  // Funciones auxiliares
  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Pendiente": return <Clock className="w-4 h-4 text-yellow-500" />
      case "En preparación": return <Package className="w-4 h-4 text-blue-500" />
      case "En camino": return <Truck className="w-4 h-4 text-purple-500" />
      case "Pedido Listo": return <CheckCircle className="w-4 h-4 text-green-600" />
      case "Entregado": return <CheckCircle className="w-4 h-4 text-green-500" />
      case "Cancelado": return <Clock className="w-4 h-4 text-red-500" />
      default: return <Clock className="w-4 h-4 text-gray-500" />
    }
  }
  const getStatusColor = (status: string) => {
    switch (status) {
      case "Pendiente": return "bg-yellow-500"
      case "En preparación": return "bg-blue-500"
      case "En camino": return "bg-purple-500"
      case "Pedido Listo": return "bg-green-600"
      case "Entregado": return "bg-green-500"
      case "Cancelado": return "bg-red-500"
      default: return "bg-gray-500"
    }
  }
  // Obtener el próximo estado basado en el estado actual y tipo de entrega
  const getNextStatus = (current: string, tipo: string): Pedido['estado'] | null => {
    if (tipo === "Retiro") {
      switch (current) {
        case "Pendiente": return "En preparación"
        case "En preparación": return "Pedido Listo"
        case "Pedido Listo": return "Entregado"
        default: return null
      }
    } else {
      switch (current) {
        case "Pendiente": return "En preparación"
        case "En preparación": return "En camino"
        case "En camino": return "Entregado"
        default: return null
      }
    }
  }
  
  // Obtener la etiqueta amigable para el próximo estado
  const getNextStatusLabel = (current: string, tipo: string): string => {
    if (tipo === "Retiro") {
      switch (current) {
        case "Pendiente": return "Elaboración"
        case "En preparación": return "Listo"
        case "Pedido Listo": return "Entregado"
        default: return ""
      }
    } else {
      switch (current) {
        case "Pendiente": return "Elaboración"
        case "En preparación": return "Delivery"
        case "En camino": return "Entregado"
        default: return ""
      }
    }
  }

  const formatearTiempo = (seg: number) => {
    const m = Math.floor(seg/60)
    const s = seg % 60
    return `${m}:${s.toString().padStart(2,'0')}`
  }
  
  // Cargar tiempos desde localStorage al inicio y sincronizar con eventos de storage
  useEffect(() => {
    // Función para cargar datos desde localStorage
    const cargarDesdeLocalStorage = () => {
      try {
        const cuentasGuardadas = localStorage.getItem(CUENTAS_STORAGE_KEY)
        const tiemposGuardados = localStorage.getItem(TIEMPOS_STORAGE_KEY)
        
        if (cuentasGuardadas && tiemposGuardados) {
          const cuentasObj = JSON.parse(cuentasGuardadas)
          const tiemposObj = JSON.parse(tiemposGuardados)
          
          // Normalizar tiemposObj para asegurar que siempre son minutos
          if (tiemposObj && typeof tiemposObj === 'object') {
            for (const id in tiemposObj) {
              if (tiemposObj[id] > 120) {
                tiemposObj[id] = Math.round(tiemposObj[id] / 60)
              }
            }
          }
          
          setCuentasRegresivas(prev => ({ ...cuentasObj, ...prev }))
          setTiemposEstimados(prev => ({ ...tiemposObj, ...prev }))
        }
      } catch (error) {
        console.error("Error al cargar tiempos desde localStorage:", error)
      }
    }
    
    // Cargar inicialmente
    cargarDesdeLocalStorage()
    
    // Evento de almacenamiento para sincronizar entre pestañas
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === CUENTAS_STORAGE_KEY || e.key === TIEMPOS_STORAGE_KEY) {
        cargarDesdeLocalStorage()
      }
    }
    
    // Agregar listener para eventos de storage
    window.addEventListener('storage', handleStorageChange)
    
    // Limpiar listener
    return () => {
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [])

  // Función para imprimir la comanda
  const imprimirComanda = (pedido: Pedido) => {
    // 🛡️ VERIFICACIÓN: Exigir que se haya establecido un tiempo estimado antes de imprimir
    const tieneTiempoAsignado = Boolean(
      tiemposEstimados[pedido.documentId] ||
      pedido.tiempoEstimadoMinutos ||
      cuentasRegresivas[pedido.documentId] !== undefined
    );

    if (!tieneTiempoAsignado) {
      setPedidosConFaltaTiempo(prev => {
        const next = new Set(prev);
        next.delete(pedido.documentId);
        return next;
      });
      if (typeof window !== 'undefined') {
        requestAnimationFrame(() => {
          setPedidosConFaltaTiempo(prev => new Set(prev).add(pedido.documentId));
          setTimeout(() => {
            setPedidosConFaltaTiempo(prev => {
              const next = new Set(prev);
              next.delete(pedido.documentId);
              return next;
            });
          }, 1450);
        });
      }
      toast({
        title: "Tiempo requerido",
        description: "Debes establecer el tiempo estimado del pedido antes de imprimir la comanda.",
        variant: "destructive"
      });
      return;
    }

    // Guardar el pedido en el estado y abrir el modal
    setPedidoAImprimir(pedido)
    setModalImpresionAbierto(true)
    
    // Marcar el pedido como atendido (detiene la alarma)
    marcarPedidoAtendido(pedido.documentId);
  }

  // Función para imprimir desde el modal
  const confirmarImpresion = () => {
    if (!pedidoAImprimir) return;

    const printContent = document.getElementById('comanda-para-imprimir');
    if (!printContent) return;

    const printStyles = `
      <style>
        @media print {
          @page { size: 58mm auto; margin: 0; }
          body { margin: 0; padding: 4mm 3mm; font-size: 12pt; }
          .comanda-container { width: 58mm; max-width: 58mm; margin: 0 auto; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
        body { font-family: Arial, sans-serif; color: #000; }
        .comanda-container { font-size: 12px; line-height: 1.2; }
        .comanda-header { text-align: center; }
        .comanda-logo { width: 32mm; height: auto; margin: 4px auto 3px; display: block; }
        .comanda-order-number { 
          font-family: 'Arial Narrow', 'Roboto Condensed', 'Archivo Narrow', sans-serif-condensed, sans-serif;
          font-stretch: condensed;
          font-size: 26px; 
          font-weight: 800; 
          letter-spacing: -0.2px; 
          margin: 2px 0 2px; 
          line-height: 1.05;
        }
        .comanda-client-name {
          font-family: 'Arial Narrow', 'Roboto Condensed', 'Archivo Narrow', sans-serif-condensed, sans-serif;
          font-stretch: condensed;
          font-size: 16px;
          font-weight: 700;
          text-decoration: underline;
          margin: 0 0 4px;
        }
        .comanda-estimada {
          display: flex; align-items: center; justify-content: center; gap: 6px;
          font-size: 13px; font-weight: 700; margin: 4px 0 6px;
        }
        .comanda-clock {
          width: 14px; height: 14px; display: inline-block; vertical-align: middle;
        }
        .comanda-pill {
          display: inline-block; background: #fff; color: #000; 
          border: 1.5px solid #000;
          border-radius: 999px; padding: 5px 14px; font-weight: 700; 
          font-size: 13px; letter-spacing: 0.7px; margin: 6px 0 4px;
        }
        .comanda-meta { font-size: 9px; margin: 3px 0; }
        .comanda-payment { font-size: 9px; margin-top: 3px; }
        .comanda-divider { border-top: 1px solid #999; margin: 7px 0; }
        .comanda-items { margin-top: 6px; text-align: center; }
        .comanda-item { margin-bottom: 6px; }
        .comanda-item-name { font-size: 16px; font-weight: 700; text-align: center; }
        .comanda-item-detail { font-size: 14px; text-align: center; }
        .comanda-totals { text-align: center; margin-top: 6px; }
        .comanda-total-row { font-size: 12px; margin: 2px 0; }
        .comanda-total-strong { font-size: 14px; font-weight: 700; }
      </style>
    `;

    const printSingleJob = (onDone?: () => void) => {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      iframe.onload = () => {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!iframeDoc) {
          onDone?.();
          return;
        }

        iframeDoc.open();
        iframeDoc.write(printStyles + printContent.innerHTML);
        iframeDoc.close();

        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();

          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
            onDone?.();
          }, 150);
        }, 200);
      };

      iframe.src = 'about:blank';
    };

    // Enviar 2 trabajos de impresión independientes para que el driver POS-80 active el autocorte entre copias
    printSingleJob(() => {
      setTimeout(() => {
        printSingleJob(() => {
          setModalImpresionAbierto(false);

          if (pedidoAImprimir.documentId) {
            marcarPedidoAtendido(pedidoAImprimir.documentId);

            setPedidosNuevosSinAtender(prev => {
              const updated = new Set(prev);
              updated.delete(pedidoAImprimir.documentId);
              return updated;
            });

            setPedidosConPocoTiempo(prev => {
              const updated = new Set(prev);
              updated.delete(pedidoAImprimir.documentId);
              return updated;
            });
          }
        });
      }, 250);
    });
  }
  
  // Función para asignar y/o enviar los datos del delivery a WhatsApp de un repartidor específico
  const enviarPedidoAWhatsApp = async (pedido: Pedido, repartidor: DeliveryDriverContact) => {
    const esDelivery = pedido.tipoEntrega === "Delivery" || Number(pedido.valorDelivery || 0) > 0;
    if (!esDelivery) return;
    
    setEnviandoWhatsAppId(pedido.documentId);

    try {
      // 1. Guardar siempre el repartidor asignado en Firestore
      const asignadoAt = new Date().toISOString();
      await updateDoc(doc(db, "orders", pedido.documentId), {
        repartidorId: repartidor.id,
        repartidorNombre: repartidor.nombre,
        repartidorIniciales: repartidor.iniciales,
        repartidorAsignadoAt: asignadoAt,
        repartidor: {
          id: repartidor.id,
          nombre: repartidor.nombre,
          iniciales: repartidor.iniciales,
          telefono: repartidor.telefono,
        },
      });

      // Actualizar estado local del pedido para reflejo inmediato
      pedido.repartidorId = repartidor.id;
      pedido.repartidorNombre = repartidor.nombre;
      pedido.repartidorIniciales = repartidor.iniciales;
      pedido.repartidorAsignadoAt = asignadoAt;

      // 2. Si el pedido tiene dirección (ej: web), enviamos los datos por WhatsApp al repartidor
      if (pedido.direccion && repartidor.telefono) {
        const { valorDelivery, totalConDelivery } = getPedidoMontos(pedido);
        const numeroPedido = String(pedido.orderNumber || pedido.id || '').replace('#', '').trim();
        const telefonoCliente = pedido.cliente?.telefono || 'No informado';
        const direccionEntrega = `${pedido.direccion.calle || ''} ${pedido.direccion.numero || ''}${pedido.direccion.comuna ? `, ${pedido.direccion.comuna}` : ''}`.trim();
        const referenciaDomicilio = pedido.direccion.referencia?.trim() || 'Sin referencia';
        const linkGoogleMaps = pedido.direccion.lat && pedido.direccion.lng
          ? `https://www.google.com/maps?q=${pedido.direccion.lat},${pedido.direccion.lng}`
          : 'No disponible';

        const metodoLower = String(pedido.metodoPago || '').toLowerCase();
        let bloquePago = '';

        if (metodoLower.includes('efectivo')) {
          const pagaCon = Number(pedido.paymentDetails?.cashAmount || pedido.montoVuelto || 0);
          const vuelto = Number(
            pedido.paymentDetails?.change ??
            (pedido.requiereVuelto && pedido.montoVuelto ? pedido.montoVuelto - totalConDelivery : 0)
          );
          bloquePago = `      💵 Efectivo\n      └ Con: ${pagaCon > 0 ? formatCurrency(pagaCon) : '$0'}\n      └ Vuelto: ${formatCurrency(Math.max(0, vuelto))}`;
        } else if (metodoLower.includes('transferencia')) {
          bloquePago = `      🏦 Transferencia`;
        } else {
          bloquePago = `      💳 Tarjeta (POS)`;
        }

        const mensaje = [
          `🔢 Pedido ${numeroPedido}`,
          `📞 ${telefonoCliente}`,
          `🏠 ${direccionEntrega}`,
          `📌 ${referenciaDomicilio}`,
          `📍 ${linkGoogleMaps}`,
          `💲 Pago: `,
          bloquePago,
          `🚗 ${formatCurrency(valorDelivery)}`,
        ].join('\n');

        const functions = getFunctions();
        const sendDeliveryDataWhatsApp = httpsCallable(functions, "sendDeliveryDataWhatsApp");

        const response = await sendDeliveryDataWhatsApp({
          phone: repartidor.telefono,
          message: mensaje,
        });

        const result = response as { data?: { success?: boolean } };

        if (!result.data?.success) {
          throw new Error("No se pudo enviar el WhatsApp al repartidor");
        }

        toast({
          title: "Datos enviados a WhatsApp",
          description: `Delivery asignado y enviado a ${repartidor.nombre} (${repartidor.iniciales}).`,
        });
      } else {
        // Pedido de venta presencial o sin dirección registrada
        toast({
          title: "Repartidor asignado",
          description: `Delivery asignado a ${repartidor.nombre} (${repartidor.iniciales}).`,
        });
      }
    } catch (error: any) {
      console.error("Error al asignar repartidor o enviar WhatsApp:", error);
      toast({
        title: "Atención",
        description: error?.message || "Se asignó el repartidor pero hubo un detalle con el envío de WhatsApp.",
        variant: "destructive",
      });
    } finally {
      setEnviandoWhatsAppId(null);
    }
  }

  // Establecer tiempo estimado
  const establecerTiempoEstimado = useCallback(async (pedidoId: string, minutos: number) => {
    try {
      console.log(`Solicitando establecer tiempo estimado: ${pedidoId}, ${minutos} minutos`)
      
      // Actualización optimista inmediata en el estado local de pedidos
      setTiemposEstimados(prev => ({ ...prev, [pedidoId]: minutos }))
      const segundos = Math.round(minutos * 60)
      setCuentasRegresivas(prev => ({ ...prev, [pedidoId]: segundos }))
      
      // Usar el método global si está disponible
      if (typeof window !== 'undefined' && 'establecerTiempoEstimadoGlobal' in window) {
        // @ts-ignore
        const resultado = await window.establecerTiempoEstimadoGlobal(pedidoId, minutos)
        
        if (resultado) {
          console.log(`✅ Tiempo estimado establecido globalmente para pedido ${pedidoId}: ${minutos} minutos`)
          marcarPedidoAtendido(pedidoId);
        }
      } else {
        console.warn('Método global para establecer tiempo no disponible. Usando método local como fallback.')
        
        // Código de fallback
        const inicio = new Date()
        const fin = new Date(inicio.getTime() + minutos * 60000)
        
        await updateDoc(doc(db,'orders',pedidoId), {
          tiempoEstimadoMinutos: minutos,
          tiempoEstimadoInicio: inicio.toISOString(),
          tiempoEstimadoFin: fin.toISOString()
        })
        
        marcarPedidoAtendido(pedidoId);
        console.log(`✅ Tiempo establecido correctamente: ${segundos} segundos`)
      }
    } catch (error) {
      console.error("Error al establecer tiempo estimado:", error)
    }
  }, [marcarPedidoAtendido])

  // Sumar o restar 5 minutos al tiempo de espera (rango permitido: 10 min a 90 min)
  const handleCambioTiempo = useCallback(async (pedidoId: string, delta: number) => {
    const raw = tiemposLocales[pedidoId] ?? tiemposEstimados[pedidoId] ?? 30
    const current = raw > 120 ? Math.round(raw / 60) : raw
    const nuevo = Math.min(90, Math.max(10, current + delta))
    if (nuevo === current) return
    setTiemposLocales(prev => ({ ...prev, [pedidoId]: nuevo }))
    await establecerTiempoEstimado(pedidoId, nuevo)
  }, [tiemposLocales, tiemposEstimados, establecerTiempoEstimado])

  // Iniciar tiempo directamente con los minutos actuales (por defecto 30 min)
  const handleIniciarTiempoDirecto = useCallback(async (pedidoId: string) => {
    const raw = tiemposLocales[pedidoId] ?? tiemposEstimados[pedidoId] ?? 30
    const minutos = raw > 120 ? Math.round(raw / 60) : raw
    setTiemposLocales(prev => ({ ...prev, [pedidoId]: minutos }))
    await establecerTiempoEstimado(pedidoId, minutos)
  }, [tiemposLocales, tiemposEstimados, establecerTiempoEstimado])

  // lógica de cuenta regresiva (solo para visualización)
  useEffect(() => {
    const iv = setInterval(() => {
      setCuentasRegresivas(prev => {
        const next = { ...prev }
        // Crear un conjunto temporal para actualizar pedidosConPocoTiempo
        const nuevosPocoTiempo = new Set<string>()
        
        for (const id in next) {
          if (next[id] > 0) {
            // Actualizar visualización de pedidos con poco tiempo (solo visualización)
            if (next[id] <= 180) {
              nuevosPocoTiempo.add(id)
            }
            
            next[id]--
          }
        }
        
        // Actualizar el estado de pedidos con poco tiempo solo si cambió para evitar re-renders innecesarios
        setPedidosConPocoTiempo(prevPoco => {
          if (
            prevPoco.size === nuevosPocoTiempo.size &&
            [...nuevosPocoTiempo].every(id => prevPoco.has(id))
          ) {
            return prevPoco
          }
          return nuevosPocoTiempo
        })
        
        return next
      })
    }, 1000)
    return () => clearInterval(iv)
  }, [])

  // Sincronizar con pedidos pendientes (no activar alarmas, solo estado visual)
  useEffect(() => {
    // No hacer nada si está cargando
    if (isLoading) return;
    
    // Actualizar el estado visual de pedidos sin atender
    const pedidosPendientes = pedidos.filter(p => p.estado === "Pendiente");
    
    // Verificar si hay pedidos pendientes que no estemos mostrando como nuevos
    const pendientesIds = new Set(pedidosPendientes.map(p => p.documentId));
    const nuevosVisuales = new Set<string>();
    
    // Mantenemos como "nuevos visuales" solo los que siguen pendientes
    pendientesIds.forEach(id => {
      if (pedidosNotificadosRef.current.has(id)) {
        nuevosVisuales.add(id);
      }
    });
    
    // Actualizar estado visual si es diferente
    if (nuevosVisuales.size !== pedidosNuevosSinAtender.size || 
        ![...nuevosVisuales].every(id => pedidosNuevosSinAtender.has(id))) {
      setPedidosNuevosSinAtender(nuevosVisuales);
    }
    
  }, [pedidos, isLoading, pedidosNuevosSinAtender]);

  // Limpiar recursos al desmontar el componente
  useEffect(() => {
    return () => {
      // No es necesario limpiar el intervalo de alarma ya que se maneja en el contexto
    };
  }, []);

  // Detectar pedidos con poco tiempo al cargar
  useEffect(() => {
    // Esto se ejecutará una vez al cargar el componente para identificar
    // pedidos que ya tienen poco tiempo restante
    setCuentasRegresivas(prev => {
      const nuevosPocoTiempo = new Set<string>(pedidosConPocoTiempo);
      
      // Verificar si hay pedidos que ya estén con menos de 3 minutos
      for (const id in prev) {
        if (prev[id] <= 180) {
          nuevosPocoTiempo.add(id);
        }
      }
      
      // Si encontramos nuevos pedidos con poco tiempo, actualizar el estado
      if (nuevosPocoTiempo.size > pedidosConPocoTiempo.size) {
        setPedidosConPocoTiempo(nuevosPocoTiempo);
      }
      
      return prev;
    });
  }, []);

  // Restaurar y sincronizar tiempos cuando cambian los pedidos o finaliza la carga inicial
  useEffect(() => {
    if (isLoading || !pedidos.length) return;

    const nowMs = Date.now();
    const idsPocoTiempo: string[] = [];

    setTiemposEstimados(prevTiempos => {
      let tiemposChanged = false;
      const newTiempos = { ...prevTiempos };

      pedidos.forEach(p => {
        if (p.tiempoEstimadoInicio && p.tiempoEstimadoMinutos && !["Entregado", "Cancelado", "En camino"].includes(p.estado)) {
          if (newTiempos[p.documentId] !== p.tiempoEstimadoMinutos) {
            newTiempos[p.documentId] = p.tiempoEstimadoMinutos;
            tiemposChanged = true;
          }
        }
      });

      return tiemposChanged ? newTiempos : prevTiempos;
    });

    pedidos.forEach(p => {
      if (p.tiempoEstimadoInicio && p.tiempoEstimadoMinutos && !["Entregado", "Cancelado", "En camino"].includes(p.estado)) {
        const ini = new Date(p.tiempoEstimadoInicio).getTime();
        const total = p.tiempoEstimadoMinutos * 60;
        const trans = Math.floor((nowMs - ini) / 1000);
        const rest = Math.max(0, total - trans);
        if (rest <= 180) {
          idsPocoTiempo.push(p.documentId);
        }
      }
    });

    setCuentasRegresivas(prevCuentas => {
      let cuentasChanged = false;
      const newCuentas = { ...prevCuentas };

      // Eliminar pedidos entregados, cancelados o en camino (delivery)
      for (const id in newCuentas) {
        const pedido = pedidos.find(p => p.documentId === id);
        if (pedido && (pedido.estado === "Entregado" || pedido.estado === "Cancelado" || pedido.estado === "En camino")) {
          delete newCuentas[id];
          cuentasChanged = true;
        }
      }

      // Sincronizar pedidos activos que aún no tienen cuenta regresiva iniciada o presentan desfase
      pedidos.forEach(p => {
        if (p.tiempoEstimadoInicio && p.tiempoEstimadoMinutos && !["Entregado", "Cancelado", "En camino"].includes(p.estado)) {
          const ini = new Date(p.tiempoEstimadoInicio).getTime();
          const total = p.tiempoEstimadoMinutos * 60;
          const trans = Math.floor((nowMs - ini) / 1000);
          const rest = Math.max(0, total - trans);

          if (newCuentas[p.documentId] === undefined || Math.abs(newCuentas[p.documentId] - rest) > 5) {
            newCuentas[p.documentId] = rest;
            cuentasChanged = true;
          }
        }
      });

      return cuentasChanged ? newCuentas : prevCuentas;
    });

    if (idsPocoTiempo.length > 0) {
      setPedidosConPocoTiempo(prevPoco => {
        let changed = false;
        const nuevos = new Set(prevPoco);
        idsPocoTiempo.forEach(id => {
          if (!nuevos.has(id)) {
            nuevos.add(id);
            changed = true;
          }
        });
        return changed ? nuevos : prevPoco;
      });
    }
  }, [pedidos, isLoading]);

  // Este efecto se elimina porque ahora la sincronización con Firebase se hace en el GlobalOrderMonitor
  useEffect(() => {
    // La sincronización con Firebase ahora se maneja en el GlobalOrderMonitor
    return () => {}
  }, [])

  // Filtrar pedidos: nunca mostrar en el panel admin pedidos online con pago pendiente o rechazado
  const pedidosFiltrados = pedidos.filter(p => {
    if (p.estado === 'Pago Pendiente' || p.estado === 'Pago Rechazado') {
      return false
    }
    return (
      busqueda === '' ||
      p.id.toLowerCase().includes(busqueda.toLowerCase()) ||
      (p.cliente && p.cliente.nombre && p.cliente.nombre.toLowerCase().includes(busqueda.toLowerCase()))
    )
  })

  if (isLoading) return <div className="min-h-screen bg-gray-50 dark:bg-gray-900"><p className="p-8 text-center dark:text-white">Cargando pedidos...</p></div>

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <style>{`
        @keyframes popoverDeliveryIn {
          0% {
            opacity: 0;
            transform: translateY(16px) scale(0.88);
          }
          60% {
            opacity: 1;
            transform: translateY(-3px) scale(1.02);
          }
          80% {
            transform: translateY(1px) scale(0.99);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes popoverItemFade {
          0% {
            opacity: 0;
            transform: translateX(-6px);
          }
          100% {
            opacity: 1;
            transform: translateX(0);
          }
        }
        .delivery-icon-track {
          position: relative !important;
          flex: 1 1 0% !important;
          height: 100% !important;
          min-width: 0 !important;
          clip-path: inset(-24px -12px -24px 0px) !important;
        }
        .delivery-icon-mover {
          position: absolute !important;
          top: auto !important;
          bottom: -8px !important;
          left: 0%;
          transform: translate3d(0%, 0, 0);
          display: flex !important;
          align-items: flex-end !important;
          padding-bottom: 0 !important;
          width: max-content !important;
          height: auto !important;
          white-space: nowrap !important;
          will-change: left, transform !important;
        }
        .delivery-icon-mover img {
          height: 58px !important;
          width: auto !important;
          max-width: none !important;
          flex-shrink: 0 !important;
        }
        @keyframes deliveryEnterFromLeft {
          0% {
            left: 0%;
            transform: translate3d(-115%, 0, 0);
            opacity: 0.35;
          }
          100% {
            left: 0%;
            transform: translate3d(0%, 0, 0);
            opacity: 1;
          }
        }
        .delivery-icon-mover.delivery-icon-enter {
          animation: deliveryEnterFromLeft 680ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
        }
        @keyframes deliverySlideToTimer {
          0% {
            left: 0%;
            transform: translate3d(0%, 0, 0);
          }
          100% {
            left: 100%;
            transform: translate3d(-100%, 0, 0);
          }
        }
        .delivery-icon-mover.delivery-icon-sliding {
          animation: deliverySlideToTimer 1450ms cubic-bezier(0.22, 0.88, 0.24, 1) forwards !important;
        }
        @keyframes deliveryCheckPop {
          0% {
            opacity: 0;
            transform: scale(0.35) rotate(-25deg);
          }
          55% {
            opacity: 1;
            transform: scale(1.22) rotate(6deg);
          }
          78% {
            transform: scale(0.92) rotate(-2deg);
          }
          100% {
            opacity: 1;
            transform: scale(1) rotate(0deg);
          }
        }
        @keyframes deliveryCheckStroke {
          0% {
            stroke-dashoffset: 24;
          }
          100% {
            stroke-dashoffset: 0;
          }
        }
        .delivery-check-pop {
          animation: deliveryCheckPop 520ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards !important;
          transform-origin: center center !important;
        }
        .delivery-check-path {
          stroke-dasharray: 24 !important;
          stroke-dashoffset: 24;
          animation: deliveryCheckStroke 380ms cubic-bezier(0.22, 1, 0.36, 1) 120ms forwards !important;
        }
        @keyframes deliveryBarFadeIn {
          0% {
            opacity: 0;
            transform: scale(0.98);
          }
          100% {
            opacity: 1;
            transform: scale(1);
          }
        }
        .delivery-bar-enter {
          animation: deliveryBarFadeIn 320ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
        }
        @keyframes deliveryRoadBump {
          0% {
            transform: translateY(0px) rotate(0deg);
          }
          14% {
            transform: translateY(-2.5px) rotate(-1.4deg);
          }
          28% {
            transform: translateY(0.5px) rotate(0.6deg);
          }
          42% {
            transform: translateY(-1.5px) rotate(-0.8deg);
          }
          55% {
            transform: translateY(0px) rotate(0.4deg);
          }
          68% {
            transform: translateY(-3px) rotate(-1.8deg);
          }
          82% {
            transform: translateY(0.8px) rotate(0.9deg);
          }
          92% {
            transform: translateY(-1px) rotate(-0.4deg);
          }
          100% {
            transform: translateY(0px) rotate(0deg);
          }
        }
        .delivery-driving-motion {
          transform-origin: center bottom !important;
          animation: deliveryRoadBump 1.15s ease-in-out infinite !important;
          will-change: transform !important;
        }
        @keyframes missingDriverFlash {
          0% {
            background-color: #22c55e;
            border-color: #16a34a;
            box-shadow: 0 0 0 0 rgba(239, 68, 68, 0);
            transform: scale(1);
          }
          22% {
            background-color: #dc2626;
            border-color: #b91c1c;
            box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.45);
            transform: scale(1.06);
          }
          55% {
            background-color: #dc2626;
            border-color: #b91c1c;
            box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.3);
            transform: scale(1.03);
          }
          100% {
            background-color: #22c55e;
            border-color: #16a34a;
            box-shadow: 0 0 0 0 rgba(239, 68, 68, 0);
            transform: scale(1);
          }
        }
        .animate-missing-driver {
          animation: missingDriverFlash 1400ms cubic-bezier(0.22, 1, 0.36, 1) forwards !important;
        }
        @keyframes popoverPaymentIn {
          0% {
            opacity: 0;
            transform: translateY(-14px) scale(0.9);
          }
          60% {
            opacity: 1;
            transform: translateY(2px) scale(1.02);
          }
          80% {
            transform: translateY(-1px) scale(0.99);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .animate-delivery-dropdown {
          transform-origin: bottom right !important;
          animation: popoverDeliveryIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) both !important;
          will-change: transform, opacity !important;
        }
        .animate-payment-dropdown {
          transform-origin: top left !important;
          animation: popoverPaymentIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) both !important;
          will-change: transform, opacity !important;
        }
        .animate-delivery-item {
          animation: popoverItemFade 0.25s ease-out both !important;
        }
      `}</style>
      <main className="container mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold dark:text-white">Gestión de Pedidos</h1>
            <p className="text-gray-600 dark:text-gray-300">Administra y actualiza el estado de los pedidos</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:flex-initial">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <Input placeholder="Buscar por ID o cliente" value={busqueda} onChange={e=>setBusqueda(e.target.value)} className="pl-10 w-full md:w-64" />
            </div>
            <div className="flex items-center gap-2 w-full md:w-auto">
              <Filter className="w-4 h-4 text-gray-500" />
              <label htmlFor="filtroEstado" className="sr-only">Filtrar estado</label>
              <select
                id="filtroEstado"
                value={filtroEstado}
                onChange={e => setFiltroEstado(e.target.value)}
                className="border rounded px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:text-white flex-1 md:flex-initial"
              >
                <option value="activos">Activos</option>
                <option value="todos">Todos</option>
                <option value="Pendiente">Pendiente</option>
                <option value="En preparación">En preparación</option>
                <option value="En camino">En camino</option>
                <option value="Pedido Listo">Pedido Listo</option>
                <option value="Entregado">Entregado</option>
                <option value="Cancelado">Cancelado</option>
              </select>
            </div>
          </div>
        </div>
        <div className="grid gap-6">
          {pedidosFiltrados.map(pedido => (
            <Card
              key={pedido.documentId}
              className={`relative hover:shadow-md transition-all duration-500 ${
                pedidosNuevosSinAtender.has(pedido.documentId) ? 'border-2 border-red-500 animate-pulse' : ''
              } ${
                morphingToCashStandby.has(pedido.documentId)
                  ? 'translate-x-[40%] scale-50 rounded-full opacity-0 pointer-events-none'
                  : ''
              }`}
            >
              {/* Botón de cancelar ubicado en el extremo superior derecho del contenedor */}
              {pedido.estado !== "Entregado" && pedido.estado !== "Cancelado" && (
                <button
                  type="button"
                  title="Cancelar pedido"
                  onClick={() => setPedidoACancelar(pedido)}
                  disabled={botonesEnProceso.has(pedido.documentId)}
                  className="absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full bg-red-50 hover:bg-red-600 text-red-600 hover:text-white dark:bg-red-950/40 dark:hover:bg-red-600 dark:text-red-400 dark:hover:text-white flex items-center justify-center transition-all border border-red-200 dark:border-red-800/80 shadow-xs disabled:opacity-50"
                >
                  <span className="text-lg font-bold leading-none select-none">×</span>
                </button>
              )}
              <CardHeader className="pb-2">
                <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-3">
                  {/* Columna 1 Header: Estado e información de fecha/pago */}
                  <div>
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(pedido.estado)}
                      <span className={`px-2 py-0.5 rounded-full text-white text-xs font-semibold ${getStatusColor(pedido.estado)}`}>
                        {pedido.estado}
                      </span>
                      {pedidosNuevosSinAtender.has(pedido.documentId) && (
                        <span className="bg-red-500 text-white px-2 py-0.5 rounded-full text-xs font-bold animate-pulse">
                          ¡NUEVO!
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300 mt-1.5">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0"/>
                        <span>{pedido.fechaCreacion}</span>
                        {filtroEstado === 'activos' && esPedidoDiaAnterior(pedido.fechaCreacion) && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[10px] font-bold">
                            Día anterior
                          </span>
                        )}
                      </div>
                      
                      {/* Método de pago */}
                      {pedido.metodoPago === "Por Pagar" || pedido.eraPorPagar ? (
                        <div className="flex items-center gap-1.5">
                          <DollarSign className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0"/>

                          {/* Selector desplegable de método de pago anclado directamente con animación fluida */}
                          {!["Entregado", "Cancelado"].includes(pedido.estado) ? (
                            <div className="flex items-center gap-1.5">
                              <div className="relative inline-block" data-metodo-pago-dropdown>
                                <button
                                  type="button"
                                  className={`h-7 text-xs px-2.5 min-w-[110px] bg-white dark:bg-gray-800 border rounded-md transition-colors flex items-center justify-between gap-1.5 shadow-xs ${
                                    pedidosConFaltaPago.has(pedido.documentId)
                                      ? "border-red-500 ring-2 ring-red-400/80 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-bold"
                                      : menuPagoAbiertoId === pedido.documentId
                                        ? "border-gray-400 dark:border-gray-500 ring-2 ring-gray-400/30 text-gray-800 dark:text-gray-200"
                                        : "border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-medium hover:border-gray-400 dark:hover:border-gray-600"
                                  }`}
                                  onClick={() => {
                                    if (bloquearSiPendiente(pedido)) return;
                                    if (menuPagoAbiertoId === pedido.documentId) {
                                      setMenuPagoAbiertoId(null);
                                      setModoPagoCombinado(false);
                                      setPagosCombinadosDraft({});
                                    } else {
                                      setPedidosConFaltaPago(prev => {
                                        const next = new Set(prev);
                                        next.delete(pedido.documentId);
                                        return next;
                                      });
                                      if (pedido.pagosCombinados && pedido.pagosCombinados.length >= 2) {
                                        const draft: Partial<Record<"Efectivo" | "Tarjeta" | "Transferencia", string>> = {};
                                        pedido.pagosCombinados.forEach(p => {
                                          draft[p.metodo] = String(p.monto);
                                        });
                                        setPagosCombinadosDraft(draft);
                                        setModoPagoCombinado(true);
                                      } else {
                                        setPagosCombinadosDraft({});
                                        setModoPagoCombinado(false);
                                      }
                                      setMenuPagoAbiertoId(pedido.documentId);
                                    }
                                  }}
                                  title={
                                    pedido.pagosCombinados && pedido.pagosCombinados.length >= 2
                                      ? pedido.pagosCombinados.map(p => `${p.metodo}: $${p.monto.toLocaleString("es-CL")}`).join(" + ")
                                      : "Seleccionar método de cobro"
                                  }
                                >
                                  <span className="truncate">
                                    {pedido.metodoPago === "Por Pagar" ? "Cobrar con..." : pedido.metodoPago}
                                  </span>
                                  <ChevronDown className={`w-3.5 h-3.5 shrink-0 opacity-60 transition-transform duration-200 ${
                                    menuPagoAbiertoId === pedido.documentId ? "transform rotate-180" : ""
                                  }`} />
                                </button>

                                {/* Menú flotante con animación popoverPaymentIn forzada con !important */}
                                {menuPagoAbiertoId === pedido.documentId && (() => {
                                  const totalPedido = Math.round(Number(pedido.total) || 0);
                                  const metodosCobro: Array<{ id: "Efectivo" | "Tarjeta" | "Transferencia"; label: string; icon: string }> = [
                                    { id: "Efectivo", label: "Efectivo", icon: "💵" },
                                    { id: "Tarjeta", label: "Tarjeta", icon: "💳" },
                                    { id: "Transferencia", label: "Transferencia", icon: "🏦" },
                                  ];
                                  const sumaDraft = Object.values(pagosCombinadosDraft).reduce(
                                    (acc, val) => acc + (parseInt(val || "0", 10) || 0),
                                    0
                                  );
                                  const metodosConMonto = Object.values(pagosCombinadosDraft).filter(
                                    val => (parseInt(val || "0", 10) || 0) > 0
                                  ).length;
                                  const diferencia = totalPedido - sumaDraft;
                                  const puedeConfirmarCombinado =
                                    metodosConMonto >= 2 && diferencia === 0 && !guardandoPagoCombinado;

                                  return (
                                    <div
                                      className={`animate-payment-dropdown absolute left-0 top-full mt-1.5 z-50 bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 p-1.5 transition-[width] duration-200 ${
                                        modoPagoCombinado ? "w-72" : "w-48"
                                      }`}
                                      style={{
                                        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 8px 10px -6px rgba(0, 0, 0, 0.2)",
                                        transformOrigin: "top left",
                                      }}
                                    >
                                      <div className="px-2 py-1 text-[11px] font-bold text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-700/60 mb-1 flex items-center justify-between gap-2">
                                        <span className="flex items-center gap-1">
                                          <DollarSign className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                                          <span>Cobrar con:</span>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setModoPagoCombinado(prev => {
                                              const next = !prev;
                                              if (!next) setPagosCombinadosDraft({});
                                              return next;
                                            });
                                          }}
                                          aria-pressed={modoPagoCombinado}
                                          aria-label={modoPagoCombinado ? "Desactivar pago combinado" : "Combinar métodos de pago"}
                                          className="p-1 rounded-md transition-colors flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700/70"
                                          title={modoPagoCombinado ? "Volver a pago único" : "Combinar dos o más métodos de pago"}
                                        >
                                          <CombinePaymentIcon active={modoPagoCombinado} className="w-11 h-6" />
                                        </button>
                                      </div>

                                      <div className="space-y-1">
                                        {metodosCobro.map((metodo) => {
                                          if (!modoPagoCombinado) {
                                            const isSelected = pedido.metodoPago === metodo.id;
                                            return (
                                              <button
                                                key={metodo.id}
                                                type="button"
                                                className={`w-full text-left flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs animate-delivery-item transition-colors duration-150 ${
                                                  isSelected
                                                    ? "bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 font-semibold"
                                                    : "hover:bg-gray-100 dark:hover:bg-gray-700/60 text-gray-700 dark:text-gray-300"
                                                }`}
                                                onClick={async () => {
                                                  setMenuPagoAbiertoId(null);
                                                  await handleSeleccionarMetodoPago(pedido.documentId, metodo.id);
                                                }}
                                              >
                                                <div className="flex items-center gap-2">
                                                  <span className="text-sm">{metodo.icon}</span>
                                                  <span className="font-medium">{metodo.label}</span>
                                                </div>
                                                {isSelected && (
                                                  <span className="text-sm text-gray-700 dark:text-gray-300 font-bold">
                                                    ✓
                                                  </span>
                                                )}
                                              </button>
                                            );
                                          }

                                          const isChecked = metodo.id in pagosCombinadosDraft;
                                          const valorMonto = pagosCombinadosDraft[metodo.id] ?? "";
                                          return (
                                            <div
                                              key={metodo.id}
                                              className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors ${
                                                isChecked
                                                  ? "bg-pink-50 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800/60"
                                                  : "hover:bg-gray-100 dark:hover:bg-gray-700/60 border border-transparent"
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() => handleToggleMetodoCombinado(metodo.id, totalPedido)}
                                                className="flex items-center gap-1.5 text-left flex-1 min-w-0"
                                              >
                                                <span
                                                  className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] shrink-0 border ${
                                                    isChecked
                                                      ? "bg-pink-600 border-pink-600 text-white"
                                                      : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800"
                                                  }`}
                                                >
                                                  {isChecked ? "✓" : ""}
                                                </span>
                                                <span className="text-sm leading-none">{metodo.icon}</span>
                                                <span className="font-medium text-gray-800 dark:text-gray-200 truncate">
                                                  {metodo.label}
                                                </span>
                                              </button>

                                              {isChecked && (
                                                <div className="relative w-24 shrink-0" onClick={(e) => e.stopPropagation()}>
                                                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 pointer-events-none">
                                                    $
                                                  </span>
                                                  <input
                                                    type="text"
                                                    inputMode="numeric"
                                                    autoFocus={Object.keys(pagosCombinadosDraft).length === 1}
                                                    value={valorMonto}
                                                    placeholder={String(totalPedido)}
                                                    onChange={(e) => {
                                                      const soloDigitos = e.target.value.replace(/\D/g, "");
                                                      setPagosCombinadosDraft(prev => ({
                                                        ...prev,
                                                        [metodo.id]: soloDigitos,
                                                      }));
                                                    }}
                                                    className="w-full h-7 pl-5 pr-2 text-right text-xs font-semibold rounded-md border border-pink-300 dark:border-pink-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-pink-400"
                                                  />
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>

                                      {modoPagoCombinado && (
                                        <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-700/60 space-y-1.5 px-1">
                                          <div className="flex items-center justify-between text-[11px]">
                                            <span className="text-gray-500 dark:text-gray-400">
                                              Total: <strong className="text-gray-800 dark:text-gray-200">${totalPedido.toLocaleString("es-CL")}</strong>
                                            </span>
                                            {diferencia === 0 && metodosConMonto >= 2 ? (
                                              <span className="text-green-600 dark:text-green-400 font-semibold">
                                                ✓ Cuadrado
                                              </span>
                                            ) : diferencia > 0 ? (
                                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                                Falta: ${diferencia.toLocaleString("es-CL")}
                                              </span>
                                            ) : diferencia < 0 ? (
                                              <span className="text-red-600 dark:text-red-400 font-semibold">
                                                Sobra: ${Math.abs(diferencia).toLocaleString("es-CL")}
                                              </span>
                                            ) : (
                                              <span className="text-gray-400">Elige 2+ métodos</span>
                                            )}
                                          </div>
                                          <button
                                            type="button"
                                            disabled={!puedeConfirmarCombinado}
                                            onClick={() => handleConfirmarPagoCombinado(pedido)}
                                            className={`w-full py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                              puedeConfirmarCombinado
                                                ? "bg-pink-600 hover:bg-pink-700 text-white cursor-pointer"
                                                : "bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed"
                                            }`}
                                          >
                                            {guardandoPagoCombinado ? "Guardando..." : "Confirmar cobro"}
                                          </button>
                                        </div>
                                      )}

                                      {/* Pequeño triángulo indicador anclado al botón */}
                                      <div
                                        className="absolute -top-1.5 left-4 w-3 h-3 bg-white dark:bg-gray-800 border-l border-t border-gray-200 dark:border-gray-700 transform rotate-45 pointer-events-none"
                                      />
                                    </div>
                                  );
                                })()}
                              </div>

                              {/* Alerta estática si falta seleccionar método */}
                              {pedidosConFaltaPago.has(pedido.documentId) && pedido.metodoPago === "Por Pagar" && (
                                <div 
                                  className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700 text-[11px] font-bold shadow-xs shrink-0" 
                                  title="¡Debes seleccionar un método de pago antes de continuar!"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 stroke-[2.5]" />
                                  <span>¡Falta método!</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-700 dark:text-gray-300 font-medium">
                              {pedido.metodoPago !== "Por Pagar" ? pedido.metodoPago : ""}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <DollarSign className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0"/>
                          <span className="text-gray-700 dark:text-gray-300 font-medium">{pedido.metodoPago}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Columna 2 Header: Nombre Cliente alineado a izquierda + Insignia Retiro/Delivery */}
                  <div className="flex items-center justify-start gap-3">
                    <span 
                      className="font-arial-narrow text-2xl md:text-3xl lg:text-4xl text-pink-500 uppercase tracking-tighter"
                      style={{
                        fontFamily: "'Arial Narrow', 'Arial-Narrow', 'Roboto Condensed', 'Archivo Narrow', sans-serif",
                        fontStretch: 'condensed',
                        fontWeight: 700,
                        letterSpacing: '-0.02em'
                      }}
                    >
                      {(() => {
                        const nombre = pedido.cliente?.nombre
                        const esValido = Boolean(
                          nombre && 
                          nombre.trim() !== '' && 
                          nombre !== 'Usuario anónimo' && 
                          nombre !== 'No especificado' && 
                          nombre !== 'Venta Caja (Presencial)'
                        )
                        return esValido ? nombre!.trim().toUpperCase() : 'CLIENTE'
                      })()}
                    </span>
                    {(pedido.tipoEntrega === 'Delivery' || Number(pedido.valorDelivery || 0) > 0) ? (
                      <div
                        className="relative inline-flex h-12 md:h-14 lg:h-14 -my-2 shrink-0 select-none pointer-events-none"
                        role="img"
                        aria-label="Delivery"
                      >
                        <img
                          src="/iconos/reparto.webp"
                          alt="Delivery"
                          className="h-full w-auto object-contain opacity-0"
                        />
                        <div
                          className="absolute inset-0 bg-pink-500"
                          style={{
                            maskImage: "url('/iconos/reparto.webp')",
                            WebkitMaskImage: "url('/iconos/reparto.webp')",
                            maskSize: "contain",
                            WebkitMaskSize: "contain",
                            maskRepeat: "no-repeat",
                            WebkitMaskRepeat: "no-repeat",
                            maskPosition: "center",
                            WebkitMaskPosition: "center",
                          }}
                        />
                      </div>
                    ) : (
                      <Store
                        className="w-7 h-7 md:w-8 md:h-8 lg:w-9 lg:h-9 text-gray-700 dark:text-gray-200 shrink-0"
                        strokeWidth={2.2}
                        aria-label="Retiro en local"
                      />
                    )}
                  </div>

                  {/* Columna 3 Header: Número de pedido alineado a izquierda + Acción Aceptar */}
                  <div className="flex items-center justify-between gap-2 pr-8 md:pr-10">
                    <span
                      className="font-arial-narrow text-2xl md:text-3xl lg:text-4xl text-pink-500 uppercase tracking-tighter"
                      style={{
                        fontFamily: "'Arial Narrow', 'Arial-Narrow', 'Roboto Condensed', 'Archivo Narrow', sans-serif",
                        fontStretch: 'condensed',
                        fontWeight: 700,
                        letterSpacing: '-0.02em'
                      }}
                    >
                      {pedido.id.replace('#', '')}
                    </span>
                    {pedido.estado === "Pendiente" && (
                      <Button 
                        disabled={botonesEnProceso.has(pedido.documentId)}
                        onClick={async () => await actualizarEstado(pedido.documentId, "En preparación")}
                        className={`text-white font-semibold transition-all duration-200 ${
                          pedidosConFaltaAceptar.has(pedido.documentId)
                            ? "animate-missing-driver"
                            : "bg-green-600 hover:bg-green-700"
                        }`}
                        size="sm"
                      >
                        {botonesEnProceso.has(pedido.documentId) ? "Aceptando..." : "Aceptar"}
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="grid md:grid-cols-3 gap-4">
                  {/* Cliente: Información de contacto minimalista (Teléfono, Email, Dirección con pictogramas fucsia) */}
                  <div className="space-y-2 text-sm pt-1">
                    {/* Teléfono (solo si fue ingresado y válido) */}
                    {Boolean(
                      pedido.cliente?.telefono &&
                      pedido.cliente.telefono.trim() !== '' &&
                      !['No disponible', 'No informado'].includes(pedido.cliente.telefono)
                    ) && (
                      <div className="flex items-center gap-2 text-gray-800 dark:text-gray-200">
                        <Phone className="w-4 h-4 shrink-0 text-pink-600 dark:text-pink-400" />
                        <span className="font-medium">{pedido.cliente.telefono}</span>
                      </div>
                    )}

                    {/* Email (solo si está disponible) */}
                    {Boolean(
                      pedido.cliente?.email &&
                      pedido.cliente.email.trim() !== '' &&
                      !['No disponible', 'No informado'].includes(pedido.cliente.email)
                    ) && (
                      <div className="flex items-center gap-2 text-gray-800 dark:text-gray-200">
                        <Mail className="w-4 h-4 shrink-0 text-pink-600 dark:text-pink-400" />
                        <span className="truncate font-medium" title={pedido.cliente.email}>
                          {pedido.cliente.email}
                        </span>
                      </div>
                    )}

                    {/* Dirección de entrega (solo si es delivery y se ha ingresado) */}
                    {Boolean(
                      (pedido.tipoEntrega === 'Delivery' || Number(pedido.valorDelivery || 0) > 0) &&
                      pedido.direccion &&
                      (pedido.direccion.calle || pedido.direccion.numero || pedido.direccion.comuna)
                    ) && (
                      <div className="flex items-start gap-2 text-gray-800 dark:text-gray-200">
                        <MapPin className="w-4 h-4 shrink-0 text-pink-600 dark:text-pink-400 mt-0.5" />
                        <div className="leading-snug">
                          <span className="font-medium">
                            {[pedido.direccion?.calle, pedido.direccion?.numero].filter(Boolean).join(' ')}
                            {pedido.direccion?.comuna ? `, ${pedido.direccion.comuna}` : ''}
                          </span>
                          {pedido.direccion?.referencia && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 italic mt-0.5">
                              Ref: {pedido.direccion.referencia}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  {/* Productos y montos */}
                  <div>
                    <h4 className="font-medium mb-1 dark:text-white">Productos</h4>
                    <div className="space-y-1 text-sm dark:text-white">
                      {pedido.items.map((i, idx) => {
                        const isDuo = i.pizzaType === 'duo' || Boolean(i.half1 || i.half2) || (i.nombre && i.nombre.toLowerCase().includes('duo'))
                        const h1Name = i.half1?.variety || i.pizza1 || 'Personalizada'
                        const h2Name = i.half2?.variety || i.pizza2 || 'Personalizada'
                        const h1SimpleRaw = i.half1?.simpleIngredients || []
                        const h1PremiumRaw = i.half1?.premiumIngredients || []
                        const h2SimpleRaw = i.half2?.simpleIngredients || []
                        const h2PremiumRaw = i.half2?.premiumIngredients || []
                        const h1Extras = [...h1SimpleRaw, ...h1PremiumRaw]
                        const h2Extras = [...h2SimpleRaw, ...h2PremiumRaw]
                        
                        const todaSimple = (Array.isArray(i.extraSimple) && i.extraSimple.length > 0)
                          ? i.extraSimple
                          : (Array.isArray(i.ingredients) ? i.ingredients.filter((x: string) => !h1SimpleRaw.includes(x) && !h2SimpleRaw.includes(x)) : [])
                        const todaPremium = (Array.isArray(i.extraPremium) && i.extraPremium.length > 0)
                          ? i.extraPremium
                          : (Array.isArray(i.premiumIngredients) ? i.premiumIngredients.filter((x: string) => !h1PremiumRaw.includes(x) && !h2PremiumRaw.includes(x)) : [])
                        const todaEx = [...todaSimple, ...todaPremium]

                        return (
                          <div key={idx} className="border-b border-gray-100 dark:border-gray-800/60 pb-1 last:border-0">
                            <div className="flex justify-between">
                              <span className="font-medium">{i.cantidad}x {i.nombre}</span>
                              <span className="font-semibold">${(i.precio * (i.cantidad || 1)).toLocaleString('es-CL')}</span>
                            </div>
                            {isDuo && (
                              <div className="text-[11px] text-gray-500 dark:text-gray-400 pl-2 space-y-0.5 mt-0.5">
                                <div>• 1/2 {h1Name}{h1Extras.length ? ` (${h1Extras.join(', ')})` : ''}</div>
                                <div>• 1/2 {h2Name}{h2Extras.length ? ` (${h2Extras.join(', ')})` : ''}</div>
                                {todaEx.length > 0 && <div className="text-yellow-600 dark:text-yellow-400 font-semibold">• Toda la pizza: {todaEx.join(', ')}</div>}
                              </div>
                            )}
                          </div>
                        )
                      })}
                      {(() => {
                        const { valorDelivery, descuentos, discountCode, voucherCode, totalConDelivery } = getPedidoMontos(pedido)
                        return (
                          <div className="border-t border-gray-200 dark:border-gray-700 pt-2 space-y-1">
                            {valorDelivery > 0 && (
                              <div className="flex justify-between dark:text-white">
                                <span>Delivery</span>
                                <span>{formatCurrency(valorDelivery)}</span>
                              </div>
                            )}
                            {descuentos > 0 && (
                              <div className="flex justify-between text-green-600 dark:text-green-400">
                                <span>Descuento{discountCode ? ` (${discountCode})` : voucherCode ? ` (${voucherCode})` : ''}</span>
                                <span>-{formatCurrency(descuentos)}</span>
                              </div>
                            )}
                            <div className={`font-bold flex justify-between dark:text-white ${valorDelivery > 0 || descuentos > 0 ? 'mt-1 border-t border-dashed border-gray-200 dark:border-gray-700 pt-1' : ''}`}>
                              <span>Total</span>
                              <span>{formatCurrency(totalConDelivery)}</span>
                            </div>
                          </div>
                        )
                      })()}
                      {(() => {
                        const notaEspecial = getSpecialOrderNote(pedido.notas);
                        if (!notaEspecial) return null;
                        return (
                          <div className="mt-2 text-xs bg-yellow-50 dark:bg-yellow-900 dark:text-yellow-100 p-1 rounded">
                            Notas: {notaEspecial}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  {/* Acciones y timers */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                      {["Entregado", "Cancelado"].includes(pedido.estado) ? (
                        <div className="text-sm text-gray-500 dark:text-gray-400 italic">Pedido finalizado</div>
                      ) : (
                        (() => {
                          const rawMinutes = tiemposLocales[pedido.documentId] ?? tiemposEstimados[pedido.documentId] ?? pedido.tiempoEstimadoMinutos ?? 30;
                          const currentMinutes = rawMinutes > 120 ? Math.round(rawMinutes / 60) : rawMinutes;
                          const tieneTiempoAsignado = Boolean(tiemposEstimados[pedido.documentId] || pedido.tiempoEstimadoMinutos || cuentasRegresivas[pedido.documentId] !== undefined);
                          
                          return (
                            <div className="inline-flex items-center rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 p-0.5 shadow-xs">
                              {/* Botón Restar (-) 5 min */}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={currentMinutes <= 10}
                                onClick={() => {
                                  if (bloquearSiPendiente(pedido)) return;
                                  handleCambioTiempo(pedido.documentId, -5);
                                }}
                                className="h-8 w-8 p-0 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:pointer-events-none rounded-md transition-colors"
                                title={currentMinutes <= 10 ? "Mínimo alcanzado (10 min)" : "Restar 5 minutos"}
                              >
                                <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                              </Button>

                              {/* Botón Central: tiempo definido en 30 min (o tiempo actual) */}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  if (bloquearSiPendiente(pedido)) return;
                                  handleIniciarTiempoDirecto(pedido.documentId);
                                }}
                                className={`h-8 px-3 mx-0.5 text-xs font-bold rounded-md transition-colors shadow-xs flex items-center gap-1.5 ${
                                  pedidosConFaltaTiempo.has(pedido.documentId)
                                    ? "animate-missing-driver text-white"
                                    : tieneTiempoAsignado
                                      ? "bg-gray-100 hover:bg-gray-200 text-gray-900 border border-gray-200 dark:bg-zinc-700 dark:hover:bg-zinc-600 dark:text-white dark:border-zinc-600"
                                      : "bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold ring-2 ring-emerald-400/40"
                                }`}
                                title={
                                  tieneTiempoAsignado
                                    ? `Tiempo activo: ${currentMinutes} min. Clic para reiniciar a ${currentMinutes} min`
                                    : `Clic para iniciar tiempo de espera en ${currentMinutes} min`
                                }
                              >
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>{currentMinutes} min</span>
                              </Button>

                              {/* Botón Sumar (+) 5 min */}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={currentMinutes >= 90}
                                onClick={() => {
                                  if (bloquearSiPendiente(pedido)) return;
                                  handleCambioTiempo(pedido.documentId, 5);
                                }}
                                className="h-8 w-8 p-0 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:pointer-events-none rounded-md transition-colors"
                                title={currentMinutes >= 90 ? "Máximo alcanzado (90 min)" : "Sumar 5 minutos"}
                              >
                                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              </Button>
                            </div>
                          );
                        })()
                      )}
                    </div>
                    {/* Barra de Delivery (en camino o entregado con tiempo registrado) o Cuenta Regresiva normal */}
                    {(() => {
                      const esDeliveryPedido = pedido.tipoEntrega === "Delivery" || Number(pedido.valorDelivery || 0) > 0;
                      const animState = deliveryCompletedAnim[pedido.documentId];
                      const tieneDuracionGuardada = typeof pedido.deliveryDurationSeconds === 'number' && Number.isFinite(pedido.deliveryDurationSeconds);
                      const mostrarBarraDelivery =
                        esDeliveryPedido &&
                        (pedido.estado === "En camino" || Boolean(animState) || (pedido.estado === "Entregado" && tieneDuracionGuardada));

                      if (mostrarBarraDelivery) {
                        const esEntregado = pedido.estado === "Entregado" || Boolean(animState);
                        let elapsedSeconds = 0;
                        if (animState) {
                          elapsedSeconds = animState.durationSeconds;
                        } else if (pedido.estado === "Entregado" && tieneDuracionGuardada) {
                          elapsedSeconds = pedido.deliveryDurationSeconds!;
                        } else {
                          const startMs =
                            deliveryStartTimes[pedido.documentId] ??
                            parseIsoMs(pedido.deliveryStartedAt) ??
                            parseIsoMs(pedido.timestamps?.deliveryStarted) ??
                            parseIsoMs(pedido.timestamps?.ready);
                          elapsedSeconds = startMs ? Math.max(0, Math.floor((deliveryNowMs - startMs) / 1000)) : 0;
                        }

                        const moverClass = animState
                          ? "delivery-icon-mover delivery-icon-sliding"
                          : "delivery-icon-mover delivery-icon-enter";

                        const esCompletadoFinal = pedido.estado === "Entregado" && !animState;

                        if (esCompletadoFinal) {
                          return (
                            <div className="space-y-2">
                              <div className="relative h-10 px-2 flex items-center justify-end">
                                <div
                                  className="shrink-0 flex items-center gap-1.5 pr-1 font-mono text-xl font-bold tracking-tight text-gray-900 dark:text-white"
                                  title={`Tiempo de entrega registrado: ${formatDeliveryStopwatch(elapsedSeconds)}`}
                                >
                                  <svg
                                    className="w-5 h-5 shrink-0 text-pink-500"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <circle cx="12" cy="12" r="9.5" />
                                    <line x1="12" y1="6.5" x2="12" y2="12" />
                                    <line x1="12" y1="12" x2="16" y2="14.5" />
                                    <circle cx="12" cy="12" r="1" fill="currentColor" />
                                  </svg>
                                  <span>{formatDeliveryStopwatch(elapsedSeconds)}</span>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-2">
                            <div className="delivery-bar-enter relative h-14 rounded-lg overflow-visible bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 shadow-inner px-2 flex items-center gap-2 transition-colors duration-300">
                              {/* Pista por donde se desliza el pictograma de reparto */}
                              <div className="delivery-icon-track">
                                <div className={moverClass}>
                                  <img
                                    src="/iconos/reparto.webp"
                                    alt="Reparto en camino"
                                    className={`h-[58px] w-auto object-contain object-bottom select-none pointer-events-none ${
                                      !esEntregado ? "delivery-driving-motion" : ""
                                    }`}
                                  />
                                </div>
                              </div>

                              {/* Cronómetro de entrega: reloj de aguja que se transforma en check animado al llegar la moto */}
                              <div
                                className="shrink-0 flex items-center gap-1.5 pr-1 font-mono text-xl font-bold tracking-tight text-gray-900 dark:text-white"
                                title={
                                  esEntregado
                                    ? `Tiempo de entrega registrado: ${formatDeliveryStopwatch(elapsedSeconds)}`
                                    : "Tiempo transcurrido desde salida a delivery"
                                }
                              >
                                {animState?.arrived ? (
                                  /* Check animado orgánico al llegar la moto */
                                  <svg
                                    className="delivery-check-pop w-6 h-6 shrink-0 text-emerald-500 dark:text-emerald-400"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    aria-hidden="true"
                                  >
                                    <circle
                                      cx="12"
                                      cy="12"
                                      r="10"
                                      fill="currentColor"
                                      fillOpacity="0.16"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                    />
                                    <path
                                      className="delivery-check-path"
                                      d="M7.5 12.5L10.5 15.5L16.5 9"
                                      stroke="currentColor"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                ) : (
                                  /* Pictograma de reloj de aguja */
                                  <svg
                                    className="w-5 h-5 shrink-0 text-pink-600 dark:text-pink-400"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <circle cx="12" cy="12" r="9.5" />
                                    <line x1="12" y1="6.5" x2="12" y2="12" />
                                    <line x1="12" y1="12" x2="16" y2="14.5" />
                                    <circle cx="12" cy="12" r="1" fill="currentColor" />
                                  </svg>
                                )}
                                <span>{formatDeliveryStopwatch(elapsedSeconds)}</span>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      // Solo mostrar cuenta regresiva si el pedido no está entregado o cancelado
                      if (cuentasRegresivas[pedido.documentId] !== undefined && !["Entregado", "Cancelado"].includes(pedido.estado)) {
                        const tiempoRestante = cuentasRegresivas[pedido.documentId]
                        const rawTiempo = tiemposEstimados[pedido.documentId] || pedido.tiempoEstimadoMinutos || 0
                        const tiempoTotal = rawTiempo > 120 ? rawTiempo : rawTiempo * 60 // garantizar que siempre esté en segundos
                        const porcentaje = tiempoTotal > 0 ? Math.max(0, Math.min(100, (tiempoRestante / tiempoTotal) * 100)) : 0
                        const esTiempoCritico = pedidosConPocoTiempo.has(pedido.documentId)
                        
                        return (
                          <div className="space-y-2">
                            {/* Barra de progreso */}
                            <div className={`relative h-12 rounded-lg overflow-hidden shadow-inner border transition-colors duration-300 ${
                              esTiempoCritico 
                                ? "bg-red-950/20 border-red-500/80 dark:border-red-500/80" 
                                : "bg-gray-200 dark:bg-gray-800 border-gray-300 dark:border-gray-700"
                            }`}>
                              {/* Barra de progreso que se vacía */}
                              <div 
                                className={`absolute top-0 left-0 h-full transition-[width] duration-500 ease-out ${
                                  esTiempoCritico 
                                    ? "bg-gradient-to-r from-red-600 to-red-700" 
                                    : "bg-gray-600 dark:bg-zinc-700"
                                }`}
                                style={{ width: `${porcentaje}%` }}
                              />
                              {/* Texto del tiempo sobre la barra */}
                              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <span className="font-mono text-2xl font-bold text-white z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                                  {formatearTiempo(tiempoRestante)}
                                </span>
                              </div>
                            </div>
                          </div>
                        )
                      }

                      return null;
                    })()}
                    {/* Mensaje de estado completado para pedidos finalizados */}
                    {["Entregado", "Cancelado"].includes(pedido.estado) && (
                      <div className={`font-medium text-center py-2 px-3 rounded-md ${
                        pedido.estado === "Entregado" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                      }`}>
                        {pedido.estado === "Entregado" ? "Pedido completado" : "Pedido cancelado"}
                      </div>
                    )}
                    {/* Fila de botones de acción con diseño gris neutro para Listo y Marcar Pagado */}
                    <div className="flex gap-2 items-center justify-between mt-2">
                      {getNextStatus(pedido.estado, pedido.tipoEntrega) && (
                        <Button 
                          size="sm" 
                          disabled={botonesEnProceso.has(pedido.documentId)}
                          className="flex-1 bg-gray-700 hover:bg-gray-600 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-white border border-gray-600 dark:border-zinc-600 transition-colors" 
                          onClick={async () => {
                            if (bloquearSiPendiente(pedido)) return;
                            const nuevoEstado = getNextStatus(pedido.estado, pedido.tipoEntrega);
                            if (nuevoEstado) {
                              await actualizarEstado(pedido.documentId, nuevoEstado);
                            }
                          }}
                        >
                          {botonesEnProceso.has(pedido.documentId)
                            ? (getNextStatus(pedido.estado, pedido.tipoEntrega) === "Entregado" ? "Entregando..." : "Guardando...")
                            : getNextStatusLabel(pedido.estado, pedido.tipoEntrega)}
                        </Button>
                      )}
                      
                      {/* Botón para marcar como pagado */}
                      {pedido.paymentStatus === "pending" && pedido.estado !== "Cancelado" && (
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="bg-gray-700 hover:bg-gray-600 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-white border border-gray-600 dark:border-zinc-600 font-bold px-2 transition-colors"
                          onClick={() => {
                            if (bloquearSiPendiente(pedido)) return;
                            if (pedido.metodoPago === "Por Pagar") {
                              setPedidosConFaltaPago(prev => new Set(prev).add(pedido.documentId));
                              toast({
                                title: "Falta método de pago",
                                description: "Debes seleccionar Efectivo, Tarjeta o Transferencia en el desplegable de '$ Por Pagar' antes de marcar como pagado.",
                                variant: "destructive",
                              });
                              return;
                            }
                            marcarComoPagado(pedido.documentId);
                          }}
                        >
                          Marcar Pagado
                        </Button>
                      )}

                      {/* Botón de impresión simplificado */}
                      <Button size="sm" variant="outline" className="bg-green-600 text-white hover:bg-green-700" 
                        onClick={() => {
                          if (bloquearSiPendiente(pedido)) return;
                          imprimirComanda(pedido);
                        }}>
                        <Printer className="w-4 h-4" />
                      </Button>
                      
                      {/* Selector desplegable de repartidores anclado directamente al botón de delivery */}
                      {(pedido.tipoEntrega === 'Delivery' || Number(pedido.valorDelivery || 0) > 0) && (
                        <div className="relative inline-block" data-repartidor-dropdown>
                          <Button
                            size="sm"
                            variant="outline"
                            type="button"
                            disabled={enviandoWhatsAppId === pedido.documentId}
                            className={`flex items-center gap-1.5 px-2.5 shadow-xs transition-all duration-200 ${
                              pedidosConFaltaRepartidor.has(pedido.documentId)
                                ? "animate-missing-driver text-white"
                                : menuRepartidorAbiertoId === pedido.documentId
                                  ? "bg-green-700 text-white ring-2 ring-green-400 ring-offset-1"
                                  : "bg-green-500 text-white hover:bg-green-600"
                            }`}
                            title={
                              pedido.repartidorIniciales
                                ? `Repartidor actual: ${pedido.repartidorIniciales}. Clic para cambiar o reenviar`
                                : "Seleccionar repartidor para delivery"
                            }
                            onClick={() => {
                              if (bloquearSiPendiente(pedido)) return;
                              if (menuRepartidorAbiertoId === pedido.documentId) {
                                setMenuRepartidorAbiertoId(null)
                              } else {
                                cargarRepartidores()
                                setMenuRepartidorAbiertoId(pedido.documentId)
                              }
                            }}
                          >
                            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                              <path fillRule="evenodd" clipRule="evenodd" d="M20.463 3.488C18.217 1.24 15.231 0.001 12.05 0C5.495 0 0.16 5.334 0.157 11.892C0.156 13.988 0.67 16.035 1.651 17.855L0.059 24L6.345 22.445C8.089 23.33 10.042 23.794 12.04 23.795H12.05C18.603 23.795 23.94 18.461 23.943 11.901C23.944 8.738 22.71 5.735 20.463 3.488ZM12.05 21.784H12.041C10.264 21.784 8.524 21.341 6.999 20.513L6.63 20.296L2.864 21.219L3.804 17.56L3.567 17.178C2.66 15.6 2.177 13.772 2.178 11.893C2.18 6.443 6.601 2.011 12.059 2.011C14.686 2.012 17.156 3.043 19.022 4.911C20.888 6.778 21.922 9.258 21.921 11.9C21.919 17.351 17.498 21.784 12.05 21.784ZM17.472 14.382C17.17 14.231 15.697 13.508 15.416 13.407C15.136 13.307 14.934 13.256 14.732 13.558C14.529 13.86 13.96 14.534 13.782 14.736C13.604 14.939 13.426 14.964 13.125 14.813C12.823 14.662 11.886 14.342 10.769 13.35C9.892 12.573 9.309 11.622 9.131 11.32C8.953 11.019 9.113 10.851 9.265 10.697C9.402 10.558 9.57 10.336 9.723 10.158C9.875 9.98 9.927 9.854 10.027 9.652C10.127 9.449 10.076 9.271 10.001 9.12C9.927 8.969 9.344 7.494 9.091 6.891C8.847 6.304 8.599 6.388 8.412 6.378C8.234 6.369 8.031 6.367 7.829 6.367C7.626 6.367 7.295 6.442 7.015 6.744C6.734 7.045 5.961 7.768 5.961 9.244C5.961 10.719 7.04 12.145 7.193 12.347C7.345 12.55 9.307 15.583 12.297 16.883C13.006 17.192 13.559 17.388 13.991 17.533C14.716 17.77 15.378 17.738 15.901 17.661C16.481 17.576 17.674 16.941 17.927 16.236C18.18 15.532 18.18 14.928 18.105 14.736C18.031 14.544 17.775 14.432 17.472 14.382Z" fill="currentColor"/>
                            </svg>
                            <Truck className="w-4 h-4 shrink-0" />
                            {enviandoWhatsAppId === pedido.documentId ? (
                              <span className="text-[10px] font-bold">Enviando...</span>
                            ) : pedido.repartidorIniciales ? (
                              <span className="text-[11px] font-black bg-white text-black px-1.5 py-0.5 rounded shadow-xs tracking-wider">
                                {pedido.repartidorIniciales}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold">Repartidor</span>
                            )}
                          </Button>

                          {/* Menú flotante que brota directamente desde el botón con animación fluida forzada */}
                          {menuRepartidorAbiertoId === pedido.documentId && (
                            <div
                              className="animate-delivery-dropdown absolute right-0 bottom-full mb-2 w-64 z-50 bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 p-2"
                              style={{
                                boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 8px 10px -6px rgba(0, 0, 0, 0.2)",
                                transformOrigin: "bottom right",
                              }}
                            >
                              <div className="px-2.5 py-1.5 text-xs font-bold text-gray-700 dark:text-gray-300 border-b border-gray-100 dark:border-gray-700/60 flex items-center justify-between">
                                <span>Asignar delivery a:</span>
                                <Truck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              </div>
                              <div className="py-1 max-h-56 overflow-y-auto space-y-0.5">
                                {repartidoresActivos.length > 0 ? (
                                  repartidoresActivos.map((rep) => {
                                    const isSelected = pedido.repartidorId === rep.id;
                                    return (
                                      <button
                                        key={rep.id}
                                        type="button"
                                        className={`w-full text-left flex items-center justify-between px-2.5 py-2 rounded-lg text-xs animate-delivery-item transition-colors duration-150 ${
                                          isSelected
                                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-semibold"
                                            : "hover:bg-gray-100 dark:hover:bg-gray-700/60 text-gray-800 dark:text-gray-200"
                                        }`}
                                        onClick={async () => {
                                          setMenuRepartidorAbiertoId(null);
                                          await enviarPedidoAWhatsApp(pedido, rep);
                                        }}
                                      >
                                        <div className="flex items-center gap-2">
                                          <span className="px-1.5 py-0.5 text-xs font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 rounded border border-emerald-300 dark:border-emerald-700 tracking-wider">
                                            {rep.iniciales}
                                          </span>
                                          <span className="truncate max-w-[130px]">{rep.nombre}</span>
                                        </div>
                                        {isSelected && (
                                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                                            ✓ Actual
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })
                                ) : (
                                  <div className="p-3 text-xs text-center text-gray-500 dark:text-gray-400">
                                    No hay repartidores activos. Configúralos en Zonas Delivery.
                                  </div>
                                )}
                              </div>
                              {/* Pequeño triángulo indicador anclado al botón */}
                              <div
                                className="absolute -bottom-1.5 right-5 w-3 h-3 bg-white dark:bg-gray-800 border-r border-b border-gray-200 dark:border-gray-700 transform rotate-45 pointer-events-none"
                              />
                            </div>
                          )}
                        </div>
                      )}
                      
                      {/* Botón de reembolso Webpay (exclusivo para pedidos web, oculto en ventas presenciales) */}
                      {!esPedidoPresencial(pedido) && pedido.paymentStatus === "paid" && pedido.estado !== "Cancelado" && pedido.estado !== "Entregado" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="bg-blue-600 text-white hover:bg-blue-700"
                          onClick={() => {
                            if (bloquearSiPendiente(pedido)) return;
                            reembolsarPedidoWebpay(pedido.documentId);
                          }}
                        >
                          💳 Reembolsar
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      {/* Modal de impresión */}
      <Dialog open={modalImpresionAbierto} onOpenChange={setModalImpresionAbierto}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Comanda de Pedido {pedidoAImprimir?.id}</DialogTitle>
          </DialogHeader>
          
          <div id="comanda-para-imprimir" className="mt-4 p-4 bg-white text-black rounded border mx-auto">
            <style jsx global>{`
              @media print {
                .no-print { 
                  display: none !important; 
                }
                body { 
                  margin: 0;
                  padding: 4mm 3mm;
                  font-size: 10pt;
                }
                @page { size: 58mm auto; margin: 0; }
                * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              }
              .comanda-container {
                font-family: Arial, sans-serif;
                font-size: 12px;
                line-height: 1.2;
                width: 58mm;
                max-width: 58mm;
                margin: 0 auto;
                color: #000;
              }
              .comanda-header { text-align: center; }
              .comanda-logo { width: 32mm; height: auto; margin: 4px auto 3px; display: block; }
              .comanda-order-number { 
                font-family: 'Arial Narrow', 'Roboto Condensed', 'Archivo Narrow', sans-serif-condensed, sans-serif;
                font-stretch: condensed;
                font-size: 26px; 
                font-weight: 800; 
                letter-spacing: -0.2px; 
                margin: 2px 0 2px; 
                line-height: 1.05;
              }
              .comanda-client-name {
                font-family: 'Arial Narrow', 'Roboto Condensed', 'Archivo Narrow', sans-serif-condensed, sans-serif;
                font-stretch: condensed;
                font-size: 16px;
                font-weight: 700;
                text-decoration: underline;
                margin: 0 0 4px;
              }
              .comanda-estimada {
                display: flex; align-items: center; justify-content: center; gap: 6px;
                font-size: 13px; font-weight: 700; margin: 4px 0 6px;
              }
              .comanda-clock { width: 14px; height: 14px; display: inline-block; vertical-align: middle; }
              .comanda-pill {
                display: inline-block; background: #fff; color: #000; 
                border: 1.5px solid #000;
                border-radius: 999px; padding: 5px 14px; font-weight: 700; 
                font-size: 13px; letter-spacing: 0.7px; margin: 6px 0 4px;
              }
              .comanda-meta { font-size: 9px; margin: 3px 0; }
              .comanda-payment { font-size: 9px; margin-top: 3px; }
              .comanda-divider { border-top: 1px solid #999; margin: 7px 0; }
              .comanda-items { margin-top: 6px; text-align: center; }
              .comanda-item { margin-bottom: 6px; }
              .comanda-item-name { font-size: 16px; font-weight: 700; text-align: center; }
              .comanda-item-detail { font-size: 14px; text-align: center; }
              .comanda-totals { text-align: center; margin-top: 6px; }
              .comanda-total-row { font-size: 12px; margin: 2px 0; }
              .comanda-total-strong { font-size: 14px; font-weight: 700; }
            `}</style>
            
            <div className="comanda-container">
              <div className="comanda-header">
                {/* 1. Logo tal cual está */}
                <img src="/iconos/logo_negro.png" alt="Palermo Pizzas" className="comanda-logo" />

                {/* Dos líneas de espacio entre el logo y el número/nombre del cliente */}
                <br />
                <br />

                {/* 2. Número de comanda arriba en grande y nombre del cliente debajo */}
                {(() => {
                  const orderNum = (pedidoAImprimir?.id || '').replace('#', '').trim()
                  const nombre = (pedidoAImprimir?.cliente?.nombre && 
                    pedidoAImprimir.cliente.nombre !== 'Usuario anónimo' && 
                    pedidoAImprimir.cliente.nombre !== 'No especificado' && 
                    pedidoAImprimir.cliente.nombre !== 'No informado')
                    ? pedidoAImprimir.cliente.nombre.toUpperCase().trim()
                    : 'CLIENTE'
                  return (
                    <>
                      <div className="comanda-order-number">{orderNum}</div>
                      <div className="comanda-client-name">{nombre}</div>
                    </>
                  )
                })()}

                {/* 3. Hora de retiro con pictograma de reloj (sin iniciales p.m./a.m.) */}
                {(() => {
                  const fin = pedidoAImprimir?.tiempoEstimadoFin 
                    ? new Date(pedidoAImprimir.tiempoEstimadoFin)
                    : (pedidoAImprimir?.documentId && tiemposEstimados[pedidoAImprimir.documentId]
                        ? new Date(Date.now() + tiemposEstimados[pedidoAImprimir.documentId] * 60000)
                        : null)
                  if (!fin || isNaN(fin.getTime())) return null
                  const horaLimpia = fin.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })
                    .replace(/\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)/gi, '')
                    .trim()
                  return (
                    <div className="comanda-estimada">
                      <svg className="comanda-clock" viewBox="0 0 20 20" aria-hidden="true">
                        <circle cx="10" cy="10" r="9" stroke="#000" strokeWidth="2" fill="none" />
                        <polyline points="10 5 10 10 13.5 12" stroke="#000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                      </svg>
                      {horaLimpia}
                    </div>
                  )
                })()}

                {/* 4. Óvalo RETIRO o DELIVERY (fondo blanco, filete negro, palabra en negro) */}
                <div className="comanda-pill">
                  {(pedidoAImprimir?.tipoEntrega === 'Delivery' || Number(pedidoAImprimir?.valorDelivery || 0) > 0) ? 'DELIVERY' : 'RETIRO'}
                </div>

                {/* 5. Fecha y hora cuando se realizó el pedido */}
                <div className="comanda-meta">
                  {pedidoAImprimir?.fechaCreacion}
                </div>

                {/* 6. Medio de pago con el valor en MAYÚSCULAS */}
                <div className="comanda-payment">
                  {String(pedidoAImprimir?.metodoPago || '').toUpperCase()}
                </div>
              </div>
              
              <div className="comanda-divider"></div>
              
              {/* 7. Productos con inicial del tamaño adelante (ej: F: 1x Pizza 4 Estaciones) */}
              <div className="comanda-items">
                {pedidoAImprimir?.items.map((item, idx) => {
                  const detalles: React.ReactNode[] = []
                  let sizeLetter = item.size ? String(item.size).trim().charAt(0).toUpperCase() : ''
                  if (!sizeLetter) {
                    const match = item.nombre.match(/\((familiar|mediana|personal|grande|f|m|p|g)\)/i)
                    if (match) {
                      sizeLetter = match[1].charAt(0).toUpperCase()
                    }
                  }
                  const isDuo = item.pizzaType === 'duo'
                  const half1Extras = [
                    ...(item.half1?.simpleIngredients || []),
                    ...(item.half1?.premiumIngredients || []),
                  ]
                  const half2Extras = [
                    ...(item.half2?.simpleIngredients || []),
                    ...(item.half2?.premiumIngredients || []),
                  ]
                  const displayName = formatComandaItemName(item.nombre, isDuo)

                  if (isDuo) {
                    detalles.push(formatComandaHalfLabel(1, item.half1?.variety || item.pizza1))
                    if (half1Extras.length) {
                      half1Extras.forEach((ex: string) => detalles.push(`+ ${ex}`))
                    }

                    detalles.push('\u00A0')
                    detalles.push(formatComandaHalfLabel(2, item.half2?.variety || item.pizza2))
                    if (half2Extras.length) {
                      half2Extras.forEach((ex: string) => detalles.push(`+ ${ex}`))
                    }

                    const h1Raw = [...(item.half1?.simpleIngredients || []), ...(item.half1?.premiumIngredients || [])]
                    const h2Raw = [...(item.half2?.simpleIngredients || []), ...(item.half2?.premiumIngredients || [])]

                    const rawExtraSimple = (Array.isArray(item.extraSimple) && item.extraSimple.length > 0)
                      ? item.extraSimple
                      : (Array.isArray(item.ingredients) ? item.ingredients.filter((ex: string) => !h1Raw.includes(ex) && !h2Raw.includes(ex)) : [])

                    const rawExtraPremium = (Array.isArray(item.extraPremium) && item.extraPremium.length > 0)
                      ? item.extraPremium
                      : (Array.isArray(item.premiumIngredients) ? item.premiumIngredients.filter((ex: string) => !h1Raw.includes(ex) && !h2Raw.includes(ex)) : [])

                    const todaLaPizzaExtras = [
                      ...rawExtraSimple.map((ex: string) => `+ ${ex}`),
                      ...rawExtraPremium.map((ex: string) => `+ ${ex}`),
                    ]
                    if (todaLaPizzaExtras.length) {
                      detalles.push('\u00A0')
                      detalles.push(`Toda la pizza:`)
                      todaLaPizzaExtras.forEach((ex: string) => detalles.push(ex))
                    }
                  } else {
                    if (item.ingredients && item.ingredients.length) {
                      detalles.push(...item.ingredients.map((i: string) => `+ ${i}`))
                    }
                    if (item.premiumIngredients && item.premiumIngredients.length) {
                      detalles.push(...item.premiumIngredients.map((i: string) => `+ ${i}`))
                    }
                  }

                  if (item.sauces && item.sauces.length) {
                    detalles.push(...item.sauces)
                  }
                  if (item.drinks && item.drinks.length) {
                    detalles.push(...item.drinks)
                  }
                  if (item.extras && item.extras.length) {
                    detalles.push(...item.extras)
                  }
                  if (item.sinOregano) detalles.push('(sin oregano)')
                  if (item.sinQueso) detalles.push('(sin queso)')
                  if (item.sinSalsaTomate) detalles.push('(sin salsa tomate)')
                  
                  {/* 8. Mantener la nota tal cual está */}
                  if (item.comments) {
                    detalles.push(<br key="br1" />)
                    detalles.push(<strong key="note">Nota: {item.comments}</strong>)
                  }

                  return (
                    <div key={idx} className="comanda-item">
                      <div className="comanda-item-name">
                        {sizeLetter ? `${sizeLetter}: ` : ''}{item.cantidad}x {displayName}
                      </div>
                      {detalles.map((detalle, detailIdx) => (
                        <div key={detailIdx} className="comanda-item-detail">
                          {detalle}
                        </div>
                      ))}
                    </div>
                  )
                })}

                {/* 8. Nota general del pedido solo si efectivamente lleva una nota especial */}
                {(() => {
                  const notaEspecial = getSpecialOrderNote(pedidoAImprimir?.notas);
                  if (!notaEspecial) return null;
                  return (
                    <div className="comanda-item" style={{ marginTop: '6px' }}>
                      <div className="comanda-item-detail">
                        <strong>Nota: {notaEspecial}</strong>
                      </div>
                    </div>
                  );
                })()}
              </div>
              
              <div className="comanda-divider"></div>
              
              {/* 9. Mantener subtotal, delivery y total tal cual está */}
              <div className="comanda-totals">
                {(() => {
                  const { subtotal, valorDelivery, descuentos, discountCode, voucherCode, totalConDelivery } = getPedidoMontos(pedidoAImprimir)
                  return (
                    <>
                      <div className="comanda-total-row">
                        SUBTOTAL: {formatCurrency(subtotal)}
                      </div>
                      {valorDelivery > 0 && (
                        <div className="comanda-total-row">
                          DELIVERY: {formatCurrency(valorDelivery)}
                        </div>
                      )}
                      {descuentos > 0 && (
                        <div className="comanda-total-row">
                          DESCUENTO{discountCode ? ` (${discountCode})` : voucherCode ? ` (${voucherCode})` : ''}: -{formatCurrency(descuentos)}
                        </div>
                      )}
                      <div className="comanda-total-row comanda-total-strong" style={{ marginTop: "4px" }}>
                        TOTAL: {formatCurrency(totalConDelivery)}
                      </div>
                    </>
                  )
                })()}
              </div>
            </div>
          </div>
          
          <div className="flex justify-center mt-6 no-print">
            <Button 
              onClick={confirmarImpresion}
              className="bg-green-600 hover:bg-green-700 text-white mr-2"
            >
              <CheckCircle2 className="mr-2 h-4 w-4" />
              Confirmar Impresión
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de confirmación para cancelar pedido */}
      <Dialog 
        open={!!pedidoACancelar} 
        onOpenChange={(open) => {
          if (!open && !cancelandoPedido) setPedidoACancelar(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              ¿Cancelar pedido {pedidoACancelar?.id.replace('#', '')}?
            </DialogTitle>
            <DialogDescription className="text-sm text-gray-600 dark:text-gray-300 pt-2">
              ¿Estás seguro de que deseas cancelar este pedido de{" "}
              <strong className="text-gray-900 dark:text-white">
                {pedidoACancelar?.cliente?.nombre || "Cliente"}
              </strong>
              ? El pedido pasará a estado <strong>Cancelado</strong> y no se sumará a los totales en los reportes de ventas.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 mt-4">
            <Button
              type="button"
              variant="outline"
              disabled={cancelandoPedido}
              onClick={() => setPedidoACancelar(null)}
            >
              Volver
            </Button>
            <Button
              type="button"
              disabled={cancelandoPedido}
              onClick={handleConfirmarCancelacion}
              className="bg-red-600 hover:bg-red-700 text-white font-semibold"
            >
              {cancelandoPedido ? "Cancelando..." : "Sí, cancelar pedido"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dock lateral derecho de pedidos Delivery en Efectivo pendientes de rendición */}
      <DeliveryCashStandbyDock
        orders={cashStandbyOrders}
        onConfirmCashDelivered={handleConfirmCashDelivered}
      />
    </div>
  )
}
