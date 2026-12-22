"use client"

import { useState, useMemo, useRef, useEffect } from "react"
import { Order } from "@/lib/orders"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CreditCard, Banknote, Building, Receipt, RefreshCcw, Loader2, Globe, Store, Calendar, Printer, DollarSign, Truck, ClipboardList, Eye, EyeOff, Check, ChevronDown, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getFunctions, httpsCallable } from "firebase/functions"
import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore"
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth"
import { adminDb as db, adminAuth as auth } from "@/lib/firebase-admin-client"
import { toast } from "@/hooks/use-toast"
import { useAdminAuth } from "@/app/admin/context/AdminAuthContext"
import ComandaModal from "@/app/admin/components/ComandaModal"

interface PagosReportProps {
  orders: Order[]
}

// Extender el tipo Order localmente para evitar errores de TypeScript en VSCode
// con las propiedades de Webpay, fechas y estados de pago que no están en la interfaz base
export type ExtendedOrder = Omit<Order, 'paymentStatus'> & {
  paymentStatus?: "pending" | "paid" | "failed" | "refunded" | string;
  deliveryCashPending?: boolean;
  documentId?: string;
  source?: string;
  orderChannel?: string;
  valorDelivery?: number;
  deliveryFee?: number;
  delivery?: number;
  priceCalculation?: {
    deliveryFee?: number;
    subtotal?: number;
    total?: number;
  };
  webpay?: {
    token?: string;
    status?: string;
    authorizationCode?: string;
    responseCode?: number;
    amount?: number;
    cardDetail?: { card_number?: string };
    transactionDate?: string;
  };
  timestamps?: { created?: any; updated?: any };
  fecha?: any;
  createdAt?: any;
  fechaCreacion?: any;
  repartidorId?: string;
  repartidorNombre?: string;
  repartidorIniciales?: string;
  repartidor?: {
    id?: string;
    nombre?: string;
    iniciales?: string;
    telefono?: string;
  };
};

// Helper para obtener el timestamp raw más canónico de una orden
export const getOrderDateRaw = (order: any): any => {
  if (!order) return null;
  return order.timestamps?.created || order.createdAt || order.fechaCreacion || order.fecha || null;
};

// Clasificar si un pedido corresponde a entrega a domicilio (delivery)
export const isDeliveryOrder = (order: any): boolean => {
  if (!order) return false;
  const tipo = String(order.tipoEntrega || "").toLowerCase().trim();
  if (tipo === "delivery" || tipo.includes("delivery") || tipo.includes("envio") || tipo.includes("envío") || tipo.includes("domicilio")) {
    return true;
  }
  if (order.isDelivery === true) return true;
  if (order.direccion && (order.direccion.calle || order.direccion.address)) return true;
  const feeCandidate = Number(
    order.valorDelivery ??
    order.deliveryFee ??
    order.delivery ??
    order.priceCalculation?.deliveryFee ??
    order.costoEnvio ??
    order.shippingFee ??
    order.deliveryCost ??
    0
  );
  if (!isNaN(feeCandidate) && feeCandidate > 0) return true;
  return false;
};

// Obtener el valor del delivery discriminado en la comanda/pedido de forma exhaustiva y segura
export const getOrderDeliveryFee = (order: any): number => {
  if (!order) return 0;

  // 1. Buscar en todas las propiedades posibles donde se almacena el monto de delivery
  const candidates = [
    order.valorDelivery,
    order.deliveryFee,
    order.delivery,
    order.priceCalculation?.deliveryFee,
    order.costoEnvio,
    order.envio,
    order.shippingFee,
    order.deliveryCost,
  ];

  for (const c of candidates) {
    if (c !== undefined && c !== null && c !== '') {
      const num = Number(c);
      if (!isNaN(num) && num > 0) {
        return Math.round(num);
      }
    }
  }

  // 2. Si el pedido es explícitamente Delivery y tiene subtotal y total, calcular la diferencia si es coherente
  if (isDeliveryOrder(order)) {
    const total = Number(order.total) || 0;
    const subtotal = Number(order.subtotal ?? order.priceCalculation?.subtotal) || 0;
    const discount = Number(order.discountAmount ?? order.voucherDiscount ?? order.priceCalculation?.discountAmount) || 0;
    if (subtotal > 0 && total > subtotal - discount) {
      const diff = total - (subtotal - discount);
      if (diff > 0 && diff < total) {
        return Math.round(diff);
      }
    }
  }

  return 0;
};

// Obtener timestamp numérico confiable de cualquier formato de fecha sin desfases de zona horaria
export const getSafeTime = (fechaRaw: any): number => {
  if (!fechaRaw) return 0;
  if (typeof fechaRaw === 'number') return fechaRaw;
  if (typeof fechaRaw.toDate === 'function') {
    try {
      const d = fechaRaw.toDate();
      return d instanceof Date && !isNaN(d.getTime()) ? d.getTime() : 0;
    } catch {
      return 0;
    }
  }
  if (typeof fechaRaw.seconds === 'number') return fechaRaw.seconds * 1000;
  if (typeof fechaRaw._seconds === 'number') return fechaRaw._seconds * 1000;
  
  if (typeof fechaRaw === 'string') {
    const str = fechaRaw.trim();
    if (!str) return 0;

    // A. Formato ISO estándar completo (ej. 2026-10-25T17:50:00.000Z o con offset)
    if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
      const d = new Date(str);
      if (!isNaN(d.getTime())) return d.getTime();
    }

    // B. Formato de solo fecha YYYY-MM-DD (interpretar como fecha LOCAL para evitar desfase UTC-3)
    const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymdMatch) {
      const year = parseInt(ymdMatch[1], 10);
      const month = parseInt(ymdMatch[2], 10) - 1;
      const day = parseInt(ymdMatch[3], 10);
      const timeMatch = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      let hours = 0, minutes = 0, seconds = 0;
      if (timeMatch) {
        hours = parseInt(timeMatch[1], 10);
        minutes = parseInt(timeMatch[2], 10);
        if (timeMatch[3]) seconds = parseInt(timeMatch[3], 10);
        if (/p\.?\s*m\.?/i.test(str) && hours < 12) hours += 12;
        if (/a\.?\s*m\.?/i.test(str) && hours === 12) hours = 0;
      }
      const d = new Date(year, month, day, hours, minutes, seconds);
      if (!isNaN(d.getTime())) return d.getTime();
    }

    // C. Formato chileno DD/MM/YYYY o DD-MM-YYYY
    const chileMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (chileMatch) {
      const day = parseInt(chileMatch[1], 10);
      const month = parseInt(chileMatch[2], 10) - 1;
      const year = parseInt(chileMatch[3], 10);
      const timeMatch = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      let hours = 0, minutes = 0, seconds = 0;
      if (timeMatch) {
        hours = parseInt(timeMatch[1], 10);
        minutes = parseInt(timeMatch[2], 10);
        if (timeMatch[3]) seconds = parseInt(timeMatch[3], 10);
        if (/p\.?\s*m\.?/i.test(str) && hours < 12) hours += 12;
        if (/a\.?\s*m\.?/i.test(str) && hours === 12) hours = 0;
      }
      const d = new Date(year, month, day, hours, minutes, seconds);
      if (!isNaN(d.getTime())) return d.getTime();
    }

    const fallback = new Date(str);
    if (!isNaN(fallback.getTime())) return fallback.getTime();
  }

  const d = new Date(fechaRaw);
  return isNaN(d.getTime()) ? 0 : d.getTime();
};

