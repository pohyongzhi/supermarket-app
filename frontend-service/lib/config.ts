// Centralized front-end configuration (browser-side build-time reads)
// Email fallback for notifications
export const DEFAULT_NOTIFY_EMAIL =
  process.env.NEXT_PUBLIC_DEFAULT_NOTIFY_EMAIL || 'limmalcolm744@gmail.com';

// Mock flags (baked into the client bundle at build time)
export const FORCE_MOCKS = process.env.NEXT_PUBLIC_FORCE_MOCKS === 'true';
export const ALLOW_MOCK_FALLBACK = process.env.NEXT_PUBLIC_ALLOW_MOCK_FALLBACK !== 'false';

// Public API bases (browser hits these via ingress)
export const INVENTORY_BASE = process.env.NEXT_PUBLIC_INVENTORY_URL || '/api/inventory';
export const CART_BASE = process.env.NEXT_PUBLIC_CART_URL || '/api/cart';
export const ORDER_BASE = process.env.NEXT_PUBLIC_ORDER_URL || '/api/order';
export const ORCHESTRATOR_BASE = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL || '/api/orchestrator';
export const NOTIFICATION_BASE = process.env.NEXT_PUBLIC_NOTIFICATION_URL || '/api/notification';

