import type { InventoryItem } from "../types";
import { fetchInventory as mockFetchInventory } from "../mock-api";

// Rewrite MinIO internal URLs (e.g., http://minio-api:9000/...) to a local proxy path (/s3/...)
// The Next dev server proxies /s3/* to MINIO_TARGET (see next.config.ts)
function rewriteMinioUrl(url: string): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.hostname === "minio-api" && (u.port === "9000" || u.port === "")) {
      return `/s3${u.pathname}${u.search}`;
    }
  } catch {
    // non-absolute URLs fall through
  }
  // Handle protocol-relative URLs
  if (url.startsWith("//minio-api:9000")) {
    return url.replace("//minio-api:9000", "/s3");
  }
  // Handle bare host without scheme
  if (url.startsWith("minio-api:9000/")) {
    return url.replace("minio-api:9000", "").replace(/^\/?/, "/s3/");
  }
  if (url.startsWith("http://minio-api:9000")) {
    return url.replace("http://minio-api:9000", "/s3");
  }
  if (url.startsWith("https://minio-api:9000")) {
    return url.replace("https://minio-api:9000", "/s3");
  }
  return url;
}

// Use in-cluster service target on the server, and public URL in the browser
const INV_BASE = typeof window === "undefined"
  ? (process.env.INVENTORY_TARGET || process.env.NEXT_PUBLIC_INVENTORY_URL)
  : (process.env.NEXT_PUBLIC_INVENTORY_URL || "/api/inventory");
const FORCE_MOCKS = process.env.NEXT_PUBLIC_FORCE_MOCKS === "true";
const ALLOW_FALLBACK = process.env.NEXT_PUBLIC_ALLOW_MOCK_FALLBACK !== "false"; // default true

function ensureBaseUrl() {
  if (!INV_BASE) throw new Error("NEXT_PUBLIC_INVENTORY_URL is not set");
}

function trimTrailingSlash(s: string) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function buildUrl(path: string) {
  ensureBaseUrl();
  return trimTrailingSlash(INV_BASE!) + path;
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

export async function getInventory(): Promise<InventoryItem[]> {
  if (FORCE_MOCKS || !INV_BASE) {
    return mockFetchInventory();
  }
  try {
    // inventory-service exposes GET /items returning { items: [...] }
    const url = buildUrl(`/items`);
    const res = await withTimeout(url, { cache: "no-store" }, 8000).run();
    const payload = await handleJson<{ items: any[] }>(res, "Inventory fetch");
    const items = Array.isArray(payload?.items) ? payload.items : [];
    return items.map((i) => ({
      itemId: String(i.itemId ?? i.id ?? ""),
      itemName: i.itemName,
      price: typeof i.price === "number" ? i.price : 0,
      quantity: typeof i.quantity === "number" ? i.quantity : 0,
      imageUrl: rewriteMinioUrl(String(i.imageUrl ?? "")),
    })) as InventoryItem[];
  } catch (err) {
    console.error("[inventory.getInventory]", err);
    if (ALLOW_FALLBACK) return mockFetchInventory();
    throw err instanceof Error ? err : new Error("Inventory fetch failed");
  }
}

// Admin operations
type CreateItemInput = {
  itemName: string;
  price: number;
  quantity: number;
  reserve?: number;
  imageFile?: File | null;
};

export async function adminCreateItem(input: CreateItemInput): Promise<InventoryItem> {
  if (FORCE_MOCKS || !INV_BASE) {
    // Minimal mock: append to mock list (rely on mock-api admin in UI path if needed)
    const created = { itemId: String(Math.random().toString(36).slice(2, 8)), itemName: input.itemName, price: Number(input.price) || 0, quantity: input.quantity, imageUrl: "" } as InventoryItem;
    return created;
  }
  const url = buildUrl(`/items`);
  const fd = new FormData();
  fd.append('item_name', String(input.itemName));
  fd.append('price', String(Math.max(0, Number(input.price ?? 0))));
  fd.append('quantity', String(Math.max(0, Math.floor(Number(input.quantity ?? 0)))));
  fd.append('reserve', String(Math.max(0, Math.floor(Number(input.reserve ?? 0)))));
  if (input.imageFile) fd.append('image', input.imageFile, input.imageFile.name);
  const res = await withTimeout(url, {
    method: "POST",
    body: fd,
  }, 15000).run();
  const body = await handleJson<any>(res, "Create item");
  return {
    itemId: String(body.itemId ?? body.id ?? ""),
    itemName: body.itemName,
    price: typeof body.price === "number" ? body.price : 0,
    quantity: typeof body.quantity === "number" ? body.quantity : 0,
    imageUrl: rewriteMinioUrl(String(body.imageUrl ?? "")),
  } as InventoryItem;
}

export async function adminUpdateItem(
  itemId: string,
  patch: Partial<CreateItemInput> & { itemName?: string }
): Promise<InventoryItem> {
  if (FORCE_MOCKS || !INV_BASE) {
    // Return a synthetic updated item
    return { itemId: String(itemId), itemName: patch.itemName ?? "Updated Item", price: 0, quantity: patch.quantity ?? 0, imageUrl: "" } as InventoryItem;
  }
  const url = buildUrl(`/items/${encodeURIComponent(String(itemId))}`);
  const fd = new FormData();
  if (patch.itemName != null) fd.append('item_name', String(patch.itemName));
  if (patch.quantity != null) fd.append('quantity', String(Math.max(0, Math.floor(Number(patch.quantity)))));
  if (patch.reserve != null) fd.append('reserve', String(Math.max(0, Math.floor(Number(patch.reserve)))));
  if (patch.price != null) fd.append('price', String(Math.max(0, Number(patch.price))));
  const anyPatch = patch as any;
  if (anyPatch.imageFile) fd.append('image', anyPatch.imageFile as File, (anyPatch.imageFile as File).name);
  const res = await withTimeout(url, {
    method: "PATCH",
    body: fd,
  }, 15000).run();
  const body = await handleJson<any>(res, "Update item");
  return {
    itemId: String(body.itemId ?? body.id ?? itemId),
    itemName: body.itemName,
    price: typeof body.price === "number" ? body.price : 0,
    quantity: typeof body.quantity === "number" ? body.quantity : 0,
    imageUrl: rewriteMinioUrl(String(body.imageUrl ?? "")),
  } as InventoryItem;
}

export async function adminDeleteItem(itemId: string): Promise<void> {
  if (FORCE_MOCKS || !INV_BASE) return;
  const url = buildUrl(`/items/${encodeURIComponent(String(itemId))}`);
  const res = await withTimeout(url, { method: "DELETE" }).run();
  if (!res.ok && res.status !== 200 && res.status !== 204) {
    await handleJson(res, "Delete item");
  }
}
