import type { CartItem } from "../types";
import { fetchCart as mockFetchCart, addToCart as mockAddToCart, removeCartItem as mockRemoveCartItem } from "../mock-api";
import { getInventory } from "./inventory";

// Use in-cluster service target on the server, and public URL in the browser
const CART_BASE = typeof window === "undefined"
  ? (process.env.CART_TARGET || process.env.NEXT_PUBLIC_CART_URL)
  : (process.env.NEXT_PUBLIC_CART_URL || "/api/cart");
const FORCE_MOCKS = process.env.NEXT_PUBLIC_FORCE_MOCKS === "true";
const ALLOW_FALLBACK = process.env.NEXT_PUBLIC_ALLOW_MOCK_FALLBACK !== "false"; // default true

function ensureBaseUrl() {
  if (!CART_BASE) throw new Error("NEXT_PUBLIC_CART_URL is not set");
}

function trimTrailingSlash(s: string) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function buildUrl(path: string) {
  ensureBaseUrl();
  return trimTrailingSlash(CART_BASE!) + path;
}

async function handleJson<T>(res: Response, context: string): Promise<T> {
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    // ignore json parse error; we'll throw below with status
  }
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
  return {
    run: () => fetch(input, finalInit).finally(() => clearTimeout(id)),
  };
}

export async function getCart(userId: string): Promise<CartItem[]> {
  if (FORCE_MOCKS || !CART_BASE) {
    return mockFetchCart();
  }
  try {
    const url = buildUrl(`/cart/${encodeURIComponent(userId)}`);
    const res = await withTimeout(url, { cache: "no-store" }).run();
    const raw = await handleJson<any>(res, "Cart fetch");
    const list: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.data || []);

    // If backend already returns full CartItem, pass through
    const looksDetailed = list.every((i) => typeof i?.itemName === "string" && typeof i?.price === "number");
    if (looksDetailed) {
      return list as CartItem[];
    }

    // Enrich with inventory details (name, image, price)
    const catalog = await getInventory();
    const byId = new Map(catalog.map((it) => [String(it.itemId), it]));
    const enriched: CartItem[] = list.map((i) => {
      const id = String(i.itemId);
      const qty = typeof i.quantity === "number" ? i.quantity : parseInt(i.quantity ?? "0", 10) || 0;
      const meta = byId.get(id);
      return {
        itemId: id,
        itemName: meta?.itemName ?? "(Unknown item)",
        price: typeof meta?.price === "number" ? meta.price : 0,
        quantity: qty,
        imageUrl: meta?.imageUrl ?? "/next.svg",
      };
    });
    return enriched;
  } catch (err: any) {
    console.error("[cart.getCart]", err);
    if (ALLOW_FALLBACK) return mockFetchCart();
    throw err instanceof Error ? err : new Error("Cart fetch failed");
  }
}

export async function addItem(userId: string, itemId: string, quantity: number): Promise<CartItem[]> {
  if (FORCE_MOCKS || !CART_BASE) {
    return mockAddToCart(itemId, quantity);
  }
  try {
    const url = buildUrl(`/cart/${encodeURIComponent(userId)}/items`);
    const res = await withTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, quantity }),
    }).run();
    return await handleJson<CartItem[]>(res, "Add item");
  } catch (err) {
    console.error("[cart.addItem]", err);
    if (ALLOW_FALLBACK) return mockAddToCart(itemId, quantity);
    throw err instanceof Error ? err : new Error("Add item failed");
  }
}

export async function removeItem(userId: string, itemId: string): Promise<CartItem[]> {
  if (FORCE_MOCKS || !CART_BASE) {
    return mockRemoveCartItem(itemId);
  }
  try {
    const url = buildUrl(`/cart/${encodeURIComponent(userId)}/items/${encodeURIComponent(itemId)}`);
    const res = await withTimeout(url, { method: "DELETE" }).run();
    return await handleJson<CartItem[]>(res, "Remove item");
  } catch (err) {
    console.error("[cart.removeItem]", err);
    if (ALLOW_FALLBACK) return mockRemoveCartItem(itemId);
    throw err instanceof Error ? err : new Error("Remove item failed");
  }
}

export async function clearCart(userId: string): Promise<{ success: boolean } | CartItem[]> {
  if (FORCE_MOCKS || !CART_BASE) {
    // Fallback: fetch current items and remove each
    const items = await mockFetchCart();
    for (const it of items) {
      await mockRemoveCartItem(it.itemId);
    }
    return [] as CartItem[];
  }
  try {
    const url = buildUrl(`/cart/${encodeURIComponent(userId)}`);
    const res = await withTimeout(url, { method: "DELETE" }).run();
    if (res.status === 204) return { success: true };
    return await handleJson(res, "Clear cart");
  } catch (err) {
    console.error("[cart.clearCart]", err);
    if (ALLOW_FALLBACK) {
      const items = await mockFetchCart();
      for (const it of items) await mockRemoveCartItem(it.itemId);
      return [] as CartItem[];
    }
    throw err instanceof Error ? err : new Error("Clear cart failed");
  }
}
