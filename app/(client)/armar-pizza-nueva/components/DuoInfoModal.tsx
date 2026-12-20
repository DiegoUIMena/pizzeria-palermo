'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

interface DuoInfoModalProps {
  open: boolean;
  halfNumber: 1 | 2 | null;
  onClose: () => void;
}

export function DuoInfoModal({ open, halfNumber, onClose }: DuoInfoModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !halfNumber || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
    >
      {/* Backdrop estilo SearchModal cubriendo todo el viewport */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[4px] transition-opacity"
        onClick={onClose}
      />

      {/* Modal Card estilo SearchModal */}
      <div
        className="relative bg-white rounded-xl shadow-2xl border border-gray-100 w-[92%] max-w-md z-[10000] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-3.5 border-b border-gray-100 flex items-center justify-between">
          <h2
            id="duo-info-modal-title"
            className="text-lg font-bold text-gray-800"
          >
            Información
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 opacity-70 hover:opacity-100 hover:bg-gray-100 active:scale-95 transition-all"
            aria-label="Cerrar aviso"
          >
            <X className="h-5 w-5 text-gray-500 hover:text-gray-700" />
          </button>
        </div>

        {/* Contenido: pictograma a la izquierda, mensaje a la derecha */}
        <div className="px-6 py-5 flex items-start gap-4">
          <div className="shrink-0 w-12 h-12 rounded-full bg-pink-50 border border-pink-100 flex items-center justify-center">
            <Info className="w-6 h-6 text-pink-600" />
          </div>
          <div className="flex-1 text-sm text-gray-700 leading-relaxed">
            <p>
              Falta seleccionar una variedad de pizza. Si solo quieres incluir
              ingredientes adicionales en la <strong>Mitad {halfNumber}</strong>{' '}
              debes elegir la opción de punto de partida{' '}
              <strong>&ldquo;Personalizada&rdquo;</strong>.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 pb-5 pt-1 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 active:scale-[0.98] text-white text-sm font-semibold shadow-sm transition-all"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
