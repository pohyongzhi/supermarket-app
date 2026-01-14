import type { } from "../types";

const NOTIF_BASE = typeof window === "undefined"
  ? (process.env.NOTIFICATION_TARGET || process.env.NEXT_PUBLIC_NOTIFICATION_URL)
  : (process.env.NEXT_PUBLIC_NOTIFICATION_URL || "/api/notification");
const FORCE_MOCKS = process.env.NEXT_PUBLIC_FORCE_MOCKS === "true";
const ALLOW_FALLBACK = process.env.NEXT_PUBLIC_ALLOW_MOCK_FALLBACK !== "false"; // default true

function ensureBaseUrl() {
  if (!NOTIF_BASE) throw new Error("NEXT_PUBLIC_NOTIFICATION_URL is not set");
}

function trimTrailingSlash(s: string) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function buildUrl(path: string) {
  ensureBaseUrl();
  return trimTrailingSlash(NOTIF_BASE!) + path;
}

function withTimeout(input: RequestInfo | URL, init: RequestInit = {}, ms = 3000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  const finalInit = { ...init, signal: controller.signal } as RequestInit;
  return { run: () => fetch(input, finalInit).finally(() => clearTimeout(id)) };
}

async function handleJson<T>(res: Response, context: string): Promise<T> {
  let body: any = null;
  try { body = await res.json(); } catch {}
  if (!res.ok) {
    const detail = body && (body.message || body.error || JSON.stringify(body));
    throw new Error(`${context} failed (${res.status}): ${detail || "Unknown error"}`);
  }
  return (body ?? {}) as T;
}

// POST /notify/restock with { email, itemId }
export async function requestRestockNotification(email: string, itemId: string): Promise<{ status?: string; message?: string }>
{
  if (!email) throw new Error("email is required");
  if (!itemId) throw new Error("itemId is required");
  if (FORCE_MOCKS || !NOTIF_BASE) {
    console.info('[notification.restock] Mock accepted for', { email, itemId });
    return { status: 'success', message: 'Restock notification request accepted (mock).' };
  }
  try {
    const url = buildUrl(`/notify/restock`);
    const res = await withTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, itemId }),
    }).run();
    return await handleJson<any>(res, 'Restock notify');
  } catch (err) {
    console.error('[notification.restock] error', err);
    if (ALLOW_FALLBACK) return { status: 'success', message: 'Restock notification accepted (fallback mock).' };
    throw err instanceof Error ? err : new Error('Restock notify failed');
  }
}
