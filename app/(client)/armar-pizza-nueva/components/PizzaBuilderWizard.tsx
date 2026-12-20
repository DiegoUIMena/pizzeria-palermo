"use client";

import { useState } from 'react';
import { useCart } from '@/app/context/CartContext';
import { useRouter } from 'next/navigation';
import { usePizzaBuilderData } from '../hooks/usePizzaBuilderData';
import { StepIndicator } from './StepIndicator';
import { OrderSummary } from './OrderSummary';
import { Step1TypeSelector } from './steps/Step1TypeSelector';
import { Step2BaseSelector } from './steps/Step2BaseSelector';
import { Step3MenuSelector } from './steps/Step3MenuSelector';
import { Step4SizeSelector } from './steps/Step4SizeSelector';
import { Step5IngredientsSelector } from './steps/Step5IngredientsSelector';
import { Step6CustomizationOptions } from './steps/Step6CustomizationOptions';
import { DuoBuilder } from './steps/DuoBuilder';
import { DuoInfoModal } from './DuoInfoModal';

// Mapeo de nombres de pizzas a archivos de imagen
const imageMap: Record<string, string> = {
  'chilena': 'chilena',
  'bariloche': 'bariloche',
  'buenos aires': 'buenos aires',
  'cuyana': 'cuyana',
  '4 estaciones': '4 estaciones',
  'sevillana': 'sevillana',
  'amalfitana': 'amalfitana',
  'del pibe': 'del-pibe.jpg',
  'napolitana': 'napolitana',
  'palermo': 'palermo',
  'capresse': 'capresse',
  'margarita': 'margarita',
  'hawaiana': 'hawaiana',
  'vegetariana': 'vegetariana',
  'porteña': 'porteña',
  'fugazzeta': 'fugazzeta',
  'calabresa': 'calabresa',
  'pepperoni': 'pepperoni',
  'champiñones': 'champiñones',
  'cuatro quesos': 'cuatro-quesos',
  'española': 'española',
  'francesa': 'francesa',
  'italiana': 'italiana',
  'mexicana': 'mexicana',
  'rúcula': 'rucula',
  'atún': 'atun',
  'mariscos': 'mariscos',
  'anchoas': 'anchoas',
  'salmón': 'salmon'
}

// Función auxiliar para obtener la ruta de la imagen correcta
function getPizzaImagePath(imagePath?: string, pizzaName?: string): string {
  // Si ya hay una URL válida de Firebase Storage, usarla directamente
  if (imagePath && imagePath.includes('firebasestorage.googleapis.com')) {
    return imagePath
  }
  
  // Si la imagen no es un placeholder y parece una ruta válida, usarla
  if (imagePath && 
      imagePath !== '/placeholder.svg' && 
      !imagePath.includes('placeholder') &&
      imagePath.startsWith('/')) {
    return imagePath
  }
  
  // Si es un placeholder o no tiene imagen, buscar por nombre de pizza
  if (pizzaName) {
    const cleanName = pizzaName.toLowerCase().trim()
    const mappedName = imageMap[cleanName] || cleanName
    const imagePath = `/pizzas/${encodeURIComponent(mappedName + '.jpg')}`
    return imagePath
  }
  
  // Último recurso: usar fondo genérico
  return "/pizzas/palermo.jpg"
}

