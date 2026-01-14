import type { AccountUser } from "../types";

const ACC_BASE = (process.env.NEXT_PUBLIC_ACCOUNT_URL || "/api/account");
const FORCE_MOCKS = process.env.NEXT_PUBLIC_FORCE_MOCKS === "true";
const ALLOW_FALLBACK = process.env.NEXT_PUBLIC_ALLOW_MOCK_FALLBACK !== "false"; // default true

function ensureBaseUrl() {
  if (!ACC_BASE) throw new Error("NEXT_PUBLIC_ACCOUNT_URL is not set");
}

function trimTrailingSlash(s: string) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function buildUrl(path: string) {
  ensureBaseUrl();
  return trimTrailingSlash(ACC_BASE!) + path;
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

export async function getUser(userId: string): Promise<AccountUser> {
  if (!userId) throw new Error("userId is required");
  if (FORCE_MOCKS || !ACC_BASE) {
    if (ALLOW_FALLBACK) {
      return { userId, username: "Demo User", address: "123 Demo Street" };
    }
    throw new Error("Account service not configured");
  }
  const url = buildUrl(`/user/${encodeURIComponent(userId)}`);
  const res = await withTimeout(url, { cache: "no-store" }).run();
  const body = await handleJson<AccountUser>(res, "Get user");
  return body;
}

export async function getAllUsers(): Promise<AccountUser[]> {
  // We optimistically try an endpoint `/users` if available; otherwise fallback to mock
  if (FORCE_MOCKS || !ACC_BASE) {
    if (ALLOW_FALLBACK) {
      return [
        { userId: "11111111-1111-1111-1111-111111111111", username: "Alice", address: "101 Main St" },
        { userId: "22222222-2222-2222-2222-222222222222", username: "Bob", address: "202 Oak Ave" },
        { userId: "33333333-3333-3333-3333-333333333333", username: "Carol", address: "303 Pine Rd" },
      ];
    }
    throw new Error("Account service not configured");
  }
  try {
    const url = buildUrl(`/users`);
    const res = await withTimeout(url, { cache: "no-store" }).run();
    if (!res.ok) {
      if (ALLOW_FALLBACK) {
        return [
          { userId: "11111111-1111-1111-1111-111111111111", username: "Alice", address: "101 Main St" },
          { userId: "22222222-2222-2222-2222-222222222222", username: "Bob", address: "202 Oak Ave" },
          { userId: "33333333-3333-3333-3333-333333333333", username: "Carol", address: "303 Pine Rd" },
        ];
      }
      throw new Error(`Users fetch failed (${res.status})`);
    }
    const body = await res.json();
    const list = Array.isArray(body) ? body : body?.users || body?.data || [];
    return list as AccountUser[];
  } catch (err) {
    console.error("[account.getAllUsers]", err);
    if (ALLOW_FALLBACK) {
      return [
        { userId: "11111111-1111-1111-1111-111111111111", username: "Alice", address: "101 Main St" },
        { userId: "22222222-2222-2222-2222-222222222222", username: "Bob", address: "202 Oak Ave" },
        { userId: "33333333-3333-3333-3333-333333333333", username: "Carol", address: "303 Pine Rd" },
      ];
    }
    throw err instanceof Error ? err : new Error("Users fetch failed");
  }
}
