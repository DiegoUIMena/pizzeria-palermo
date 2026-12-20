"use client";

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface CashStandbyOrder {
  documentId: string;
  orderNumber: string;
  total: number;
  repartidor?: string;
  repartidorIniciales?: string;
  cliente?: string;
  pendingAt?: string;
  orderDate?: string;
}

function getDriverInitials(name?: string): string {
  if (!name) return "";
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return parts
    .slice(0, 3)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function formatOrderDate(dateStr?: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface DeliveryCashStandbyDockProps {
  orders: CashStandbyOrder[];
  onConfirmCashDelivered: (documentId: string) => Promise<void>;
}

const POSITION_STORAGE_KEY = "palermo_cash_standby_dock_pos";

export const DeliveryCashStandbyDock = React.memo(function DeliveryCashStandbyDock({
  orders,
  onConfirmCashDelivered,
}: DeliveryCashStandbyDockProps) {
  const [mounted, setMounted] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<CashStandbyOrder | null>(null);
  const [confirmingIds, setConfirmingIds] = useState<Record<string, "piggy" | "exiting">>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [animatingOrders, setAnimatingOrders] = useState<Record<string, CashStandbyOrder>>({});

  // Posición arrastrable del dock (anclada al borde izquierdo o derecho según dónde se suelte)
  const [position, setPosition] = useState<{
    anchor: "left" | "right";
    offsetX: number;
    y: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dockRef = useRef<HTMLDivElement | null>(null);
  const latestPosRef = useRef<{
    anchor: "left" | "right";
    offsetX: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(POSITION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          (parsed?.anchor === "left" || parsed?.anchor === "right") &&
          typeof parsed?.offsetX === "number" &&
          typeof parsed?.y === "number"
        ) {
          const restored = {
            anchor: parsed.anchor as "left" | "right",
            offsetX: Math.max(8, parsed.offsetX),
            y: Math.max(8, parsed.y),
          };
          latestPosRef.current = restored;
          setPosition(restored);
        }
      }
    } catch {
      // Ignorar errores de localStorage
    }
  }, []);

  const visibleOrders: CashStandbyOrder[] = [
    ...orders,
    ...Object.values(animatingOrders).filter(
      (animOrder) => !orders.some((o) => o.documentId === animOrder.documentId)
    ),
  ];

  if (!mounted || visibleOrders.length === 0) return null;

  const startDragOrClick = (
    e: React.PointerEvent<HTMLButtonElement>,
    order: CashStandbyOrder,
    disabled: boolean
  ) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const dockEl = dockRef.current;
    if (!dockEl) return;

    e.preventDefault();

    const rect = dockEl.getBoundingClientRect();
    const dockWidth = dockEl.offsetWidth || 80;
    const dockHeight = dockEl.offsetHeight || 80;
    const scaleX = rect.width > 0 ? rect.width / dockWidth : 1;
    const scaleY = rect.height > 0 ? rect.height / dockHeight : 1;
    const startLeft = rect.left / scaleX;
    const startTop = rect.top / scaleY;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    const handleWindowMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / scaleX;
      const dy = (moveEvent.clientY - startY) / scaleY;

      if (!moved && Math.hypot(dx, dy) > 6) {
        moved = true;
        setIsDragging(true);
      }

      if (moved) {
        const viewportW = document.documentElement.clientWidth / scaleX;
        const viewportH = document.documentElement.clientHeight / scaleY;
        const maxX = Math.max(8, viewportW - dockWidth - 8);
        const maxY = Math.max(8, viewportH - dockHeight - 8);

        const clampedLeft = Math.min(Math.max(8, startLeft + dx), maxX);
        const clampedTop = Math.min(Math.max(8, startTop + dy), maxY);
        const isRightHalf = clampedLeft + dockWidth / 2 > viewportW / 2;

        const nextPos = isRightHalf
          ? {
              anchor: "right" as const,
              offsetX: Math.max(8, viewportW - (clampedLeft + dockWidth)),
              y: clampedTop,
            }
          : {
              anchor: "left" as const,
              offsetX: clampedLeft,
              y: clampedTop,
            };
        latestPosRef.current = nextPos;
        setPosition(nextPos);
      }
    };

    const handleWindowUp = () => {
      window.removeEventListener("pointermove", handleWindowMove);
      window.removeEventListener("pointerup", handleWindowUp);
      window.removeEventListener("pointercancel", handleWindowUp);

      if (moved) {
        setIsDragging(false);
        if (latestPosRef.current) {
          try {
            localStorage.setItem(
              POSITION_STORAGE_KEY,
              JSON.stringify(latestPosRef.current)
            );
          } catch {
            // Ignorar errores de localStorage
          }
        }
      } else if (!disabled) {
        // Fue un clic limpio sin arrastre -> abrir modal de confirmación
        setSelectedOrder(order);
      }
    };

    window.addEventListener("pointermove", handleWindowMove);
    window.addEventListener("pointerup", handleWindowUp);
    window.addEventListener("pointercancel", handleWindowUp);
  };

  const handleConfirmYes = async () => {
    if (!selectedOrder || isSubmitting) return;

    const target = selectedOrder;
    setIsSubmitting(true);
    setSelectedOrder(null);

    setAnimatingOrders((prev) => ({ ...prev, [target.documentId]: target }));
    setConfirmingIds((prev) => ({ ...prev, [target.documentId]: "piggy" }));

    // Reproducir sonido de moneda sincronizado con la animación del chanchito
    try {
      const coinAudio = new Audio("/sounds/coin.mp3");
      coinAudio.play().catch(() => {});
    } catch {
      // Ignorar si el navegador bloquea la reproducción de audio
    }

    try {
      await onConfirmCashDelivered(target.documentId);

      // Mostrar el ícono animado piggy.webp durante 1.8s
      await new Promise((resolve) => setTimeout(resolve, 1800));

      // Transición de salida suave
      setConfirmingIds((prev) => ({ ...prev, [target.documentId]: "exiting" }));
      await new Promise((resolve) => setTimeout(resolve, 400));
    } catch (error) {
      console.error("Error al confirmar entrega de dinero:", error);
    } finally {
      setConfirmingIds((prev) => {
        const next = { ...prev };
        delete next[target.documentId];
        return next;
      });
      setAnimatingOrders((prev) => {
        const next = { ...prev };
        delete next[target.documentId];
        return next;
      });
      setIsSubmitting(false);
    }
  };

  const dockStyle: React.CSSProperties = position
    ? position.anchor === "right"
      ? { right: `${position.offsetX}px`, top: `${position.y}px` }
      : { left: `${position.offsetX}px`, top: `${position.y}px` }
    : { right: "20px", top: "50%", transform: "translateY(-50%)" };

  const dockContent = (
    <div
      ref={dockRef}
      style={dockStyle}
      aria-label="Pedidos delivery en efectivo pendientes de rendición"
      className={`fixed z-50 w-20 flex flex-col items-center gap-4 overflow-visible touch-none select-none ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      }`}
    >
      {visibleOrders.map((order) => {
        const animState = confirmingIds[order.documentId];
        const isPiggy = animState === "piggy";
        const isExiting = animState === "exiting";
        const isDisabled = Boolean(animState);

        return (
          <div key={order.documentId} className="relative flex items-center justify-center">
            {/* Pulso estable alrededor del círculo completo (y saturación final en piggy) */}
            {!isExiting && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 rounded-full animate-ping ${
                  isPiggy
                    ? "bg-pink-500/80 [animation-duration:1.1s]"
                    : "bg-pink-500/45 [animation-duration:2s]"
                }`}
              />
            )}

            <button
              type="button"
              disabled={isDisabled}
              onPointerDown={(e) => startDragOrClick(e, order, isDisabled)}
              title={`Pedido #${order.orderNumber} - $${order.total.toLocaleString("es-CL")}${order.repartidor ? ` - Repartidor: ${order.repartidor}` : ""} (Clic para confirmar / Arrastra para mover)`}
              className={`
                relative z-10 w-20 h-20 rounded-full flex flex-col items-center justify-center
                shadow-xl transition-transform duration-200 select-none touch-none
                ${isDragging ? "cursor-grabbing" : "cursor-pointer"}
                ${
                  isExiting
                    ? "opacity-0 scale-50 pointer-events-none transition-all duration-300 bg-black border-4 border-pink-500"
                    : isPiggy
                    ? "bg-black border-4 border-pink-500 scale-110 ring-4 ring-pink-500/70 shadow-2xl shadow-pink-500/60"
                    : "bg-gradient-to-br from-pink-500 to-pink-600 border-4 border-pink-200 hover:scale-105 hover:shadow-pink-500/50 ring-2 ring-pink-400/40"
                }
              `}
            >
              {isPiggy || isExiting ? (
                <img
                  src="/iconos/piggy.webp"
                  alt="Dinero recibido"
                  className="w-16 h-16 object-contain drop-shadow-md pointer-events-none"
                  draggable={false}
                />
              ) : (
                <>
                  <span className="text-2xl font-black text-white leading-none drop-shadow-sm pointer-events-none">
                    {order.orderNumber}
                  </span>
                  <span className="text-[11px] font-bold text-pink-100 leading-none mt-1 pointer-events-none">
                    ${order.total.toLocaleString("es-CL")}
                  </span>
                </>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      {createPortal(dockContent, document.body)}

      {/* Modal de confirmación de entrega de dinero */}
      <Dialog
        open={Boolean(selectedOrder)}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setSelectedOrder(null);
        }}
      >
        <DialogContent className="sm:max-w-md bg-gray-900 border-gray-700 text-white">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-center text-pink-400">
              ¿Dinero entregado?
            </DialogTitle>
            <DialogDescription className="text-center text-gray-300 pt-2">
              {selectedOrder && (
                <span className="block space-y-2">
                  <span className="block text-base font-semibold text-white">
                    Pedido #{selectedOrder.orderNumber}
                  </span>
                  <span className="block text-lg font-extrabold text-emerald-400">
                    ${selectedOrder.total.toLocaleString("es-CL")}
                  </span>
                  {(selectedOrder.repartidorIniciales || selectedOrder.repartidor) && (
                    <span className="flex items-center justify-center gap-2 text-xs text-gray-300 pt-1">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-pink-600/30 border border-pink-400/60 text-pink-200 font-extrabold text-xs tracking-wider">
                        {selectedOrder.repartidorIniciales || getDriverInitials(selectedOrder.repartidor)}
                      </span>
                      <span>
                        Repartidor:{" "}
                        <strong className="text-white">
                          {selectedOrder.repartidor || selectedOrder.repartidorIniciales}
                        </strong>
                      </span>
                    </span>
                  )}
                  {selectedOrder.orderDate && (
                    <span className="block text-xs text-gray-400">
                      Fecha del pedido:{" "}
                      <strong className="text-gray-200">
                        {formatOrderDate(selectedOrder.orderDate)}
                      </strong>
                    </span>
                  )}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-row justify-center gap-3 sm:justify-center pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedOrder(null)}
              disabled={isSubmitting}
              className="flex-1 bg-gray-800 border-gray-600 text-gray-200 hover:bg-gray-700 hover:text-white"
            >
              No
            </Button>
            <Button
              type="button"
              onClick={handleConfirmYes}
              disabled={isSubmitting}
              className="flex-1 bg-pink-600 hover:bg-pink-500 text-white font-bold"
            >
              Sí
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
});
