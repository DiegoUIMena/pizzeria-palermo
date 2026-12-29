import * as crypto from 'crypto';
import * as logger from 'firebase-functions/logger';
import { MercadoPagoConfig, Order, Payment, Preference } from 'mercadopago';
import { PaymentProvider, PaymentResponse, VerifyPaymentResponse, WebhookValidationResult } from './types';
import { PaymentProviderType, PaymentStatus } from '../../types/orders';

export interface BrickPaymentItem {
  title: string;
  unitPrice: number;
  quantity: number;
  categoryId?: string;
  externalCode?: string;
}

export interface BrickPaymentInput {
  orderId: string;
  orderNumber: number;
  amount: number;
  token: string;
  paymentMethodId: string;
  paymentType?: string; // "credit_card" | "debit_card"
  issuerId?: string | number;
  installments?: number;
  deviceId?: string;
  items?: BrickPaymentItem[];
  payer: {
    email: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    registrationDate?: string;
    identification?: {
      type?: string;
      number?: string;
    };
  };
  idempotencyKey: string;
}

export interface BrickPaymentResult {
  id: string; // Order ID de Mercado Pago (ej: ORD01...)
  paymentId: string; // Payment ID interno dentro de transactions.payments[0]
  status: string; // "processed" | "action_required" | "in_process" | "failed" | "canceled"
  statusDetail: string;
  transactionAmount: number;
  paymentMethodId: string;
  paymentTypeId: string;
  installments: number;
  lastFourDigits?: string;
  rawResponse: Record<string, unknown>;
}

/**
 * Mapea los estados de Mercado Pago Orders API (/v1/orders) al PaymentStatus interno de Pizzería Palermo
 */
export function mapMercadoPagoStatus(mpStatus?: string): PaymentStatus {
  switch (mpStatus) {
    case 'processed':
    case 'approved':
      return 'paid';
    case 'processing':
    case 'in_process':
    case 'pending':
    case 'action_required':
    case 'created':
      return 'processing';
    case 'failed':
    case 'rejected':
      return 'failed';
    case 'canceled':
    case 'cancelled':
    case 'expired':
      return 'cancelled';
    case 'refunded':
      return 'refunded';
    default:
      return 'pending';
  }
}

/**
 * Mensajes amigables en español para status_detail de Mercado Pago Orders API
 */
export function getMercadoPagoErrorMessage(statusDetail?: string): string {
  const messages: Record<string, string> = {
    accredited: 'Pago aprobado.',
    cc_rejected_bad_filled_card_number: 'Revisa el número de tu tarjeta.',
    bad_filled_card_number: 'Revisa el número de tu tarjeta.',
    cc_rejected_bad_filled_date: 'Revisa la fecha de vencimiento de tu tarjeta.',
    bad_filled_date: 'Revisa la fecha de vencimiento de tu tarjeta.',
    cc_rejected_bad_filled_other: 'Revisa los datos ingresados de tu tarjeta.',
    bad_filled_other: 'Revisa los datos ingresados de tu tarjeta.',
    bad_filled_card_data: 'Revisa los datos ingresados de tu tarjeta (número, fecha de vencimiento o CVV).',
    cc_rejected_bad_filled_security_code: 'Revisa el código de seguridad (CVV) de tu tarjeta.',
    bad_filled_security_code: 'Revisa el código de seguridad (CVV) de tu tarjeta.',
    cc_rejected_blacklist: 'No pudimos procesar tu pago con esta tarjeta. Intenta con otro medio.',
    cc_rejected_call_for_authorize: 'Debes autorizar el pago con tu banco emisor.',
    call_for_authorize: 'Debes autorizar el pago con tu banco emisor.',
    cc_rejected_card_disabled: 'Tu tarjeta no está habilitada para compras online. Contacta a tu banco.',
    card_disabled: 'Tu tarjeta no está habilitada para compras online. Contacta a tu banco.',
    cc_rejected_duplicated_payment: 'Ya realizaste un pago por este mismo monto hace unos instantes.',
    duplicated_payment: 'Ya realizaste un pago por este mismo monto hace unos instantes.',
    cc_rejected_high_risk: 'Tu pago fue rechazado por seguridad. Intenta con otra tarjeta o medio de pago.',
    high_risk: 'Tu pago fue rechazado por seguridad. Intenta con otra tarjeta o medio de pago.',
    cc_rejected_insufficient_amount: 'Tu tarjeta no tiene fondos suficientes.',
    insufficient_amount: 'Tu tarjeta no tiene fondos suficientes.',
    cc_rejected_invalid_installments: 'Tu tarjeta no procesa pagos en esa cantidad de cuotas.',
    invalid_installments: 'Tu tarjeta no procesa pagos en esa cantidad de cuotas.',
    cc_rejected_max_attempts: 'Superaste el límite de intentos permitidos. Intenta con otra tarjeta.',
    max_attempts_exceeded: 'Superaste el límite de intentos permitidos. Intenta con otra tarjeta.',
    cc_rejected_other_reason: 'Tu banco rechazó el pago. Intenta nuevamente o usa otra tarjeta.',
    other_reason: 'Tu banco rechazó el pago. Intenta nuevamente o usa otra tarjeta.',
    pending_contingency: 'Estamos procesando tu pago. Te avisaremos en breve.',
    pending_review_manual: 'Tu pago está en revisión de seguridad. Te avisaremos apenas se confirme.',
    in_process: 'Estamos procesando tu pago. Te avisaremos en breve.',
    processing: 'Estamos procesando tu pago. Te avisaremos en breve.',
    rejected_by_issuer: 'Tu banco rechazó el pago. Intenta nuevamente o usa otra tarjeta.',
  };

  if (statusDetail && messages[statusDetail]) {
    return messages[statusDetail];
  }
  return 'No se pudo completar el pago con tu tarjeta. Por favor intenta nuevamente o usa otro medio de pago.';
}

