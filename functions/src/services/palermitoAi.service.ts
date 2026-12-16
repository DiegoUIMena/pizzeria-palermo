/**
 * Servicio de IA económica para "Palermito" usando Genkit + Gemini Flash Lite.
 * Optimizado para bajo costo (maxOutputTokens: 150) y con contexto real de Pizzería Palermo
 * cacheado en memoria por 15 minutos para evitar alucinaciones y minimizar lecturas de Firestore.
 */

import * as admin from 'firebase-admin';
import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/googleai';
import { getAllIntents } from '../repositories/chatbotRepository';

const CONTEXT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos

interface CachedContext {
  text: string;
  fetchedAt: number;
}

const contextCache = new Map<string, CachedContext>();

const PALERMITO_BASE_INSTRUCTION = `Eres "Palermito", el asistente digital oficial de Pizzería Palermo.
REGLAS ESTRICTAS DE CUMPLIMIENTO (OBLIGATORIAS):
1. Responde siempre en español, de forma clara, amable y breve (máximo 2-3 frases).
2. SOLO puedes afirmar, ofrecer o confirmar información que aparezca TEXTUALMENTE en "DATOS REALES DE PIZZERÍA PALERMO" o en estas reglas.
3. PROHIBIDO inventar, suponer o decir "sí" a productos, tamaños, promociones, descuentos, ingredientes, horarios, direcciones o servicios que NO estén listados explícitamente abajo.
4. Si el cliente pregunta por algo que NO existe en los datos (por ejemplo: pizzas personales/individuales, tamaños distintos, productos fuera del menú o promos no listadas), responde claramente que NO lo ofrecemos o que no tienes esa información confirmada, e indícale revisar el menú en la web o consultar en la sección "Contacto".
5. GUÍA VERIFICADA DEL FUNCIONAMIENTO DEL SISTEMA WEB DE PIZZERÍA PALERMO:
   - Registro y Cuenta: los clientes pueden registrarse o iniciar sesión en la sección "Iniciar sesión / Registrarse" (arriba en el menú, ruta /auth). Al comprar con cuenta registrada acumulan **Puntos Palermo** canjeables por productos y pueden ver su historial y estado de pedidos en "Mis Pedidos".
   - Compra como Invitado: SÍ se puede comprar como invitado sin necesidad de registrarse. Solo deben agregar sus productos al carrito, elegir Delivery o Retiro, completar sus datos de contacto y pagar. Además cuentan con seguimiento de pedido para invitados.
   - Tamaños disponibles: ÚNICAMENTE **Mediana** y **Familiar**. NO hacemos pizzas personales, individuales, chicas ni gigantes.
   - Delivery y Retiro en Local: en el carrito pueden elegir **Delivery** (ingresando su dirección en el mapa para validar cobertura y tarifa de envío) o **Retiro en Local**.
   - Armar Pizza y Pizza Dúo: en la sección "Armar Pizza" pueden elegir Pizza Normal (de Menú o Personalizada) o **Pizza Dúo** (dos mitades de distintos sabores, cobrando el valor de la mitad mayor), en tamaño Mediana o Familiar, agregar hasta 3 porciones extra por ingrediente (simples o premium) y pedir sin queso, sin salsa de tomate o sin orégano.
   - Medios de pago: aceptamos pagos online (Mercado Pago / tarjetas de débito y crédito, Khipu) y Efectivo (según modalidad de entrega).
   - Seguimiento de pedidos: con sesión iniciada pueden consultar el estado de su pedido aquí mismo en el chat o en "Mis Pedidos"; como invitado mediante el enlace de seguimiento del pedido.
   - Contacto y Ayuda: para dudas específicas, reclamos o información adicional, pueden visitar las secciones "Locales", "Preguntas Frecuentes" o "Contacto" en la web.`;

let aiInstance: ReturnType<typeof genkit> | null = null;

function getGenkitClient() {
  if (!aiInstance) {
    aiInstance = genkit({
      plugins: [googleAI()],
    });
  }
  return aiInstance;
}

/**
 * Construye y cachea por 15 minutos el contexto real de Pizzería Palermo desde Firestore.
 */
