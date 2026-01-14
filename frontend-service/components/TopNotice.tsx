'use client';
import React from 'react';

type Notice = { message: string; type: 'info' | 'success' | 'error' | 'warning' } | null;

export function TopNotice() {
  const [notice, setNotice] = React.useState<Notice>(null);
  React.useEffect(() => {
    function onNotify(e: Event) {
      const ce = e as CustomEvent<NonNullable<Notice>>;
      setNotice(ce.detail);
    }
    window.addEventListener('app:notify', onNotify as EventListener);
    return () => window.removeEventListener('app:notify', onNotify as EventListener);
  }, []);

  React.useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  if (!notice) return null;
  const cls =
    notice.type === 'success'
      ? 'alert-success'
      : notice.type === 'error'
      ? 'alert-error'
      : notice.type === 'warning'
      ? 'alert-warning'
      : 'alert-info';

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,48rem)]">
      <div className={`alert shadow ${cls} transition-all`}>
        <div className="flex-1">
          <span>{notice.message}</span>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setNotice(null)}>Dismiss</button>
      </div>
    </div>
  );
}