/**
 * Normaliza el tipo de medio de pago para Orders API ("credit_card" | "debit_card")
 */
function normalizePaymentMethodType(paymentType?: string, paymentMethodId?: string): string {
  if (paymentType === 'debit_card' || paymentType === 'credit_card') {
    return paymentType;
  }
  const method = String(paymentMethodId || '').toLowerCase();
  if (method.startsWith('deb')) {
    return 'debit_card';
  }
  return 'credit_card';
}

export class MercadoPagoProvider implements PaymentProvider {
  public readonly type: PaymentProviderType = 'mercadopago';

  private getClient(): MercadoPagoConfig {
    const accessToken = process.env.MP_ACCESS_TOKEN;
    if (!accessToken) {
      logger.error('MercadoPagoProvider: Variable de entorno MP_ACCESS_TOKEN no configurada');
      throw new Error('Falta configuración de Mercado Pago Access Token (MP_ACCESS_TOKEN)');
    }

    return new MercadoPagoConfig({
      accessToken,
      options: { timeout: 15000 },
    });
  }

  /**
   * Crea una preferencia de Mercado Pago para habilitar "Dinero disponible en Mercado Pago" (Wallet)
   * dentro del Payment Brick.
   */
  public async createWalletPreference(input: {
    orderId: string;
    orderNumber: number;
    amount: number;
    payerEmail?: string;
    returnUrl: string;
  }): Promise<{ preferenceId: string }> {
    const client = this.getClient();
    const preference = new Preference(client);
    const isHttpsReturn = input.returnUrl.startsWith('https://');

    const webhookBase = String(process.env.MP_WEBHOOK_URL || '').trim();
    const notificationUrl = webhookBase.startsWith('https://')
      ? webhookBase.includes('source_news=')
        ? webhookBase
        : `${webhookBase}${webhookBase.includes('?') ? '&' : '?'}source_news=webhooks`
      : undefined;

    const response = await preference.create({
      body: {
        items: [
          {
            id: input.orderId,
            title: `Pedido #${input.orderNumber} - Pizzería Palermo`,
            quantity: 1,
            unit_price: Math.round(input.amount),
            currency_id: 'CLP',
          },
        ],
        external_reference: input.orderId,
        ...(input.payerEmail ? { payer: { email: input.payerEmail } } : {}),
        ...(notificationUrl ? { notification_url: notificationUrl } : {}),
        back_urls: {
          success: input.returnUrl,
          failure: input.returnUrl,
          pending: input.returnUrl,
        },
        ...(isHttpsReturn ? { auto_return: 'approved' as const } : {}),
      },
    });

    if (!response.id) {
      throw new Error('Mercado Pago no retornó un preferenceId válido');
    }

    return { preferenceId: response.id };
  }

