import type { Order, OrderItem } from "../types";

const ORDER_BASE = typeof window === "undefined"
  ? (process.env.ORDER_TARGET || process.env.NEXT_PUBLIC_ORDER_URL)
  : (process.env.NEXT_PUBLIC_ORDER_URL || "/api/order");
const FORCE_MOCKS = process.env.NEXT_PUBLIC_FORCE_MOCKS === "true";
const ALLOW_FALLBACK = process.env.NEXT_PUBLIC_ALLOW_MOCK_FALLBACK !== "false"; // default true

function ensureBaseUrl() {
  if (!ORDER_BASE) throw new Error("NEXT_PUBLIC_ORDER_URL is not set");
}

function trimTrailingSlash(s: string) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function buildUrl(path: string) {
  ensureBaseUrl();
  return trimTrailingSlash(ORDER_BASE!) + path;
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

export async function getOrdersByUser(userId: string): Promise<Order[]> {
  if (!userId) throw new Error("userId is required");

  if (FORCE_MOCKS || !ORDER_BASE) {
    if (ALLOW_FALLBACK) {
      // Provide a minimal mock order list
      return [
        {
          orderId: "MOCK-ORDER-1",
          userId,
          items: [
            { itemId: 1, itemName: "Coca Cola", quantity: 2, price: 2.5 },
            { itemId: 2, itemName: "Chips", quantity: 1, price: 1.2 },
          ],
          totalAmount: 6.2,
          status: "confirmed",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];
    }
    throw new Error("Order service not configured");
  }

  try {
    const url = buildUrl(`/orders/user/${encodeURIComponent(userId)}`);
    const res = await withTimeout(url, { cache: "no-store" }).run();
    const body = await handleJson<any>(res, "Get user orders");
    const list = Array.isArray(body) ? body : body?.orders || body?.data || [];
    return list as Order[];
  } catch (err) {
    console.error("[orders.getOrdersByUser]", err);
    if (ALLOW_FALLBACK) {
      return [
        {
          orderId: "MOCK-ORDER-FALLBACK",
          userId,
          items: [
            { itemId: 3, itemName: "Milk", quantity: 1, price: 1.5 },
          ],
          totalAmount: 1.5,
          status: "pending",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];
    }
    throw err instanceof Error ? err : new Error("Get user orders failed");
  }
}

export async function getOrderById(orderId: string): Promise<Order> {
  if (!orderId) throw new Error("orderId is required");
  if (FORCE_MOCKS || !ORDER_BASE) {
    throw new Error("Order service not configured");
  }
  const url = buildUrl(`/orders/${encodeURIComponent(orderId)}`);
  const res = await withTimeout(url, { cache: "no-store" }).run();
  const body = await handleJson<any>(res, "Get order by id");
  // Backend returns { success: true, data: { ...order } }
  const order = body?.data || body;
  if (!order || !order.orderId) throw new Error("Order not found");
  return order as Order;
}