// Clasificar si el pedido proviene del panel interno de ventas presenciales (POS)
export const isOrderPresencial = (order: ExtendedOrder): boolean => {
  const o = order as any;
  if (o.source === "IN_PERSON") return true;
  if (o.orderChannel === "POS") return true;
  if (o.cliente?.email === "caja-pos@pizzeriapalermo.cl") return true;
  if (typeof o.cliente?.nombre === "string" && o.cliente.nombre.toLowerCase().includes("presencial")) return true;
  if (typeof o.notas === "string" && /POS\s*-\s*Venta\s+Presencial/i.test(o.notas)) return true;
  return false;
};

// Clasificar si el pedido proviene del frontend web público
export const isOrderWeb = (order: ExtendedOrder): boolean => {
  return !isOrderPresencial(order);
};

// Categorizar métodos de pago de forma flexible
export type MetodoCategoria = "efectivo" | "transferencia" | "tarjeta" | "otro";

export const getMetodoCategoria = (metodoRaw?: string): MetodoCategoria => {
  if (!metodoRaw) return "otro";
  const m = metodoRaw.toLowerCase().trim();
  if (m.includes("efectivo") || m.includes("cash")) return "efectivo";
  if (m.includes("transferencia") || m.includes("khipu")) return "transferencia";
  if (
    m.includes("webpay") ||
    m.includes("tarjeta") ||
    m.includes("debito") ||
    m.includes("débito") ||
    m.includes("credito") ||
    m.includes("crédito") ||
    m.includes("transbank")
  ) {
    return "tarjeta";
  }
  return "otro";
};

// Formato YYYY-MM-DD para inicializar fecha local
const getTodayDateStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Validar si una orden está pagada efectivamente (excluye cancelados, rechazados, fallidos y pendientes)
export const isOrderPaid = (order: ExtendedOrder): boolean => {
  // 1. Excluir pedidos cancelados y pagos rechazados
  if (order.estado === "Cancelado" || order.estado === "Pago Rechazado" || order.paymentStatus === "cancelled") {
    return false;
  }
  // 2. Excluir fallidos y reembolsados
  if (order.paymentStatus === "failed" || order.paymentStatus === "refunded" || order.webpay?.status === "rejected") {
    return false;
  }
  // 3. Excluir delivery efectivo en standby o pedidos en estado Pago Pendiente
  if (order.deliveryCashPending === true || order.estado === "Pago Pendiente") {
    return false;
  }
  // 4. Si el pago fue confirmado como paid (prioridad sobre metodoPago === "Por Pagar" en pedidos ya cobrados)
  if (order.paymentStatus === "paid") {
    return true;
  }
  // 5. Excluir pedidos pendientes de pago no confirmados
  if (order.paymentStatus === "pending" || order.metodoPago === "Por Pagar") {
    return false;
  }
  // 6. Pedidos históricos ya entregados sin paymentStatus explícito (Efectivo, Transferencia, Webpay)
  if (order.estado === "Entregado") {
    return true;
  }
  return false;
};

// Validar si una orden es una venta real para sumar en los reportes
export const isValidSale = (order: ExtendedOrder): boolean => {
  return isOrderPaid(order);
};

// Filtrar si una orden cae en el período indicado
const isOrderInPeriod = (order: ExtendedOrder, periodo: string, now: Date, customDate?: string): boolean => {
  if (periodo === "todos") return true;
  const fechaRaw = getOrderDateRaw(order);
  const time = getSafeTime(fechaRaw);
  if (time === 0) return false;

  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDate = now.getDate();

  if (periodo === "dia") {
    const startOfDay = new Date(currentYear, currentMonth, currentDate, 0, 0, 0, 0).getTime();
    const endOfDay = new Date(currentYear, currentMonth, currentDate, 23, 59, 59, 999).getTime();
    return time >= startOfDay && time <= endOfDay;
  }

  if (periodo === "fecha") {
    if (!customDate) return false;
    const parts = customDate.split("-").map(Number);
    if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) return false;
    const [year, month, day] = parts;
    const startOfDay = new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
    const endOfDay = new Date(year, month - 1, day, 23, 59, 59, 999).getTime();
    return time >= startOfDay && time <= endOfDay;
  }

  if (periodo === "semana") {
    // Últimos 7 días inclusive
    const startOfWeek = new Date(currentYear, currentMonth, currentDate - 6, 0, 0, 0, 0).getTime();
    const endOfWeek = new Date(currentYear, currentMonth, currentDate, 23, 59, 59, 999).getTime();
    return time >= startOfWeek && time <= endOfWeek;
  }

  if (periodo === "mes") {
    const startOfMonth = new Date(currentYear, currentMonth, 1, 0, 0, 0, 0).getTime();
    const endOfMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999).getTime();
    return time >= startOfMonth && time <= endOfMonth;
  }

  if (periodo === "ano") {
    const startOfYear = new Date(currentYear, 0, 1, 0, 0, 0, 0).getTime();
    const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59, 999).getTime();
    return time >= startOfYear && time <= endOfYear;
  }

  return true;
};

