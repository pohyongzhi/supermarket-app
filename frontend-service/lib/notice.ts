'use client';

export type NoticeType = 'info' | 'success' | 'error' | 'warning';

export function notify(message: string, type: NoticeType = 'info') {
  if (typeof window === 'undefined') return;
  const detail = { message, type } as const;
  window.dispatchEvent(new CustomEvent('app:notify', { detail }));
}