  /**
   * Procesa un pago tokenizado desde Checkout Bricks usando la nueva API oficial de Orders (/v1/orders)
   * Cumple PCI DSS (solo recibe token), antifraude (external_reference, payer) e idempotencia (X-Idempotency-Key).
   */
  public async createBrickPayment(input: BrickPaymentInput): Promise<BrickPaymentResult> {
    logger.info('MercadoPagoProvider.createBrickPayment (Orders API): Procesando orden', {
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      amount: input.amount,
      paymentMethodId: input.paymentMethodId,
      paymentType: input.paymentType,
      installments: input.installments,
    });

    const client = this.getClient();
    const orderClient = new Order(client);

    const amountInt = Math.round(input.amount);
    const amountStr = String(amountInt); // CLP entero como string según spec /v1/orders
    const methodType = normalizePaymentMethodType(input.paymentType, input.paymentMethodId);

    // Construir items para Orders API (/v1/orders) asegurando consistencia con total_amount
    let mpItems: Array<Record<string, unknown>> = [];
    if (Array.isArray(input.items) && input.items.length > 0) {
      const validItems = input.items
        .map((it, idx) => ({
          title: String(it.title || `Producto ${idx + 1}`).slice(0, 250),
          unit_price: String(Math.max(1, Math.round(Number(it.unitPrice || 0)))),
          quantity: Math.max(1, Math.round(Number(it.quantity || 1))),
          category_id: it.categoryId || 'food',
          external_code: String(it.externalCode || `PALERMO-${idx + 1}`).slice(0, 64),
        }))
        .filter((it) => Number(it.unit_price) > 0);

      const itemsSum = validItems.reduce((acc, it) => acc + Number(it.unit_price) * it.quantity, 0);
      if (validItems.length > 0 && itemsSum === amountInt) {
        mpItems = validItems;
      }
    }
    if (mpItems.length === 0) {
      mpItems = [
        {
          title: `Pedido #${input.orderNumber} - Pizzería Palermo`,
          unit_price: amountStr,
          quantity: 1,
          category_id: 'food',
          external_code: `ORD-${input.orderNumber || input.orderId}`,
        },
      ];
    }

    // Parsear teléfono chileno (+569XXXXXXXX -> area_code: "56", number: "9XXXXXXXX")
    let payerPhone: { area_code: string; number: string } | undefined;
    if (input.payer.phone) {
      const digits = input.payer.phone.replace(/\D/g, '');
      if (digits.startsWith('56') && digits.length >= 10) {
        payerPhone = { area_code: '56', number: digits.slice(2) };
      } else if (digits.length >= 8) {
        payerPhone = { area_code: '56', number: digits };
      }
    }

    const body: Record<string, unknown> = {
      type: 'online',
      processing_mode: 'automatic',
      total_amount: amountStr,
      external_reference: input.orderId,
      description: `Pedido #${input.orderNumber} - Pizzería Palermo`,
      items: mpItems,
      payer: {
        email: input.payer.email,
        ...(input.payer.firstName ? { first_name: input.payer.firstName } : {}),
        ...(input.payer.lastName ? { last_name: input.payer.lastName } : {}),
        ...(payerPhone ? { phone: payerPhone } : {}),
        ...(input.payer.identification?.type && input.payer.identification?.number
          ? {
              identification: {
                type: input.payer.identification.type,
                number: input.payer.identification.number,
              },
            }
          : {}),
      },
      transactions: {
        payments: [
          {
            amount: amountStr,
            payment_method: {
              id: input.paymentMethodId,
              type: methodType,
              token: input.token,
              installments: Number(input.installments) || 1,
              statement_descriptor: 'PIZZERIA PALERMO',
            },
          },
        ],
      },
    };

    let response: any;
    try {
      const requestOptions: Record<string, unknown> = {
        idempotencyKey: input.idempotencyKey,
      };
      if (input.deviceId) {
        requestOptions.headers = {
          Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
          'X-meli-session-id': input.deviceId,
        };
      }

      response = await orderClient.create({
        body: body as any,
        requestOptions: requestOptions as any,
      });
    } catch (sdkError: any) {
      // En Orders API (/v1/orders), los rechazos de tarjeta (ej. fondos insuficientes,
      // max_attempts_exceeded, CVV inválido) retornan HTTP 402.
      // En mercadopago SDK v3 (MPPaymentError), el JSON viene serializado en sdkError.error.
      const tryParseJson = (val: unknown): any => {
        if (typeof val !== 'string') return val;
        try {
          return JSON.parse(val);
        } catch {
          return null;
        }
      };

      const parsedTop = tryParseJson(sdkError);
      const parsedNested = tryParseJson(parsedTop?.error);
      const orderData = parsedTop?.data || parsedNested?.data;
      const httpStatus = parsedTop?.status || parsedNested?.status;

      if (httpStatus === 402 || orderData?.transactions?.payments?.[0]) {
        const rejectedPayment = orderData?.transactions?.payments?.[0];
        logger.warn('MercadoPagoProvider.createBrickPayment: Pago rechazado por Mercado Pago (402)', {
          orderId: input.orderId,
          mpOrderId: orderData?.id,
          mpPaymentId: rejectedPayment?.id,
          statusDetail: rejectedPayment?.status_detail || orderData?.status_detail,
        });
        response = orderData || { status: 'failed', status_detail: 'rejected' };
      } else {
        throw sdkError;
      }
    }

    const firstPayment = response?.transactions?.payments?.[0] || {};
    const orderStatus = String(response?.status || firstPayment?.status || 'failed');
    const statusDetail = String(firstPayment?.status_detail || response?.status_detail || '');

    return {
      id: String(response?.id || ''),
      paymentId: String(firstPayment?.id || response?.id || ''),
      status: orderStatus,
      statusDetail,
      transactionAmount: Number(response?.total_amount || input.amount),
      paymentMethodId: String(firstPayment?.payment_method?.id || input.paymentMethodId),
      paymentTypeId: String(firstPayment?.payment_method?.type || methodType),
      installments: Number(firstPayment?.payment_method?.installments || input.installments || 1),
      lastFourDigits: firstPayment?.payment_method?.last_four_digits,
      rawResponse: response as Record<string, unknown>,
    };
  }