// Función auxiliar para obtener la ruta de la imagen de bebida/extra correcta
function getExtraImagePath(itemName: string, imagePath?: string): string {
  const lowerName = (itemName || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  let bebidaFileName = ''
  
  if (lowerName.includes('lipton') && lowerName.includes('botella')) bebidaFileName = 'lipton_botella.jpg'
  else if (lowerName.includes('lipton') && lowerName.includes('lata')) bebidaFileName = 'lipton_lata.jpg'
  else if (lowerName.includes('coca') && (lowerName.includes('1.5') || lowerName.includes('1,5') || lowerName.includes('litro') || lowerName.includes('botella')) && lowerName.includes('zero')) bebidaFileName = 'coca_cola_1.5_litro_zero.jpg'
  else if (lowerName.includes('coca') && (lowerName.includes('1.5') || lowerName.includes('1,5') || lowerName.includes('litro') || lowerName.includes('botella'))) bebidaFileName = 'coca_cola_1.5_litro.jpg'
  else if (lowerName.includes('coca') && (lowerName.includes('lata') || lowerName.includes('350')) && lowerName.includes('zero')) bebidaFileName = 'coca_cola_lata_zero.jpg'
  else if (lowerName.includes('coca') && (lowerName.includes('lata') || lowerName.includes('350'))) bebidaFileName = 'coca_cola_lata.jpg'
  
  if (bebidaFileName) {
    const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.firebasestorage.app'
    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/bebidas%2F${encodeURIComponent(bebidaFileName)}?alt=media`
  }

  let acompFileName = ''
  if (lowerName.includes('canela') || lowerName.includes('rollito')) acompFileName = 'canela.jpg'
  else if (lowerName.includes('gauchitos x24')) acompFileName = 'Gauchitosx24.webp'
  else if (lowerName.includes('gauchito')) acompFileName = 'gauchitos.jpg'
  else if (lowerName.includes('salsa') && lowerName.includes('bbq')) acompFileName = 'salsa_bbq.jpg'
  else if (lowerName.includes('salsa') && lowerName.includes('chimichurri')) acompFileName = 'salsa_chimichurri.jpg'
  else if (lowerName.includes('salsa') && lowerName.includes('ajo')) acompFileName = 'salsa_de_ajo.jpg'
  else if (lowerName.includes('salsa') && lowerName.includes('pesto')) acompFileName = 'salsa_pesto.jpg'

  if (acompFileName) {
    const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'pizzeria-palermo-17f6d.firebasestorage.app'
    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/acompa%C3%B1amientos%2F${encodeURIComponent(acompFileName)}?alt=media`
  }

  if (!imagePath) return "/placeholder.svg?height=200&width=200"
  if (imagePath.startsWith('http')) return imagePath
  if (!imagePath.startsWith('/')) return `/pizzas/${encodeURIComponent(imagePath)}`
  
  const parts = imagePath.split('/')
  const fileName = parts.pop() || ''
  return [...parts, encodeURIComponent(fileName)].join('/')
}

export interface PizzaConfig {
  type: 'normal' | 'duo' | null;
  baseType: 'menu' | 'custom' | null;
  variety: string | null;
  size: 'mediana' | 'familiar' | null;
  simpleIngredients: string[];
  premiumIngredients: string[];
  customizations: {
    sinOregano: boolean;
    sinQueso: boolean;
    sinSalsaTomate: boolean;
  };
  // Extras adicionales
  extrasSeleccionados?: {
    salsas: string[];
    bebidas: string[];
    otros: string[];
  };
  // Para pizza DUO
  half1?: {
    baseType: 'menu' | 'custom';
    variety: string | null;
    simpleIngredients: string[];
    premiumIngredients: string[];
    sinOregano?: boolean;
    sinQueso?: boolean;
    sinSalsaTomate?: boolean;
  };
  half2?: {
    baseType: 'menu' | 'custom';
    variety: string | null;
    simpleIngredients: string[];
    premiumIngredients: string[];
    sinOregano?: boolean;
    sinQueso?: boolean;
    sinSalsaTomate?: boolean;
  };
}

export function PizzaBuilderWizard() {
  const { addItem } = useCart();
  const router = useRouter();
  const { getPreciosSegunTamano, getIngredientPrice, pizzasParaNormal, pizzasParaDuo, salsas, bebidas, otrosExtras } = usePizzaBuilderData();
  
  const [currentStep, setCurrentStep] = useState(1);
  const [config, setConfig] = useState<PizzaConfig>({
    type: null,
    baseType: null,
    variety: null,
    size: null,
    simpleIngredients: [],
    premiumIngredients: [],
    customizations: {
      sinOregano: false,
      sinQueso: false,
      sinSalsaTomate: false,
    },
    extrasSeleccionados: {
      salsas: [],
      bebidas: [],
      otros: [],
    },
  });

  const isNormalCustom = config.type === 'normal' && config.baseType === 'custom';
  const totalSteps = config.type === 'duo' ? 5 : isNormalCustom ? 5 : 6;

  const scrollToTopSmooth = () => {
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  };

  const handleNext = () => {
    setCurrentStep((prev) => (prev < totalSteps ? prev + 1 : prev));
    scrollToTopSmooth();
  };

  const handleBack = () => {
    setCurrentStep((prev) => (prev > 1 ? prev - 1 : prev));
    scrollToTopSmooth();
  };

  const updateConfig = (updates: Partial<PizzaConfig>) => {
    setConfig((prev) => ({
      ...prev,
      ...updates,
      // Preservar customizations y extrasSeleccionados si no se actualizan
      customizations: updates.customizations || prev.customizations,
      extrasSeleccionados: updates.extrasSeleccionados || prev.extrasSeleccionados,
    }));
  };

  // Al cambiar entre Pizza Normal y Pizza DUO, limpiar campos residuales del flujo anterior
  const handleSelectPizzaType = (type: 'normal' | 'duo') => {
    if (type !== config.type) {
      updateConfig({
        type,
        baseType: null,
        variety: null,
        size: null,
        simpleIngredients: [],
        premiumIngredients: [],
        half1: undefined,
        half2: undefined,
      });
    } else {
      updateConfig({ type });
    }
    handleNext();
  };

  const handleJumpToStep = (step: number) => {
    if (step >= 1 && step < currentStep) {
      setCurrentStep(step);
      scrollToTopSmooth();
    }
  };

  const [missingVarietyHalf, setMissingVarietyHalf] = useState<1 | 2 | null>(null);

  // Función para agregar Pizza DUO al carrito (disponible en el resumen en Step 4)
  const handleAddDuoToCart = () => {
    if (config.half1?.baseType === 'menu' && !config.half1?.variety) {
      setMissingVarietyHalf(1);
      return;
    }
    if (config.half2?.baseType === 'menu' && !config.half2?.variety) {
      setMissingVarietyHalf(2);
      return;
    }

    try {
      const tamano = (config.size || 'mediana') as 'mediana' | 'familiar';
      const precios = getPreciosSegunTamano(tamano);
      const normalizeName = (val: string) =>
        String(val || '')
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ');

      const calculateHalfPrice = (half: any) => {
        if (!half) return 0;
        let halfTotal = 0;
        if (half.baseType === 'custom') {
          halfTotal = precios.baseCustom;
        } else if (half.variety) {
          const targetName = normalizeName(half.variety);
          const pizzaEncontrada = pizzasParaDuo.find((p) => normalizeName(p.nombre) === targetName);
          if (pizzaEncontrada) {
            halfTotal = tamano === 'mediana' ? pizzaEncontrada.precioMediana : pizzaEncontrada.precio;
          } else {
            halfTotal = precios.baseMenu;
          }
        }
        (half.simpleIngredients || []).forEach((ing: string) => {
          halfTotal += getIngredientPrice(ing, tamano, false);
        });
        (half.premiumIngredients || []).forEach((ing: string) => {
          halfTotal += getIngredientPrice(ing, tamano, true);
        });
        return halfTotal;
      };

      const price = Math.max(calculateHalfPrice(config.half1), calculateHalfPrice(config.half2));
      const mitad1Name = config.half1?.variety || 'Personalizada';
      const mitad2Name = config.half2?.variety || 'Personalizada';
      const name = `Pizza DUO: ${mitad1Name} / ${mitad2Name}`;

      const allSimpleIngredients = [
        ...(config.half1?.simpleIngredients || []),
        ...(config.half2?.simpleIngredients || []),
      ];
      const allPremiumIngredients = [
        ...(config.half1?.premiumIngredients || []),
        ...(config.half2?.premiumIngredients || []),
      ];

      const duoImage = (() => {
        if (config.half1?.baseType === 'menu' && config.half1?.variety) {
          const pizza1 = pizzasParaDuo.find((p) => p.nombre === config.half1?.variety);
          if (pizza1) return getPizzaImagePath(pizza1.imagen, pizza1.nombre);
        }
        if (config.half2?.baseType === 'menu' && config.half2?.variety) {
          const pizza2 = pizzasParaDuo.find((p) => p.nombre === config.half2?.variety);
          if (pizza2) return getPizzaImagePath(pizza2.imagen, pizza2.nombre);
        }
        return '/pizzas/palermo.jpg';
      })();

      const hasHalfSpecialAdjustments = Boolean(
        config.half1?.sinOregano ||
        config.half1?.sinQueso ||
        config.half1?.sinSalsaTomate ||
        config.half2?.sinOregano ||
        config.half2?.sinQueso ||
        config.half2?.sinSalsaTomate
      );

      const duoPizzaType: 'duo' = 'duo';
      addItem({
        id: `pizza-duo-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name,
        price,
        image: duoImage,
        quantity: 1,
        size: tamano,
        pizzaType: duoPizzaType,
        pizza1: mitad1Name,
        pizza2: mitad2Name,
        half1: config.half1,
        half2: config.half2,
        ingredients: allSimpleIngredients,
        premiumIngredients: allPremiumIngredients,
        extraSimple: [],
        extraPremium: [],
        sinOregano: hasHalfSpecialAdjustments ? false : config.customizations.sinOregano,
        sinQueso: hasHalfSpecialAdjustments ? false : config.customizations.sinQueso,
        sinSalsaTomate: hasHalfSpecialAdjustments ? false : config.customizations.sinSalsaTomate,
      });

      const countById = (ids?: string[]) => {
        const map = new Map<string, number>();
        (ids || []).forEach((id) => map.set(id, (map.get(id) || 0) + 1));
        return Array.from(map.entries());
      };

      // Agregar salsas seleccionadas al carrito
      countById(config.extrasSeleccionados?.salsas).forEach(([salsaId, quantity]) => {
        const salsa = salsas.find(s => s.id === salsaId);
        if (salsa) {
          addItem({
            id: `salsa-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: salsa.nombre,
            price: salsa.precio,
            image: getExtraImagePath(salsa.nombre, salsa.imagen),
            quantity,
          });
        }
      });

      // Agregar bebidas seleccionadas al carrito
      countById(config.extrasSeleccionados?.bebidas).forEach(([bebidaId, quantity]) => {
        let bebida = bebidas.find(b => b.id === bebidaId);
        let displayName: string | null = null;
        if (!bebida) {
          const m = String(bebidaId).match(/^(.*)-(familiar|mediana)$/);
          if (m) {
            const baseId = m[1];
            const variant = m[2];
            bebida = bebidas.find(b => b.id === baseId);
            if (bebida) {
              displayName = variant === 'familiar' ? `${bebida.nombre} Tradicional` : `${bebida.nombre} Zero`;
            }
          }
        }
        if (bebida) {
          addItem({
            id: `bebida-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: displayName || bebida.nombre,
            price: bebida.precio,
            image: getExtraImagePath(displayName || bebida.nombre, bebida.imagen),
            quantity,
          });
        }
      });

      // Agregar otros acompañamientos seleccionados al carrito
      countById(config.extrasSeleccionados?.otros).forEach(([extraId, quantity]) => {
        const extra = otrosExtras.find(e => e.id === extraId);
        if (extra) {
          addItem({
            id: `extra-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: extra.nombre,
            price: extra.precio,
            image: getExtraImagePath(extra.nombre, extra.imagen),
            quantity,
          });
        }
      });

      window.dispatchEvent(new Event('openCart'));
    } catch (error) {
      console.error('Error al agregar Pizza DUO al carrito:', error);
      alert('Hubo un error al agregar la pizza al carrito. Por favor intenta de nuevo.');
    }
  };

  // Función para agregar al carrito (disponible en Step 6)
  const handleAddToCart = () => {
    try {
      console.log("🎯 [NUEVA - handleAddToCart] Iniciando...");
      console.log("🎯 config.baseType:", config.baseType);
      console.log("🎯 config.variety:", config.variety);
      console.log("🎯 config.size:", config.size);
      
      // Calcular precio solo de la pizza (sin extras)
      const pizzaPrice = calculatePizzaOnlyPrice();
      const pizzaName = config.baseType === 'menu' && config.variety 
        ? `Pizza ${config.variety}` 
        : 'Pizza Personalizada';

      // Determinar imagen según si es del menú o personalizada
      const pizzaImage = (() => {
        console.log("🍕 [NUEVA - IMAGEN] Determinando imagen...");
        
        if (config.baseType === 'menu' && config.variety) {
          // Pizza del menú - buscar imagen real
          const pizzaDelMenu = pizzasParaNormal.find(p => p.nombre === config.variety);
          console.log("🍕 [NUEVA] Pizza encontrada:", pizzaDelMenu?.nombre);
          console.log("🍕 [NUEVA] Imagen disponible:", pizzaDelMenu?.imagen);
          
          if (pizzaDelMenu && pizzaDelMenu.imagen) {
            const finalPath = getPizzaImagePath(pizzaDelMenu.imagen, pizzaDelMenu.nombre);
            console.log("🍕 [NUEVA] Path final generado:", finalPath);
            return finalPath;
          } else if (pizzaDelMenu) {
            // Pizza encontrada pero sin imagen - usar nombre para buscar
            console.log("⚠️ [NUEVA] Pizza sin imagen, buscando por nombre");
            const finalPath = getPizzaImagePath(undefined, pizzaDelMenu.nombre);
            console.log("🍕 [NUEVA] Path fallback por nombre:", finalPath);
            return finalPath;
          } else {
            // Pizza no encontrada - buscar directamente por variety
            console.log("⚠️ [NUEVA] Pizza no encontrada, usando variety");
            const finalPath = getPizzaImagePath(undefined, config.variety);
            console.log("🍕 [NUEVA] Path fallback directo:", finalPath);
            return finalPath;
          }
        }
        
        // Si es personalizada, usar imagen genérica de la base de mozzarella en Storage
        const genericPath = "/pizzas/doble muzza.jpg";
        console.log("🍕 [NUEVA] Usando imagen genérica:", genericPath);
        return genericPath;
      })();

      // 1. Agregar la pizza al carrito
      const pizzaTypeValue: 'premium' = 'premium';
      const basePriceOnly = calculatePizzaBasePrice();
      const cartItem = {
        id: `pizza-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: pizzaName,
        price: pizzaPrice,
        basePrice: basePriceOnly,
        image: pizzaImage,
        quantity: 1,
        size: (config.size || 'mediana') as string,
        selectedMenuPizza: config.baseType === 'menu' ? config.variety : null,
        ingredients: config.simpleIngredients,
        premiumIngredients: config.premiumIngredients,
        pizzaType: pizzaTypeValue,
        sinOregano: config.customizations.sinOregano,
        sinQueso: config.customizations.sinQueso,
        sinSalsaTomate: config.customizations.sinSalsaTomate,
      };
      
      console.log("🛒 [NUEVA - CARRITO] Item a agregar:");
      console.table({
        name: cartItem.name,
        image: cartItem.image,
        price: cartItem.price,
        size: cartItem.size,
        selectedMenuPizza: cartItem.selectedMenuPizza
      });
      
      addItem(cartItem);

      const countById = (ids?: string[]) => {
        const map = new Map<string, number>();
        (ids || []).forEach((id) => map.set(id, (map.get(id) || 0) + 1));
        return Array.from(map.entries());
      };

      // 2. Agregar salsas seleccionadas al carrito
      countById(config.extrasSeleccionados?.salsas).forEach(([salsaId, quantity]) => {
        const salsa = salsas.find(s => s.id === salsaId);
        if (salsa) {
          addItem({
            id: `salsa-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: salsa.nombre,
            price: salsa.precio,
            image: getExtraImagePath(salsa.nombre, salsa.imagen),
            quantity,
          });
        }
      });

      // 3. Agregar bebidas seleccionadas al carrito
      countById(config.extrasSeleccionados?.bebidas).forEach(([bebidaId, quantity]) => {
        let bebida = bebidas.find(b => b.id === bebidaId);
        let displayName: string | null = null;
        if (!bebida) {
          const m = String(bebidaId).match(/^(.*)-(familiar|mediana)$/);
          if (m) {
            const baseId = m[1];
            const variant = m[2];
            bebida = bebidas.find(b => b.id === baseId);
            if (bebida) {
              displayName = variant === 'familiar' ? `${bebida.nombre} Tradicional` : `${bebida.nombre} Zero`;
            }
          }
        }
        if (bebida) {
          addItem({
            id: `bebida-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: displayName || bebida.nombre,
            price: bebida.precio,
            image: getExtraImagePath(displayName || bebida.nombre, bebida.imagen),
            quantity,
          });
        }
      });

      // 4. Agregar otros extras seleccionados al carrito
      countById(config.extrasSeleccionados?.otros).forEach(([extraId, quantity]) => {
        const extra = otrosExtras.find(e => e.id === extraId);
        if (extra) {
          addItem({
            id: `extra-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: extra.nombre,
            price: extra.precio,
            image: getExtraImagePath(extra.nombre, extra.imagen),
            quantity,
          });
        }
      });

      // Redirigir al home
      window.dispatchEvent(new Event('openCart'));
    } catch (error) {
      console.error('Error al agregar al carrito:', error);
      alert('Hubo un error al agregar al carrito. Por favor intenta de nuevo.');
    }
  };

  // Calcular precio base de la pizza según variedad y tamaño
  const calculatePizzaBasePrice = () => {
    if (!config.size) return 0;

    const tamano = config.size as 'mediana' | 'familiar';
    const precios = getPreciosSegunTamano(tamano);

    if (config.baseType === 'custom') {
      return precios.baseCustom;
    }

    if (config.variety) {
      const normalizeName = (val: string) =>
        String(val || '')
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ');
      const targetName = normalizeName(config.variety);
      const pizzaEncontrada = pizzasParaNormal.find(
        (p) => normalizeName(p.nombre) === targetName
      );
      if (pizzaEncontrada) {
        return tamano === 'mediana'
          ? (pizzaEncontrada.precioMediana || pizzaEncontrada.precio)
          : pizzaEncontrada.precio;
      }
      return precios.baseMenu;
    }

    return 0;
  };

  // Calcular precio solo de la pizza (sin extras)
  const calculatePizzaOnlyPrice = () => {
    if (!config.size) return 0;

    const tamano = config.size as 'mediana' | 'familiar';
    let total = calculatePizzaBasePrice();

    config.simpleIngredients.forEach((ing) => {
      total += getIngredientPrice(ing, tamano, false);
    });
    config.premiumIngredients.forEach((ing) => {
      total += getIngredientPrice(ing, tamano, true);
    });

    return total;
  };

  const renderStep = () => {
    // Flujo DUO
    if (config.type === 'duo') {
      switch (currentStep) {
        case 1:
          return (
            <Step1TypeSelector
              selected={config.type}
              onSelect={handleSelectPizzaType}
            />
          );
        case 2:
          return (
            <Step4SizeSelector
              selected={config.size}
              onSelect={(size) => {
                const updates: Partial<PizzaConfig> = { size };
                if (size === 'mediana') {
                  const isSoloFamiliar = (v?: string | null) => {
                    if (!v) return false;
                    const found = pizzasParaDuo.find((p) => p.nombre === v);
                    return found ? found.disponibleMediana === false : false;
                  };
                  if (config.half1 && isSoloFamiliar(config.half1.variety)) {
                    updates.half1 = { ...config.half1, variety: null };
                  }
                  if (config.half2 && isSoloFamiliar(config.half2.variety)) {
                    updates.half2 = { ...config.half2, variety: null };
                  }
                }
                updateConfig(updates);
                handleNext();
              }}
              onBack={handleBack}
              variety={null}
              baseType={null}
              isDuo={true}
            />
          );
        case 3:
          return (
            <DuoBuilder
              config={config}
              onUpdate={updateConfig}
              onBack={handleBack}
              half={1}
              onNext={handleNext}
            />
          );
        case 4:
          return (
            <DuoBuilder
              config={config}
              onUpdate={updateConfig}
              onBack={handleBack}
              half={2}
              onNext={handleNext}
            />
          );
        case 5:
          return (
            <Step6CustomizationOptions
              config={config}
              onUpdate={updateConfig}
              onBack={handleBack}
            />
          );
        default:
          return null;
      }
    }

    // Flujo NORMAL
    switch (currentStep) {
      case 1:
        return (
          <Step1TypeSelector
            selected={config.type}
            onSelect={handleSelectPizzaType}
          />
        );
      case 2:
        return (
          <Step2BaseSelector
            selected={config.baseType}
            onSelect={(baseType) => {
              updateConfig(baseType === 'custom' ? { baseType, variety: null } : { baseType });
              handleNext();
            }}
            onBack={handleBack}
          />
        );
      case 3:
        if (config.baseType === 'menu') {
          return (
            <Step3MenuSelector
              selected={config.variety}
              onSelect={(variety) => {
                updateConfig({ variety });
                handleNext();
              }}
              onBack={handleBack}
              isDuo={false}
            />
          );
        } else {
          // Si es custom, el paso 3 es el selector de tamaño
          return (
            <Step4SizeSelector
              selected={config.size}
              onSelect={(size) => {
                const updates: Partial<PizzaConfig> = { size };
                if (size === 'mediana') {
                  const isSoloFamiliar = (v?: string | null) => {
                    if (!v) return false;
                    const found = pizzasParaDuo.find((p) => p.nombre === v);
                    return found ? found.disponibleMediana === false : false;
                  };
                  if (config.half1 && isSoloFamiliar(config.half1.variety)) {
                    updates.half1 = { ...config.half1, variety: null };
                  }
                  if (config.half2 && isSoloFamiliar(config.half2.variety)) {
                    updates.half2 = { ...config.half2, variety: null };
                  }
                }
                updateConfig(updates);
                handleNext();
              }}
              onBack={handleBack}
              variety={null}
              baseType={config.baseType}
              isDuo={false}
            />
          );
        }
      case 4:
        if (isNormalCustom) {
          // En personalizada, el paso 4 pasa directo a ingredientes (sin repetir tamaño)
          return (
            <Step5IngredientsSelector
              config={config}
              onUpdate={updateConfig}
              onNext={handleNext}
              onBack={handleBack}
            />
          );
        }
        return (
          <Step4SizeSelector
            selected={config.size}
            onSelect={(size) => {
              updateConfig({ size });
              handleNext();
            }}
            onBack={handleBack}
            variety={config.variety}
            baseType={config.baseType}
            isDuo={false}
          />
        );
      case 5:
        if (isNormalCustom) {
          // En personalizada, el paso 5 es el paso final de personalización y extras
          return (
            <Step6CustomizationOptions
              config={config}
              onUpdate={updateConfig}
              onBack={handleBack}
            />
          );
        }
        return (
          <Step5IngredientsSelector
            config={config}
            onUpdate={updateConfig}
            onNext={handleNext}
            onBack={handleBack}
          />
        );
      case 6:
        return (
          <Step6CustomizationOptions
            config={config}
            onUpdate={updateConfig}
            onBack={handleBack}
          />
        );
      default:
        return null;
    }
  };

  // Calcular precio total en vivo para la barra fija inferior en móvil
  const calculateMobileLiveTotal = () => {
    let pizzaTotal = 0;

    if (config.type === 'duo') {
      if (config.size) {
        const tamano = config.size as 'mediana' | 'familiar';
        const precios = getPreciosSegunTamano(tamano);
        const norm = (val: string) =>
          String(val || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

        const calcHalf = (half: any) => {
          if (!half) return 0;
          let h = 0;
          if (half.baseType === 'custom') h = precios.baseCustom;
          else if (half.variety) {
            const found = pizzasParaDuo.find((p) => norm(p.nombre) === norm(half.variety));
            h = found ? (tamano === 'mediana' ? found.precioMediana : found.precio) : precios.baseMenu;
          }
          (half.simpleIngredients || []).forEach((ing: string) => { h += getIngredientPrice(ing, tamano, false); });
          (half.premiumIngredients || []).forEach((ing: string) => { h += getIngredientPrice(ing, tamano, true); });
          return h;
        };

        pizzaTotal = Math.max(calcHalf(config.half1), calcHalf(config.half2));
      }
    } else {
      pizzaTotal = calculatePizzaOnlyPrice();
    }

    let extrasTotal = 0;
    (config.extrasSeleccionados?.salsas || []).forEach((id) => {
      const s = salsas.find((x) => x.id === id);
      if (s) extrasTotal += s.precio;
    });
    (config.extrasSeleccionados?.bebidas || []).forEach((id) => {
      const baseId = id.replace(/-(familiar|mediana)$/, '');
      const b = bebidas.find((x) => x.id === id || x.id === baseId);
      if (b) extrasTotal += b.precio;
    });
    (config.extrasSeleccionados?.otros || []).forEach((id) => {
      const o = otrosExtras.find((x) => x.id === id);
      if (o) extrasTotal += o.precio;
    });

    return pizzaTotal + extrasTotal;
  };

  const mobileLiveTotal = calculateMobileLiveTotal();
  const isFinalStep = currentStep === totalSteps;

  const scrollToMobileSummary = () => {
    if (typeof document !== 'undefined') {
      document.getElementById('mobile-order-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-24 lg:pb-0">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Columna principal - Wizard */}
        <div className="lg:col-span-2">
          {/* Indicador de pasos */}
          <div className="mb-8 bg-white rounded-2xl shadow-xl p-5 md:p-6 transition-all duration-300">
            <StepIndicator
              currentStep={currentStep}
              totalSteps={totalSteps}
              pizzaType={config.type}
              baseType={config.baseType}
              onStepClick={handleJumpToStep}
            />
          </div>

          {/* Contenedor del paso actual con animación */}
          <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8 min-h-[500px] transition-all duration-300">
            {renderStep()}
          </div>
        </div>

        {/* Sidebar - Resumen del pedido */}
        <div id="mobile-order-summary" className="lg:col-span-1 scroll-mt-24">
          <div className="sticky top-8">
            <OrderSummary 
              config={config} 
              onAddToCart={
                isFinalStep
                  ? (config.type === 'duo' ? handleAddDuoToCart : handleAddToCart)
                  : undefined
              }
            />
          </div>
        </div>
      </div>

      {/* Barra inferior fija en móvil: Total en vivo + acción directa */}
      {currentStep > 1 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-pink-100 shadow-[0_-8px_28px_rgba(0,0,0,0.08)] px-4 py-3">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div className="flex flex-col leading-tight">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                Total estimado
              </span>
              <span className="text-xl font-black text-pink-600">
                ${mobileLiveTotal.toLocaleString('es-CL')}
              </span>
            </div>

            {isFinalStep ? (
              <button
                type="button"
                onClick={config.type === 'duo' ? handleAddDuoToCart : handleAddToCart}
                className="flex-1 max-w-[220px] bg-pink-600 hover:bg-pink-700 active:scale-[0.98] text-white font-bold text-sm py-3 px-4 rounded-xl shadow-md transition-all text-center cursor-pointer"
              >
                Agregar al Carrito
              </button>
            ) : (
              <button
                type="button"
                onClick={scrollToMobileSummary}
                className="bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 font-bold text-sm py-2.5 px-4 rounded-xl transition-colors cursor-pointer"
              >
                Ver resumen
              </button>
            )}
          </div>
        </div>
      )}

      <DuoInfoModal
        open={missingVarietyHalf !== null}
        halfNumber={missingVarietyHalf}
        onClose={() => setMissingVarietyHalf(null)}
      />
    </div>
  );
}
