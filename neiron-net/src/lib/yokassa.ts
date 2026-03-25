/**
 * ЮKassa API wrapper for recurring payments
 * Docs: https://yookassa.ru/developers/api
 */

const YOKASSA_API = process.env.YOKASSA_API_URL || 'https://api.yookassa.ru/v3';

async function fetchWithRetry(url: string, options: RequestInit, retries = 2): Promise<Response> {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fetch(url, options);
    } catch (err) {
      if (i === retries) throw err;
      // Wait 1 second before retry
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  throw new Error('Unreachable');
}

function getAuth(): string {
  const shopId = process.env.YOKASSA_SHOP_ID || import.meta.env.YOKASSA_SHOP_ID;
  const secretKey = process.env.YOKASSA_SECRET_KEY || import.meta.env.YOKASSA_SECRET_KEY;
  return 'Basic ' + Buffer.from(`${shopId}:${secretKey}`).toString('base64');
}

function idempotenceKey(): string {
  return crypto.randomUUID();
}

interface CreatePaymentParams {
  amount: number;
  currency?: string;
  description: string;
  returnUrl: string;
  savePaymentMethod: boolean;
  metadata?: Record<string, string>;
  capture?: boolean;
}

export interface YoKassaPayment {
  id: string;
  status: string;
  amount: { value: string; currency: string };
  payment_method?: {
    id: string;
    type: string;
    saved: boolean;
  };
  confirmation?: {
    type: string;
    confirmation_url: string;
  };
  metadata?: Record<string, string>;
}

/**
 * Create a payment (first payment for card binding, or recurring charge)
 */
export async function createPayment(params: CreatePaymentParams): Promise<YoKassaPayment> {
  const body: Record<string, unknown> = {
    amount: {
      value: params.amount.toFixed(2),
      currency: params.currency || 'RUB',
    },
    capture: params.capture ?? false,
    description: params.description,
    confirmation: {
      type: 'redirect',
      return_url: params.returnUrl,
    },
    save_payment_method: params.savePaymentMethod,
    metadata: params.metadata || {},
  };

  const res = await fetchWithRetry(`${YOKASSA_API}/payments`, {
    method: 'POST',
    headers: {
      'Authorization': getAuth(),
      'Content-Type': 'application/json',
      'Idempotence-Key': idempotenceKey(),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`YoKassa createPayment failed: ${res.status} ${err}`);
  }

  return res.json();
}

/**
 * Create a recurring payment using saved payment method
 */
export async function chargeRecurring(params: {
  paymentMethodId: string;
  amount: number;
  description: string;
  metadata?: Record<string, string>;
}): Promise<YoKassaPayment> {
  const body = {
    amount: {
      value: params.amount.toFixed(2),
      currency: 'RUB',
    },
    capture: true,
    payment_method_id: params.paymentMethodId,
    description: params.description,
    metadata: params.metadata || {},
  };

  const res = await fetchWithRetry(`${YOKASSA_API}/payments`, {
    method: 'POST',
    headers: {
      'Authorization': getAuth(),
      'Content-Type': 'application/json',
      'Idempotence-Key': idempotenceKey(),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`YoKassa chargeRecurring failed: ${res.status} ${err}`);
  }

  return res.json();
}

/**
 * Cancel (void) a payment that is waiting_for_capture
 */
export async function cancelPayment(paymentId: string): Promise<YoKassaPayment> {
  const res = await fetchWithRetry(`${YOKASSA_API}/payments/${paymentId}/cancel`, {
    method: 'POST',
    headers: {
      'Authorization': getAuth(),
      'Content-Type': 'application/json',
      'Idempotence-Key': idempotenceKey(),
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`YoKassa cancelPayment failed: ${res.status} ${err}`);
  }

  return res.json();
}

/**
 * Get payment info
 */
export async function getPayment(paymentId: string): Promise<YoKassaPayment> {
  const res = await fetchWithRetry(`${YOKASSA_API}/payments/${paymentId}`, {
    headers: {
      'Authorization': getAuth(),
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`YoKassa getPayment failed: ${res.status} ${err}`);
  }

  return res.json();
}