async function getPalermoContext(tenantId: string): Promise<string> {
  const now = Date.now();
  const cached = contextCache.get(tenantId);
  if (cached && now - cached.fetchedAt < CONTEXT_CACHE_TTL_MS) {
    return cached.text;
  }

  const db = admin.firestore();
  const sections: string[] = [];

  try {
    const [menuSnap, ingredientsSnap, priceConfigSnap, intents] = await Promise.all([
      db.collection('items_menu').get().catch(() => null),
      db.collection('ingredientes').get().catch(() => null),
      db.collection('settings').doc('precios_configuracion').get().catch(() => null),
      getAllIntents(tenantId).catch(() => []),
    ]);

    // 1. Menú de pizzas y productos (con descripción/ingredientes y precios)
    if (menuSnap && !menuSnap.empty) {
      const pizzas: string[] = [];
      const otros: string[] = [];

      menuSnap.docs.forEach((doc) => {
        const d = doc.data() as any;
        if (!d?.nombre || d?.disponible === false || d?.activo === false) return;
        const cat = String(d.categoria || '').toLowerCase();
        const precioFam = Number(d.precio || 0);
        const precioMed = Number(d.precioMediana || 0);

        // Extraer ingredientes/descripción reales de la pizza
        let desc = '';
        if (typeof d.descripcion === 'string' && d.descripcion.trim()) {
          desc = d.descripcion.replace(/\s+/g, ' ').trim();
        } else if (Array.isArray(d.ingredientes) && d.ingredientes.length > 0) {
          desc = d.ingredientes
            .map((ing: any) => (typeof ing === 'string' ? ing : ing?.nombre || ''))
            .filter(Boolean)
            .join(', ');
        } else if (typeof d.ingredientes === 'string' && d.ingredientes.trim()) {
          desc = d.ingredientes.trim();
        }

        if (cat.includes('pizza')) {
          const priceStr =
            precioMed > 0 && d.disponibleMediana !== false
              ? `Med $${precioMed.toLocaleString('es-CL')} / Fam $${precioFam.toLocaleString('es-CL')}`
              : `Solo Fam $${precioFam.toLocaleString('es-CL')}`;
          const descStr = desc ? ` | Ingredientes: ${desc}` : '';
          pizzas.push(`- ${d.nombre} (${priceStr})${descStr}`);
        } else if (precioFam > 0 && otros.length < 25) {
          const descStr = desc ? ` (${desc})` : '';
          otros.push(`- ${d.nombre}: $${precioFam.toLocaleString('es-CL')}${descStr}`);
        }
      });

      if (pizzas.length > 0) {
        sections.push(`MENÚ DE PIZZAS (CARTA COMPLETA):\n${pizzas.join('\n')}`);
      }
      if (otros.length > 0) {
        sections.push(`OTROS PRODUCTOS (bebidas/salsas/acompañamientos):\n${otros.join('\n')}`);
      }
    }

    // 1.5 Ingredientes disponibles para Armar Pizza / Extras
    if (ingredientsSnap && !ingredientsSnap.empty) {
      const simples: string[] = [];
      const premiums: string[] = [];
      ingredientsSnap.docs.forEach((doc) => {
        const d = doc.data() as any;
        if (!d?.nombre || d?.disponible === false || d?.activo === false) return;
        const tipo = String(d.tipo || d.clase || '').toLowerCase();
        if (tipo === 'premium') premiums.push(d.nombre);
        else if (tipo === 'simple') simples.push(d.nombre);
      });
      if (simples.length > 0 || premiums.length > 0) {
        sections.push(
          `INGREDIENTES EXTRA DISPONIBLES:\n` +
            (simples.length > 0 ? `- Simples: ${simples.join(', ')}\n` : '') +
            (premiums.length > 0 ? `- Premium: ${premiums.join(', ')}` : '')
        );
      }
    }

    // 2. Precios de armado personalizado
    if (priceConfigSnap && priceConfigSnap.exists) {
      const cfg = priceConfigSnap.data() as any;
      const med = cfg?.pizzaSizes?.mediana;
      const fam = cfg?.pizzaSizes?.familiar;
      if (med && fam) {
        sections.push(
          `PRECIOS ARMAR PIZZA:\n` +
            `- Mediana: base $${Number(med.simpleBasePrice || 0).toLocaleString('es-CL')}, ing. simple +$${Number(med.simpleExtraPrice || 0).toLocaleString('es-CL')}, ing. premium +$${Number(med.premiumExtraPrice || 0).toLocaleString('es-CL')}\n` +
            `- Familiar: base $${Number(fam.simpleBasePrice || 0).toLocaleString('es-CL')}, ing. simple +$${Number(fam.simpleExtraPrice || 0).toLocaleString('es-CL')}, ing. premium +$${Number(fam.premiumExtraPrice || 0).toLocaleString('es-CL')}`
        );
      }
    }

    // 3. Base de conocimiento oficial desde los intents configurados en el Admin
    if (Array.isArray(intents) && intents.length > 0) {
      const faqLines = intents
        .filter((it) => it?.intent && Array.isArray(it.responses) && it.responses.length > 0)
        .slice(0, 25)
        .map((it) => `- [${it.intent}]: ${String(it.responses[0]).replace(/\s+/g, ' ').trim()}`);
      if (faqLines.length > 0) {
        sections.push(`INFORMACIÓN OFICIAL Y PREGUNTAS FRECUENTES:\n${faqLines.join('\n')}`);
      }
    }
  } catch (err) {
    console.warn('⚠️ Error cargando contexto real de Palermo para IA:', err);
  }

  const text =
    sections.length > 0
      ? `\n\nDATOS REALES DE PIZZERÍA PALERMO:\n${sections.join('\n\n')}`
      : '';

  contextCache.set(tenantId, { text, fetchedAt: now });
  return text;
}

/**
 * Genera una respuesta con Palermito (Gemini Flash Lite, máx 150 tokens) usando datos reales de Palermo.
 * Retorna null si no hay API Key configurada o ocurre un error, permitiendo fallback seguro al modo manual.
 */
export async function generatePalermitoResponse(
  userMessage: string,
  tenantId: string = 'pizzeria-palermo-17f6d'
): Promise<string | null> {
  const apiKey = process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('⚠️ Palermito AI: falta GOOGLE_GENAI_API_KEY / GEMINI_API_KEY. Usando fallback manual.');
    return null;
  }

  const contextBlock = await getPalermoContext(tenantId);
  const fullSystemInstruction = `${PALERMITO_BASE_INSTRUCTION}${contextBlock}`;

  const ai = getGenkitClient();
  const modelsToTry = [
    googleAI.model('gemini-3.5-flash-lite'),
    googleAI.model('gemini-3.8-flash'),
  ];

  for (const model of modelsToTry) {
    try {
      const result = await ai.generate({
        model,
        system: fullSystemInstruction,
        prompt: userMessage,
        config: {
          maxOutputTokens: 220,
          temperature: 0,
        },
      });

      const text = result.text?.trim();
      if (text && text.length > 0) {
        return text;
      }
    } catch (error: any) {
      console.warn(`⚠️ Palermito AI fallo con modelo ${model.name}:`, error?.message || error);
    }
  }

  console.error('❌ Error ejecutando flujo Genkit (Palermito): ningún modelo respondió.');
  return null;
}