  /**
   * Interfaz genérica PaymentProvider
   */
  public async createPayment(
    _orderId: string,
    _amount: number,
    _returnUrl: string,
    _paymentReference: string
  ): Promise<PaymentResponse> {
    throw new Error('Usa createBrickPayment para procesar pagos con Mercado Pago Orders API');
  }

  /**
   * Consulta el estado real de una orden directamente en GET /v1/orders/{id} (Fuente de verdad)
   */
  public async verifyPayment(providerOrderId: string): Promise<VerifyPaymentResponse> {
    logger.info('MercadoPagoProvider.verifyPayment (Orders API): Consultando orden en API MP', {
      providerOrderId,
    });

    const client = this.getClient();
    const orderClient = new Order(client);
    const response: any = await orderClient.get({ id: providerOrderId });

    const orderStatus = String(response?.status || 'unknown');
    const isApproved = orderStatus === 'processed';

    return {
      success: isApproved,
      providerStatus: orderStatus,
      amount: Number(response?.total_amount || 0),
      providerPaymentId: String(response?.id || providerOrderId),
      rawResponse: response as Record<string, unknown>,
    };
  }

  /**
   * Consulta el estado real de un pago clásico directamente en GET /v1/payments/{id}
   * Usado para pagos con Dinero en cuenta (Wallet / Checkout Pro / Preferences).
   */
  public async verifyClassicPayment(paymentId: string): Promise<VerifyPaymentResponse> {
    logger.info('MercadoPagoProvider.verifyClassicPayment (Payments API): Consultando pago en API MP', {
      paymentId,
    });

    const client = this.getClient();
    const paymentClient = new Payment(client);
    const response: any = await paymentClient.get({ id: paymentId });

    const paymentStatus = String(response?.status || 'unknown');
    const isApproved = paymentStatus === 'approved';

    return {
      success: isApproved,
      providerStatus: paymentStatus,
      amount: Number(response?.transaction_amount || 0),
      providerPaymentId: String(response?.id || paymentId),
      rawResponse: response as Record<string, unknown>,
    };
  }