const getPeriodoLabel = (p: string, customDate?: string) => {
  switch (p) {
    case 'dia': return 'Día de hoy';
    case 'fecha': {
      if (!customDate) return 'Día seleccionado';
      const parts = customDate.split('-');
      if (parts.length === 3) {
        return `Día: ${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return `Día: ${customDate}`;
    }
    case 'semana': return 'Últimos 7 días';
    case 'mes': return 'Mes en curso';
    case 'ano': return 'Año en curso';
    case 'todos': return 'Histórico completo';
    default: return p;
  }
};

export default function PagosReport({ orders }: PagosReportProps) {
  // Filtros: Por defecto día actual, fecha de hoy y todos los métodos
  const [periodoFilter, setPeriodoFilter] = useState<string>("dia")
  const { user } = useAdminAuth()
  const isAdmin = user?.role === "admin"

  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateStr())
  const [metodoFilter, setMetodoFilter] = useState<string>("todos")
  const [refunding, setRefunding] = useState<string | null>(null)
  const [comandaModalOpen, setComandaModalOpen] = useState(false)
  const [pedidoParaComanda, setPedidoParaComanda] = useState<ExtendedOrder | null>(null)
  const [mostrarMontos, setMostrarMontos] = useState<boolean>(false)
  const [openPeriodo, setOpenPeriodo] = useState<boolean>(false)
  const [openMetodo, setOpenMetodo] = useState<boolean>(false)
  const periodoRef = useRef<HTMLDivElement>(null)
  const metodoRef = useRef<HTMLDivElement>(null)

  // Selección y eliminación definitiva de registros (exclusivo Administrador)
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set())
  const [deletedOrderIds, setDeletedOrderIds] = useState<Set<string>>(new Set())
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([])
  const [passwordModalState, setPasswordModalState] = useState<"closed" | "open" | "closing">("closed")
  const [adminPassword, setAdminPassword] = useState<string>("")
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [isDeletingOrders, setIsDeletingOrders] = useState<boolean>(false)
  const passwordInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (passwordModalState === "open") {
      const t = setTimeout(() => {
        passwordInputRef.current?.focus()
      }, 60)
      return () => clearTimeout(t)
    }
  }, [passwordModalState])

  useEffect(() => {
    if (passwordModalState === "closed") return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeletingOrders) {
        closeDeleteModal()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [passwordModalState, isDeletingOrders])

  const openDeleteModal = (ids: string[]) => {
    if (!isAdmin || ids.length === 0) return
    setPendingDeleteIds(ids)
    setAdminPassword("")
    setPasswordError(null)
    setPasswordModalState("open")
  }

  const closeDeleteModal = () => {
    if (isDeletingOrders) return
    setPasswordModalState("closing")
    setTimeout(() => {
      setPasswordModalState("closed")
      setAdminPassword("")
      setPasswordError(null)
      setPendingDeleteIds([])
    }, 220)
  }

  const toggleSelectOrder = (orderId: string) => {
    setSelectedOrderIds(prev => {
      const next = new Set(prev)
      if (next.has(orderId)) next.delete(orderId)
      else next.add(orderId)
      return next
    })
  }

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin || pendingDeleteIds.length === 0 || isDeletingOrders) return

    const currentUser = auth.currentUser
    if (!currentUser || !currentUser.email) {
      setPasswordError("Sesión de administrador no disponible.")
      return
    }

    if (!adminPassword.trim()) {
      setPasswordError("Ingresa la contraseña.")
      passwordInputRef.current?.focus()
      return
    }

    setIsDeletingOrders(true)
    setPasswordError(null)

    try {
      // 1. Verificar contraseña del administrador actual con Firebase Auth
      const credential = EmailAuthProvider.credential(currentUser.email, adminPassword)
      await reauthenticateWithCredential(currentUser, credential)

      // 2. Eliminar definitivamente los registros seleccionados en Firestore
      await Promise.all(
        pendingDeleteIds.map((orderId) => deleteDoc(doc(db, "orders", orderId)))
      )

      // 3. Ocultar inmediatamente de la UI y limpiar selección
      setDeletedOrderIds(prev => {
        const next = new Set(prev)
        pendingDeleteIds.forEach(id => next.add(id))
        return next
      })
      setSelectedOrderIds(prev => {
        const next = new Set(prev)
        pendingDeleteIds.forEach(id => next.delete(id))
        return next
      })

      const count = pendingDeleteIds.length
      toast({
        title: count === 1 ? "Registro eliminado" : "Registros eliminados",
        description:
          count === 1
            ? "El pedido fue eliminado definitivamente de la base de datos."
            : `${count} pedidos fueron eliminados definitivamente de la base de datos.`,
      })

      setIsDeletingOrders(false)
      setPasswordModalState("closing")
      setTimeout(() => {
        setPasswordModalState("closed")
        setAdminPassword("")
        setPasswordError(null)
        setPendingDeleteIds([])
      }, 220)
    } catch (err: any) {
      console.error("Error verificando contraseña o eliminando registros:", err)
      const code = err?.code || ""
      if (
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential" ||
        code === "auth/invalid-login-credentials"
      ) {
        setPasswordError("Contraseña incorrecta.")
      } else if (code === "auth/too-many-requests") {
        setPasswordError("Demasiados intentos. Intenta más tarde.")
      } else {
        setPasswordError("No se pudo completar la eliminación.")
      }
      setAdminPassword("")
      setIsDeletingOrders(false)
      setTimeout(() => passwordInputRef.current?.focus(), 50)
    }
  }

  // Estado para registro diario de ventas PedidosYa (por fecha YYYY-MM-DD)
  const [pedidosYaRecords, setPedidosYaRecords] = useState<Record<string, number>>({})
  const [isEditingPedidosYa, setIsEditingPedidosYa] = useState<boolean>(false)
  const [pedidosYaInput, setPedidosYaInput] = useState<string>("")
  const pedidosYaInputRef = useRef<HTMLInputElement>(null)

  const activePedidosYaDateKey = useMemo(() => {
    if (periodoFilter === "fecha" && selectedDate) {
      return selectedDate
    }
    return getTodayDateStr()
  }, [periodoFilter, selectedDate])

  const currentPedidosYaAmount = pedidosYaRecords[activePedidosYaDateKey] ?? 0

  // Cargar registros de PedidosYa desde Firestore / localStorage
  useEffect(() => {
    const LOCAL_KEY = "admin_pedidos_ya_daily_sales"
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(LOCAL_KEY)
        if (cached) {
          const parsed = JSON.parse(cached)
          if (parsed && typeof parsed === "object") {
            setPedidosYaRecords(parsed)
          }
        }
      } catch (e) {
        console.error("Error leyendo cache de PedidosYa:", e)
      }
    }

    async function loadFromFirestore() {
      try {
        const docRef = doc(db, "settings", "pedidos_ya_daily_sales")
        const snap = await getDoc(docRef)
        if (snap.exists()) {
          const data = snap.data()
          if (data?.records && typeof data.records === "object") {
            setPedidosYaRecords(data.records)
            if (typeof window !== "undefined") {
              localStorage.setItem(LOCAL_KEY, JSON.stringify(data.records))
            }
          }
        }
      } catch (err) {
        console.warn("No se pudo cargar registros de PedidosYa desde Firestore:", err)
      }
    }

    loadFromFirestore()
  }, [])

  const handleStartEditPedidosYa = () => {
    setPedidosYaInput(currentPedidosYaAmount > 0 ? String(currentPedidosYaAmount) : "")
    setIsEditingPedidosYa(true)
    setTimeout(() => {
      pedidosYaInputRef.current?.focus()
      pedidosYaInputRef.current?.select()
    }, 0)
  }

  const handleSavePedidosYa = async () => {
    setIsEditingPedidosYa(false)
    const cleanDigits = pedidosYaInput.replace(/[^\d]/g, "")
    const newAmount = cleanDigits ? parseInt(cleanDigits, 10) : 0
    if (isNaN(newAmount) || newAmount < 0) return

    if (newAmount === currentPedidosYaAmount) return

    const updated = {
      ...pedidosYaRecords,
      [activePedidosYaDateKey]: newAmount,
    }
    setPedidosYaRecords(updated)

    const LOCAL_KEY = "admin_pedidos_ya_daily_sales"
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(updated))
      } catch (e) {
        console.error("Error guardando PedidosYa en localStorage:", e)
      }
    }

    try {
      const docRef = doc(db, "settings", "pedidos_ya_daily_sales")
      await setDoc(
        docRef,
        {
          records: updated,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      )
    } catch (err) {
      console.error("Error al guardar monto de PedidosYa en Firestore:", err)
      toast({
        title: "Aviso",
        description: "El monto se guardó localmente, pero hubo un problema al sincronizar con la nube.",
        variant: "destructive",
      })
    }
  }

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (periodoRef.current && !periodoRef.current.contains(event.target as Node)) {
        setOpenPeriodo(false)
      }
      if (metodoRef.current && !metodoRef.current.contains(event.target as Node)) {
        setOpenMetodo(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const periodoOptions = [
    { value: "dia", label: "Día (Hoy)" },
    { value: "fecha", label: "Día específico..." },
    { value: "semana", label: "Semana (7 días)" },
    { value: "mes", label: "Mes (Este mes)" },
    { value: "ano", label: "Año (Este año)" },
    { value: "todos", label: "Todos los períodos" },
  ]

  const metodoOptions = [
    { value: "todos", label: "Todos los métodos" },
    { value: "efectivo", label: "Efectivo" },
    { value: "transferencia", label: "Transferencia" },
    { value: "tarjeta", label: "Tarjeta" },
  ]

  const handleAbrirComanda = (order: ExtendedOrder) => {
    setPedidoParaComanda(order)
    setComandaModalOpen(true)
  }

  // 1. Calcular métricas para los 5 contenedores
  const metrics = useMemo(() => {
    const extOrders = orders as ExtendedOrder[];
    const now = new Date();

    // Filtrar pedidos correspondientes al período seleccionado
    const ordersInPeriod = extOrders.filter(o => isOrderInPeriod(o, periodoFilter, now, selectedDate));

    let tEfectivo = 0;
    let tTransferencia = 0;
    let tTarjetas = 0;
    let tVentasNetas = 0;
    let tDelivery = 0;

    let countEfectivo = 0;
    let countTransferencia = 0;
    let countTarjetas = 0;
    let countVentasNetas = 0;
    let countDelivery = 0;

    const validOrdersInPeriod: ExtendedOrder[] = [];

    ordersInPeriod.forEach(order => {
      if (!isValidSale(order)) return;
      validOrdersInPeriod.push(order);

      const pagosCombinados = Array.isArray(order.pagosCombinados) && order.pagosCombinados.length > 0
        ? order.pagosCombinados
        : null;
      const cat = getMetodoCategoria(order.metodoPago);
      const orderTotal = Number(order.total) || 0;
      const orderDelivery = getOrderDeliveryFee(order);
      const orderVentaNeta = Math.max(0, orderTotal - orderDelivery);

      // Métricas por categoría de método de pago (reflejan siempre el total real de su categoría en el período)
      if (pagosCombinados) {
        pagosCombinados.forEach(pago => {
          const pagoCat = getMetodoCategoria(pago.metodo);
          const pagoMonto = Number(pago.monto) || 0;
          if (pagoMonto <= 0) return;
          if (pagoCat === "efectivo") {
            tEfectivo += pagoMonto;
            countEfectivo++;
          } else if (pagoCat === "transferencia") {
            tTransferencia += pagoMonto;
            countTransferencia++;
          } else if (pagoCat === "tarjeta") {
            tTarjetas += pagoMonto;
            countTarjetas++;
          }
        });
      } else if (cat === "efectivo") {
        tEfectivo += orderTotal;
        countEfectivo++;
      } else if (cat === "transferencia") {
        tTransferencia += orderTotal;
        countTransferencia++;
      } else if (cat === "tarjeta") {
        tTarjetas += orderTotal;
        countTarjetas++;
      }

      // Si metodoFilter === "todos", suman todos los métodos del período.
      // Si hay un método específico seleccionado (ej. "efectivo"), se filtran por ese método.
      const matchMetodo =
        metodoFilter === "todos" ||
        (pagosCombinados
          ? pagosCombinados.some(p => getMetodoCategoria(p.metodo) === metodoFilter)
          : cat === metodoFilter);
      if (matchMetodo) {
        if (orderDelivery > 0 || isDeliveryOrder(order)) {
          tDelivery += orderDelivery;
          countDelivery++;
        }
        tVentasNetas += orderVentaNeta;
        countVentasNetas++;
      }
    });

    return {
      totalEfectivo: tEfectivo,
      totalTransferencia: tTransferencia,
      totalTarjetas: tTarjetas,
      totalVentasNetas: tVentasNetas,
      totalDelivery: tDelivery,
      countEfectivo,
      countTransferencia,
      countTarjetas,
      countVentasNetas,
      countDelivery,
      ordersInPeriod,
      validOrdersInPeriod
    };
  }, [orders, periodoFilter, selectedDate, metodoFilter]);

  // 2. Filtrar transacciones para la tabla
  const txFiltered = useMemo(() => {
    const extOrders = orders as ExtendedOrder[];
    const now = new Date();

    return extOrders
      .filter(order => {
        if (order.id && deletedOrderIds.has(order.id)) return false;

        // Filtro por período
        if (!isOrderInPeriod(order, periodoFilter, now, selectedDate)) return false;

        // Filtro por método de pago
        if (metodoFilter !== "todos") {
          const pagosCombinados = Array.isArray(order.pagosCombinados) && order.pagosCombinados.length > 0
            ? order.pagosCombinados
            : null;
          if (pagosCombinados) {
            if (!pagosCombinados.some(p => getMetodoCategoria(p.metodo) === metodoFilter)) return false;
          } else {
            const cat = getMetodoCategoria(order.metodoPago);
            if (cat !== metodoFilter) return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = getSafeTime(getOrderDateRaw(a));
        const timeB = getSafeTime(getOrderDateRaw(b));
        return timeB - timeA;
      });
  }, [orders, periodoFilter, selectedDate, metodoFilter, deletedOrderIds]);

  const visibleSelectableIds = useMemo(
    () => txFiltered.map(o => o.id).filter((id): id is string => Boolean(id)),
    [txFiltered]
  )

  const allVisibleSelected =
    visibleSelectableIds.length > 0 &&
    visibleSelectableIds.every(id => selectedOrderIds.has(id))

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedOrderIds(prev => {
        const next = new Set(prev)
        visibleSelectableIds.forEach(id => next.delete(id))
        return next
      })
    } else {
      setSelectedOrderIds(prev => {
        const next = new Set(prev)
        visibleSelectableIds.forEach(id => next.add(id))
        return next
      })
    }
  }

  // Helper para mostrar la fecha de manera segura
  const formatOrderDate = (order: ExtendedOrder) => {
    try {
      const fechaRaw = getOrderDateRaw(order);
      if (!fechaRaw) return "Sin fecha";
      
      const time = getSafeTime(fechaRaw);
      if (time === 0) return "Fecha inválida";
      
      return new Date(time).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" });
    } catch (e) {
      return "Error";
    }
  };

  const handleRefund = async (orderId?: string) => {
    if (!orderId) return;
    if (!window.confirm("¿Estás seguro de que quieres reembolsar este pedido? Esta acción no se puede deshacer.")) {
      return;
    }
    
    setRefunding(orderId);
    try {
      const functions = getFunctions(db.app);
      const refundOrderCall = httpsCallable(functions, 'refundOrder');
      await refundOrderCall({ orderId });
      
      toast({
        title: "Reembolso exitoso",
        description: "El pedido ha sido reembolsado correctamente.",
      });
    } catch (error: any) {
      console.error("Error al reembolsar:", error);
      toast({
        title: "Error al reembolsar",
        description: error.message || "Ocurrió un error inesperado.",
        variant: "destructive"
      });
    } finally {
      setRefunding(null);
    }
  };

  // Fecha formateada con nombre del día en formato: nombre día (número día) / (número mes) / (número año)
  const displayHeaderDate = useMemo(() => {
    const now = new Date();

    const formatFullDay = (d: Date): string => {
      const rawWeekday = d.toLocaleDateString("es-CL", { weekday: "long" });
      const weekday = rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      return `${weekday} ${day} / ${month} / ${year}`;
    };

    if (periodoFilter === "fecha" && selectedDate) {
      const parts = selectedDate.split("-").map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
        return formatFullDay(d);
      }
    }

    if (periodoFilter === "dia") {
      return formatFullDay(now);
    }

    if (periodoFilter === "semana") {
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 12, 0, 0);
      return `${formatFullDay(startOfWeek)} al ${formatFullDay(now)}`;
    }

    if (periodoFilter === "mes") {
      const mesNombre = now.toLocaleDateString("es-CL", { month: "long" });
      const capMes = mesNombre.charAt(0).toUpperCase() + mesNombre.slice(1);
      return `${capMes} ${now.getFullYear()}`;
    }

    if (periodoFilter === "ano") {
      return `Año ${now.getFullYear()}`;
    }

    if (periodoFilter === "todos") {
      return "Histórico Completo";
    }

    return formatFullDay(now);
  }, [periodoFilter, selectedDate]);

  return (
    <div className="space-y-6">
      {/* Encabezado contextual del período y control de privacidad */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b dark:border-gray-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
              Resumen de Ventas
            </h3>
            <button
              type="button"
              onClick={() => setMostrarMontos(prev => !prev)}
              className="text-gray-400 hover:text-gray-700 dark:text-gray-500 dark:hover:text-gray-200 transition-colors cursor-pointer focus:outline-none p-1"
              title={mostrarMontos ? "Ocultar montos" : "Mostrar montos"}
              aria-label={mostrarMontos ? "Ocultar montos" : "Mostrar montos"}
            >
              {mostrarMontos ? (
                <EyeOff className="w-5 h-5 text-pink-600 dark:text-pink-400" />
              ) : (
                <Eye className="w-5 h-5" />
              )}
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Valores totales calculados a partir de ventas válidas según los filtros seleccionados
          </p>
        </div>

        <div className="text-left sm:text-right">
          <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">
            {displayHeaderDate}
          </div>
          <p className="text-xs font-medium text-pink-600 dark:text-pink-400 mt-0.5">
            {getPeriodoLabel(periodoFilter, selectedDate)}
          </p>
        </div>
      </div>

      {/* Contenedores de Totales de Ventas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Total Efectivo */}
        <Card className="bg-white dark:bg-gray-800 border dark:border-gray-700 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-gray-700 dark:text-gray-300">Total Efectivo</CardTitle>
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg">
              <Banknote className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold text-gray-900 dark:text-white transition-all duration-300 ${mostrarMontos ? "filter-none select-auto opacity-100" : "blur-md select-none opacity-40"}`}>
              ${metrics.totalEfectivo.toLocaleString('es-CL')}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {metrics.countEfectivo} {metrics.countEfectivo === 1 ? 'pedido' : 'pedidos'}
            </p>
          </CardContent>
        </Card>

        {/* 2. Total Transferencias */}
        <Card className="bg-white dark:bg-gray-800 border dark:border-gray-700 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-gray-700 dark:text-gray-300">Total Transferencias</CardTitle>
            <div className="p-2 bg-purple-50 dark:bg-purple-950/40 rounded-lg">
              <Building className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold text-gray-900 dark:text-white transition-all duration-300 ${mostrarMontos ? "filter-none select-auto opacity-100" : "blur-md select-none opacity-40"}`}>
              ${metrics.totalTransferencia.toLocaleString('es-CL')}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {metrics.countTransferencia} {metrics.countTransferencia === 1 ? 'pedido' : 'pedidos'}
            </p>
          </CardContent>
        </Card>

        {/* 3. Total Tarjetas */}
        <Card className="bg-white dark:bg-gray-800 border dark:border-gray-700 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-gray-700 dark:text-gray-300">Total Tarjetas</CardTitle>
            <div className="p-2 bg-blue-50 dark:bg-blue-950/40 rounded-lg">
              <CreditCard className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold text-gray-900 dark:text-white transition-all duration-300 ${mostrarMontos ? "filter-none select-auto opacity-100" : "blur-md select-none opacity-40"}`}>
              ${metrics.totalTarjetas.toLocaleString('es-CL')}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {metrics.countTarjetas} {metrics.countTarjetas === 1 ? 'pedido' : 'pedidos'}
            </p>
          </CardContent>
        </Card>

        {/* 4. TOTAL (anteriormente Total Web) */}
        <Card className="bg-white dark:bg-gray-800 border dark:border-gray-700 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-gray-700 dark:text-gray-300">TOTAL</CardTitle>
            <div className="p-2 bg-indigo-50 dark:bg-indigo-950/40 rounded-lg">
              <DollarSign className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold text-indigo-600 dark:text-indigo-400 transition-all duration-300 ${mostrarMontos ? "filter-none select-auto opacity-100" : "blur-md select-none opacity-40"}`}>
              ${metrics.totalVentasNetas.toLocaleString('es-CL')}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center justify-between">
              <span>{metrics.countVentasNetas} {metrics.countVentasNetas === 1 ? 'pedido' : 'pedidos'}</span>
              {metodoFilter !== "todos" ? (
                <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 rounded capitalize">
                  {metodoFilter}
                </span>
              ) : (
                <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded">
                  Sin delivery
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 5. PedidosYa */}
        <Card
          onClick={() => {
            if (!isEditingPedidosYa) {
              handleStartEditPedidosYa()
            }
          }}
          className="bg-white dark:bg-gray-800 border dark:border-gray-700 shadow-sm hover:shadow transition-shadow cursor-pointer flex flex-col justify-center"
          title="Haz clic para ingresar o editar el monto del día en PedidosYa"
        >
          <CardContent className="p-6 flex flex-col items-center justify-center gap-3 h-full">
            <img
              src="/iconos/pedidos_ya.svg"
              alt="PedidosYa"
              className="h-9 w-auto rounded-md object-contain select-none"
            />
            {isEditingPedidosYa ? (
              <div
                className="flex items-center justify-center text-2xl font-bold text-gray-900 dark:text-white"
                onClick={(e) => e.stopPropagation()}
              >
                <span>$</span>
                <input
                  ref={pedidosYaInputRef}
                  type="text"
                  inputMode="numeric"
                  value={pedidosYaInput}
                  onChange={(e) => setPedidosYaInput(e.target.value.replace(/[^\d]/g, ""))}
                  onBlur={handleSavePedidosYa}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleSavePedidosYa()
                    } else if (e.key === "Escape") {
                      setIsEditingPedidosYa(false)
                    }
                  }}
                  placeholder="0"
                  className="w-28 bg-transparent border-b-2 border-pink-500 text-center text-2xl font-bold text-gray-900 dark:text-white focus:outline-none ml-0.5"
                />
              </div>
            ) : (
              <div
                className={`text-2xl font-bold text-gray-900 dark:text-white text-center transition-all duration-300 ${
                  mostrarMontos
                    ? "filter-none select-auto opacity-100"
                    : "blur-md select-none opacity-40"
                }`}
              >
                ${currentPedidosYaAmount.toLocaleString("es-CL")}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabla de Transacciones con Filtros */}
      <Card className="bg-white dark:bg-gray-800 border dark:border-gray-700 shadow-sm">
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b dark:border-gray-700/60">
          <div>
            <CardTitle className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Receipt className="w-5 h-5 text-pink-600 dark:text-pink-400" />
              Registro de Transacciones
            </CardTitle>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Listado detallado de transacciones ({txFiltered.length} {txFiltered.length === 1 ? 'resultado' : 'resultados'})
            </p>
          </div>

          {/* Estilos dedicados con !important para forzar posición y animación fluida perfecta */}
          <style dangerouslySetInnerHTML={{ __html: `
            @keyframes customSelectDropdownIn {
              0% {
                opacity: 0 !important;
                transform: translateY(-8px) scale(0.97) !important;
              }
              100% {
                opacity: 1 !important;
                transform: translateY(0) scale(1) !important;
              }
            }
            .custom-select-menu {
              position: absolute !important;
              top: calc(100% + 4px) !important;
              left: 0 !important;
              z-index: 99999 !important;
              box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1) !important;
              animation: customSelectDropdownIn 180ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
              transform-origin: top left !important;
            }
            @keyframes adminBackdropIn {
              0% {
                opacity: 0 !important;
                backdrop-filter: blur(0px) !important;
              }
              100% {
                opacity: 1 !important;
                backdrop-filter: blur(10px) !important;
              }
            }
            @keyframes adminBackdropOut {
              0% {
                opacity: 1 !important;
                backdrop-filter: blur(10px) !important;
              }
              100% {
                opacity: 0 !important;
                backdrop-filter: blur(0px) !important;
              }
            }
            @keyframes adminModalIn {
              0% {
                opacity: 0 !important;
                transform: scale(0.92) translateY(12px) !important;
              }
              100% {
                opacity: 1 !important;
                transform: scale(1) translateY(0) !important;
              }
            }
            @keyframes adminModalOut {
              0% {
                opacity: 1 !important;
                transform: scale(1) translateY(0) !important;
              }
              100% {
                opacity: 0 !important;
                transform: scale(0.92) translateY(10px) !important;
              }
            }
            .admin-pw-backdrop-open {
              animation: adminBackdropIn 240ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
            }
            .admin-pw-backdrop-closing {
              animation: adminBackdropOut 210ms cubic-bezier(0.4, 0, 1, 1) forwards !important;
            }
            .admin-pw-card-open {
              animation: adminModalIn 260ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
            }
            .admin-pw-card-closing {
              animation: adminModalOut 210ms cubic-bezier(0.4, 0, 1, 1) forwards !important;
            }
          `}} />

          <div className="flex flex-wrap items-center gap-3">
            {isAdmin && selectedOrderIds.size > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => openDeleteModal(Array.from(selectedOrderIds))}
                className="h-9 px-3 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar ({selectedOrderIds.size})</span>
              </Button>
            )}
            {/* Filtro Período: día, día específico, semana, mes, año, todos */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">Período:</span>
                <div ref={periodoRef} className="relative inline-block text-left">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPeriodo((prev) => !prev)
                      setOpenMetodo(false)
                    }}
                    className="w-[160px] h-9 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-md text-xs font-medium text-gray-800 dark:text-gray-200 flex items-center justify-between shadow-sm hover:border-pink-500 dark:hover:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all cursor-pointer"
                  >
                    <span className="flex items-center truncate">
                      <Calendar className="w-3.5 h-3.5 mr-1.5 text-gray-500 shrink-0" />
                      <span className="truncate">
                        {periodoOptions.find((o) => o.value === periodoFilter)?.label || "Período"}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-gray-400 shrink-0 transition-transform duration-200 ${
                        openPeriodo ? "rotate-180 text-pink-600" : ""
                      }`}
                    />
                  </button>

                  {/* Menú Desplegable con posición absoluta relativa al botón y animación fluida */}
                  {openPeriodo && (
                    <div className="custom-select-menu w-[180px] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md py-1 overflow-hidden">
                      {periodoOptions.map((opt) => {
                        const isSelected = periodoFilter === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setPeriodoFilter(opt.value)
                              if (opt.value === "fecha" && !selectedDate) {
                                setSelectedDate(getTodayDateStr())
                              }
                              setOpenPeriodo(false)
                            }}
                            className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400 font-semibold"
                                : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/60"
                            }`}
                          >
                            <span>{opt.label}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0 ml-2" />}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Selector de fecha del calendario si se elige "Día específico" */}
              {periodoFilter === "fecha" && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="h-9 px-2.5 py-1 text-xs rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer font-medium"
                    title="Seleccionar día en el calendario"
                  />
                </div>
              )}
            </div>

            {/* Filtro Método de Pago: efectivo, transferencia, tarjeta, todos */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">Método:</span>
              <div ref={metodoRef} className="relative inline-block text-left">
                <button
                  type="button"
                  onClick={() => {
                    setOpenMetodo((prev) => !prev)
                    setOpenPeriodo(false)
                  }}
                  className="w-[155px] h-9 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-md text-xs font-medium text-gray-800 dark:text-gray-200 flex items-center justify-between shadow-sm hover:border-pink-500 dark:hover:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all cursor-pointer"
                >
                  <span className="truncate">
                    {metodoOptions.find((o) => o.value === metodoFilter)?.label || "Método"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-gray-400 shrink-0 transition-transform duration-200 ${
                      openMetodo ? "rotate-180 text-pink-600" : ""
                    }`}
                  />
                </button>

                {/* Menú Desplegable con posición absoluta relativa al botón y animación fluida */}
                {openMetodo && (
                  <div className="custom-select-menu w-[165px] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md py-1 overflow-hidden">
                    {metodoOptions.map((opt) => {
                      const isSelected = metodoFilter === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setMetodoFilter(opt.value)
                            setOpenMetodo(false)
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400 font-semibold"
                              : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/60"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0 ml-2" />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          <div className="rounded-md border dark:border-gray-700 overflow-hidden">
            <Table>
              <TableHeader className="bg-gray-50 dark:bg-gray-800/50">
                <TableRow>
                  {isAdmin && (
                    <TableHead className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Seleccionar todos los registros"
                        className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-pink-600 focus:ring-pink-500 cursor-pointer accent-pink-600"
                      />
                    </TableHead>
                  )}
                  <TableHead>Pedido</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Canal</TableHead>
                  <TableHead>Método</TableHead>
                  <TableHead>Estado Pago</TableHead>
                  <TableHead>Total</TableHead>
                  {metodoFilter === "tarjeta" && (
                    <>
                      <TableHead>Estado WP</TableHead>
                      <TableHead>Auth Code</TableHead>
                      <TableHead>Tarjeta</TableHead>
                      <TableHead className="text-center">Acciones</TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {txFiltered.length > 0 ? (
                  txFiltered.map((order) => {
                    const cat = getMetodoCategoria(order.metodoPago);
                    const presencial = isOrderPresencial(order);
                    const isOrderCancelled = order.estado === "Cancelado" || order.estado === "Pago Rechazado" || order.paymentStatus === "cancelled";
                    const isPaid = isOrderPaid(order);

                    return (
                      <TableRow key={order.id} className="dark:border-gray-700">
                        {isAdmin && (
                          <TableCell className="w-10 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(order.id && selectedOrderIds.has(order.id))}
                              onChange={() => order.id && toggleSelectOrder(order.id)}
                              aria-label={`Seleccionar pedido ${order.orderNumber}`}
                              className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-pink-600 focus:ring-pink-500 cursor-pointer accent-pink-600"
                            />
                          </TableCell>
                        )}
                        {/* Pedido */}
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                              <span>{order.orderNumber}</span>
                              <Badge 
                                variant="outline" 
                                className={
                                  order.paymentStatus === "refunded" ? "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 text-[10px] font-normal px-1.5 py-0" :
                                  order.estado === "Entregado" ? "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 text-[10px] font-normal px-1.5 py-0" :
                                  order.estado === "Cancelado" || order.estado === "Pago Rechazado" ? "bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-400 text-[10px] font-normal px-1.5 py-0" :
                                  "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-300 text-[10px] font-normal px-1.5 py-0"
                                }
                              >
                                {order.paymentStatus === "refunded" ? "Reembolsado" : order.estado}
                              </Badge>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleAbrirComanda(order)}
                              title="Ver comanda / Imprimir"
                              className="h-7 w-7 text-gray-500 hover:text-black dark:text-gray-400 dark:hover:text-white p-0 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0"
                            >
                              <Printer className="w-4 h-4" />
                            </Button>
                            {isAdmin && order.id && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => openDeleteModal([order.id!])}
                                title="Eliminar registro definitivamente"
                                className="h-7 w-7 text-gray-400 hover:text-red-600 dark:text-gray-500 dark:hover:text-red-400 p-0 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>

                        {/* Fecha */}
                        <TableCell className="text-xs text-gray-600 dark:text-gray-300">
                          {formatOrderDate(order)}
                        </TableCell>

                        {/* Canal (Web vs Presencial) */}
                        <TableCell>
                          <Badge 
                            variant="outline" 
                            className={
                              presencial
                                ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 text-[11px] font-medium px-2 py-0.5"
                                : "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 text-[11px] font-medium px-2 py-0.5"
                            }
                          >
                            {presencial ? (
                              <span className="flex items-center gap-1">
                                <Store className="w-3 h-3" /> Presencial
                              </span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <Globe className="w-3 h-3" /> Web
                              </span>
                            )}
                          </Badge>
                        </TableCell>

                        {/* Método */}
                        <TableCell>
                          {Array.isArray(order.pagosCombinados) && order.pagosCombinados.length > 0 ? (
                            <div className="flex flex-col gap-0.5 text-xs font-medium">
                              {order.pagosCombinados.map((pago, idx) => {
                                const pagoCat = getMetodoCategoria(pago.metodo);
                                return (
                                  <span key={`${pago.metodo}-${idx}`} className="flex items-center gap-1.5">
                                    {pagoCat === "tarjeta" ? (
                                      <CreditCard className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                    ) : pagoCat === "efectivo" ? (
                                      <Banknote className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                    ) : (
                                      <Building className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                                    )}
                                    <span>
                                      {pago.metodo}: ${(Number(pago.monto) || 0).toLocaleString("es-CL")}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="flex items-center gap-1.5 text-xs font-medium">
                              {cat === "tarjeta" ? (
                                <CreditCard className="w-4 h-4 text-blue-500 shrink-0" />
                              ) : cat === "efectivo" ? (
                                <Banknote className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : cat === "transferencia" ? (
                                <Building className="w-4 h-4 text-purple-500 shrink-0" />
                              ) : (
                                <CreditCard className="w-4 h-4 text-gray-500 shrink-0" />
                              )}
                              <span>{order.metodoPago || "Sin método"}</span>
                            </span>
                          )}
                        </TableCell>

                        {/* Estado Pago */}
                        <TableCell>
                          <Badge 
                            variant="outline" 
                            className={
                              isOrderCancelled ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 border-red-200" :
                              order.paymentStatus === "refunded" ? "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 border-purple-200" :
                              isPaid ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-green-200" :
                              order.paymentStatus === "failed" ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 border-red-200" :
                              "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border-yellow-200"
                            }
                          >
                            {isOrderCancelled ? "Cancelado" : 
                             order.paymentStatus === "refunded" ? "Reembolsado" : 
                             isPaid ? "Pagado" : 
                             order.paymentStatus === "failed" ? "Fallido" : 
                             "Pendiente"}
                          </Badge>
                        </TableCell>

                        {/* Total */}
                        <TableCell className={`font-semibold text-gray-900 dark:text-white transition-all duration-300 ${mostrarMontos ? "filter-none select-auto opacity-100" : "blur-sm select-none opacity-40"}`}>
                          <div>${Number(order.total || 0).toLocaleString('es-CL')}</div>
                          {(() => {
                            const dFee = getOrderDeliveryFee(order);
                            if (dFee > 0) {
                              return (
                                <div className="text-[10px] text-amber-600 dark:text-amber-400 font-normal">
                                  Delivery: ${dFee.toLocaleString('es-CL')}
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </TableCell>

                        {/* Columnas extras si se filtra por tarjeta */}
                        {metodoFilter === "tarjeta" && (
                          <>
                            <TableCell>
                              <Badge variant="outline" className={
                                order.webpay?.status === "approved" ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" :
                                order.webpay?.status === "rejected" ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" :
                                "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300"
                              }>
                                {order.webpay?.status === "approved" ? "Aprobado" : order.webpay?.status === "rejected" ? "Rechazado" : "Pendiente"}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-gray-500">
                              {order.webpay?.authorizationCode || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {order.webpay?.cardDetail?.card_number ? `**** ${order.webpay?.cardDetail?.card_number}` : "-"}
                            </TableCell>
                            <TableCell className="text-center">
                              {!isOrderPresencial(order) && order.paymentStatus === "paid" && order.webpay?.token && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleRefund(order.id)}
                                  disabled={refunding === order.id}
                                  className="h-7 text-xs px-2"
                                >
                                  {refunding === order.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <RefreshCcw className="w-3 h-3 mr-1" />}
                                  Reembolsar
                                </Button>
                              )}
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={(metodoFilter === "tarjeta" ? 10 : 6) + (isAdmin ? 1 : 0)} className="h-24 text-center text-gray-500 dark:text-gray-400">
                      No hay transacciones registradas para los filtros seleccionados.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Modal de Comanda para Reimpresión */}
      <ComandaModal
        open={comandaModalOpen}
        onOpenChange={setComandaModalOpen}
        pedido={pedidoParaComanda}
      />

      {/* Modal de confirmación de contraseña del Administrador (centrada, minimalista, con desenfoque y animación !important) */}
      {isAdmin && passwordModalState !== "closed" && (
        <div
          className={`fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/55 ${
            passwordModalState === "closing"
              ? "admin-pw-backdrop-closing"
              : "admin-pw-backdrop-open"
          }`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isDeletingOrders) {
              closeDeleteModal()
            }
          }}
        >
          <form
            onSubmit={handleConfirmDelete}
            className={`w-full max-w-[340px] bg-white dark:bg-zinc-900/95 border border-gray-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-7 shadow-2xl flex flex-col items-center text-center gap-4 ${
              passwordModalState === "closing"
                ? "admin-pw-card-closing"
                : "admin-pw-card-open"
            }`}
          >
            <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">
              Acceso Administrador
            </h2>

            <input
              ref={passwordInputRef}
              type="password"
              value={adminPassword}
              onChange={(e) => {
                setAdminPassword(e.target.value)
                if (passwordError) setPasswordError(null)
              }}
              disabled={isDeletingOrders}
              autoFocus
              autoComplete="current-password"
              placeholder="••••••••"
              aria-label="Contraseña de administrador"
              className="w-full h-11 px-4 text-center text-sm rounded-xl bg-gray-50 dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-pink-500 transition-all disabled:opacity-60"
            />

            {passwordError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {passwordError}
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  )
}