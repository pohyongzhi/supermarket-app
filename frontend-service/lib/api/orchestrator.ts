const ORCH_BASE = typeof window === "undefined"
  ? (process.env.ORCHESTRATOR_TARGET || process.env.NEXT_PUBLIC_ORCHESTRATOR_URL)
  : (process.env.NEXT_PUBLIC_ORCHESTRATOR_URL || "/api/orchestrator");
const FORCE_MOCKS = process.env.NEXT_PUBLIC_FORCE_MOCKS === "true";
const ALLOW_FALLBACK = process.env.NEXT_PUBLIC_ALLOW_MOCK_FALLBACK !== "false"; // default true

function trimTrailingSlash(s: string) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function buildUrl(path: string) {
  if (!ORCH_BASE) throw new Error("NEXT_PUBLIC_ORCHESTRATOR_URL is not set");
  return trimTrailingSlash(ORCH_BASE) + path;
}

async function handleJson<T>(res: Response, context: string): Promise<T> {
  let body: any = null;
  try {
    body = await res.json();
  } catch {}
  if (!res.ok) {
    const detail = body && (body.message || body.error || JSON.stringify(body));
    throw new Error(`${context} failed (${res.status}): ${detail || "Unknown error"}`);
  }
  return body as T;
}

function withTimeout(input: RequestInfo | URL, init: RequestInit = {}, ms = 3000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  const finalInit = { ...init, signal: controller.signal } as RequestInit;
  return { run: () => fetch(input, finalInit).finally(() => clearTimeout(id)) };
}

export async function requestBackInStockNotification(userId: string, itemId: string): Promise<{ success: boolean; message?: string }> {
  // Mock success if forced or base not configured
  if (FORCE_MOCKS || !ORCH_BASE) {
    console.info('[orchestrator.notify] Mock accepted for', { userId, itemId });
    return { success: true, message: 'Notification request accepted (mock).' };
  }
  try {
    const url = buildUrl(`/notifications/stock`);
    const res = await withTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, itemId })
    }).run();
    return await handleJson(res, 'Notify request');
  } catch (err) {
    console.error('[orchestrator.notify] error', err);
    if (ALLOW_FALLBACK) return { success: true, message: 'Notification request accepted (fallback mock).' };
    throw err instanceof Error ? err : new Error('Notify request failed');
  }
}

export type CheckoutResponse = {
  status: string;
  orderId: string;
  stripeCheckoutUrl?: string;
  message?: string;
  workflowId?: string;
};

export async function checkout(userId: string): Promise<CheckoutResponse> {
  if (!userId) throw new Error('userId is required');
  if (FORCE_MOCKS || !ORCH_BASE) {
    console.info('[orchestrator.checkout] Mock success for', { userId });
    return {
      status: 'pending_payment',
      orderId: 'MOCK-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
      stripeCheckoutUrl: '/order',
      message: 'Mock checkout created',
    };
  }
  try {
    const url = buildUrl(`/checkout`);
    const res = await withTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }).run();
    let body: any = null;
    try { body = await res.json(); } catch { body = {}; }
    if (!res.ok) {
      const detail = body && (body.message || body.error || JSON.stringify(body));
      throw new Error(`Checkout failed (${res.status}): ${detail || 'Unknown error'}`);
    }
    // Expecting orchestrator CheckoutResponse shape
    return {
      status: String(body?.status ?? 'pending_payment'),
      orderId: String(body?.orderId ?? ''),
      stripeCheckoutUrl: body?.stripeCheckoutUrl,
      message: body?.message,
      workflowId: body?.workflowId,
    };
  } catch (err) {
    console.error('[orchestrator.checkout] error', err);
    if (ALLOW_FALLBACK) return { status: 'pending_payment', orderId: '' } as CheckoutResponse;
    throw err instanceof Error ? err : new Error('Checkout failed');
  }
}

export async function cancelOrder(orderId: string): Promise<{ success: boolean; message?: string }> {
  if (!orderId) throw new Error('orderId is required');
  if (FORCE_MOCKS || !ORCH_BASE) {
    console.info('[orchestrator.cancel] Mock success for', { orderId });
    return { success: true, message: 'Order cancelled (mock).' };
  }
  try {
    const url = buildUrl(`/cancel/${encodeURIComponent(orderId)}`);
    const res = await withTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/json' } }).run();
    return await handleJson(res, 'Cancel order');
  } catch (err) {
    console.error('[orchestrator.cancel] error', err);
    if (ALLOW_FALLBACK) return { success: true, message: 'Order cancelled (fallback mock).' };
    throw err instanceof Error ? err : new Error('Cancel order failed');
  }
}