  /**
   * Valida la firma HMAC-SHA256 oficial (x-signature) de un Webhook de Mercado Pago
   * Documentación oficial: manifest = "id:[data.id];request-id:[x-request-id];ts:[ts];"
   */
  public verifyWebhookSignature(
    xSignature: string | undefined,
    xRequestId: string | undefined,
    dataId: string | undefined
  ): boolean {
    const secret = process.env.MP_WEBHOOK_SECRET;
    if (!secret) {
      logger.error('MercadoPagoProvider.verifyWebhookSignature: MP_WEBHOOK_SECRET no configurado');
      return false;
    }

    if (!xSignature || !xRequestId || !dataId) {
      logger.warn('MercadoPagoProvider.verifyWebhookSignature: Faltan headers o data.id', {
        hasSignature: !!xSignature,
        hasRequestId: !!xRequestId,
        hasDataId: !!dataId,
      });
      return false;
    }

    const parts = xSignature.split(',');
    let ts: string | undefined;
    let hash: string | undefined;

    for (const part of parts) {
      const [key, value] = part.split('=').map((s) => s.trim());
      if (key === 'ts') ts = value;
      if (key === 'v1') hash = value;
    }

    if (!ts || !hash) {
      logger.warn('MercadoPagoProvider.verifyWebhookSignature: Formato de x-signature inválido');
      return false;
    }

    // Según documentación oficial de MP, data.id alfanumérico debe ir en minúsculas
    const normalizedDataId = dataId.toLowerCase();
    const manifest = `id:${normalizedDataId};request-id:${xRequestId};ts:${ts};`;

    const expectedHash = crypto
      .createHmac('sha256', secret)
      .update(manifest)
      .digest('hex');

    try {
      const a = Buffer.from(hash, 'hex');
      const b = Buffer.from(expectedHash, 'hex');
      if (a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }

  /**
   * Valida y consulta el estado autoritativo de un Webhook de Orders API (type="order")
   */
  public async validateWebhook(
    payload: Record<string, unknown>,
    headers: Record<string, string>,
    query?: Record<string, string>
  ): Promise<WebhookValidationResult> {
    const xSignature = headers['x-signature'] || headers['X-Signature'];
    const xRequestId = headers['x-request-id'] || headers['X-Request-Id'];
    // Para la firma, Mercado Pago recomienda priorizar query["data.id"]
    const dataId =
      query?.['data.id'] ||
      (payload?.data as Record<string, unknown> | undefined)?.id?.toString() ||
      '';

    const isSignatureValid = this.verifyWebhookSignature(xSignature, xRequestId, dataId);
    if (!isSignatureValid) {
      return {
        isValid: false,
        providerPaymentId: dataId,
        orderId: '',
        status: 'failed',
        rawEvent: payload,
      };
    }

    const topic = String(query?.type || payload?.type || payload?.topic || '').toLowerCase();

    if (topic === 'order') {
      // Consultar GET /v1/orders/{id} como fuente de verdad (Orders API / Tarjetas)
      const verified = await this.verifyPayment(dataId);
      const externalRef = String((verified.rawResponse as any)?.external_reference || '');

      return {
        isValid: true,
        providerPaymentId: verified.providerPaymentId,
        orderId: externalRef,
        status: mapMercadoPagoStatus(verified.providerStatus),
        rawEvent: verified.rawResponse,
      };
    }

    if (topic === 'payment') {
      // Consultar GET /v1/payments/{id} como fuente de verdad (Wallet / Dinero en cuenta)
      const verified = await this.verifyClassicPayment(dataId);
      const externalRef = String((verified.rawResponse as any)?.external_reference || '');

      return {
        isValid: true,
        providerPaymentId: verified.providerPaymentId,
        orderId: externalRef,
        status: mapMercadoPagoStatus(verified.providerStatus),
        rawEvent: verified.rawResponse,
      };
    }

    logger.info('MercadoPagoProvider.validateWebhook: Tópico ignorado (esperando "order" o "payment")', { topic });
    return {
      isValid: true,
      providerPaymentId: dataId,
      orderId: '',
      status: 'pending',
      rawEvent: payload,
    };
  }

  /**
   * Ejecuta un reembolso total o parcial usando Orders API (/v1/orders/{id}/refund)
   */
  public async refundPayment(
    providerOrderId: string,
    amount?: number
  ): Promise<{ success: boolean; refundId?: string; status?: string }> {
    logger.info('MercadoPagoProvider.refundPayment (Orders API): Iniciando reembolso', {
      providerOrderId,
      amount,
    });

    const client = this.getClient();
    const orderClient = new Order(client);

    const response: any = await orderClient.refund({
      id: providerOrderId,
      ...(amount
        ? {
            body: {
              transactions: [
                {
                  amount: String(Math.round(amount)),
                },
              ],
            } as any,
          }
        : {}),
      requestOptions: {
        idempotencyKey: `refund_${providerOrderId}_${Date.now()}`,
      },
    });

    return {
      success: response?.status === 'refunded' || response?.status === 'processed',
      refundId: response?.id ? String(response.id) : undefined,
      status: response?.status,
    };
  }
}
