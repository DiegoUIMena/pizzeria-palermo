"use client";

interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  pizzaType: 'normal' | 'duo' | null;
  baseType?: 'menu' | 'custom' | null;
  onStepClick?: (step: number) => void;
}

export function StepIndicator({ currentStep, totalSteps, pizzaType, baseType, onStepClick }: StepIndicatorProps) {
  const getStepLabels = () => {
    if (pizzaType === 'duo') {
      return ['Tipo de Pizza', 'Tamaño', 'Mitad 1', 'Mitad 2', 'Personalizar'];
    }
    if (baseType === 'custom') {
      return ['Tipo', 'Base', 'Tamaño', 'Ingredientes', 'Personalizar'];
    }
    return ['Tipo', 'Base', 'Variedad', 'Tamaño', 'Ingredientes', 'Personalizar'];
  };

  const labels = getStepLabels();
  const currentLabel = labels[currentStep - 1] || '';

  return (
    <div className="w-full">
      {/* Indicador textual del paso actual en móvil */}
      <div className="flex items-center justify-between mb-2.5 md:hidden">
        <span className="text-xs font-bold uppercase tracking-wider text-pink-600">
          Paso {currentStep} de {totalSteps}
        </span>
        <span className="text-sm font-bold text-gray-800">
          {currentLabel}
        </span>
      </div>

      {/* Progress bar */}
      <div className="relative mb-5 md:mb-6">
        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-pink-500 to-red-500 transition-all duration-500 ease-out"
            style={{ width: `${(currentStep / totalSteps) * 100}%` }}
          />
        </div>
      </div>

      {/* Step numbers */}
      <div className="flex justify-between items-center">
        {Array.from({ length: totalSteps }).map((_, index) => {
          const stepNumber = index + 1;
          const isActive = stepNumber === currentStep;
          const isCompleted = stepNumber < currentStep;
          const canJump = isCompleted && Boolean(onStepClick);

          return (
            <div key={stepNumber} className="flex flex-col items-center flex-1">
              {canJump ? (
                <button
                  type="button"
                  onClick={() => onStepClick?.(stepNumber)}
                  title={`Volver a: ${labels[index]}`}
                  aria-label={`Volver al paso ${stepNumber}: ${labels[index]}`}
                  className="w-9 h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all duration-300 bg-green-500 hover:bg-green-600 hover:scale-105 text-white cursor-pointer focus:outline-none"
                >
                  ✓
                </button>
              ) : (
                <div
                  className={`
                    w-9 h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center font-bold text-sm
                    transition-all duration-300
                    ${isActive ? 'bg-pink-500 text-white scale-110 ring-4 ring-pink-200' : ''}
                    ${isCompleted ? 'bg-green-500 text-white' : ''}
                    ${!isActive && !isCompleted ? 'bg-gray-200 text-gray-500' : ''}
                  `}
                >
                  {isCompleted ? '✓' : stepNumber}
                </div>
              )}
              <span className={`
                mt-2 text-xs font-medium text-center hidden md:block
                ${isActive ? 'text-pink-600 font-semibold' : 'text-gray-500'}
              `}>
                {labels[index]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
