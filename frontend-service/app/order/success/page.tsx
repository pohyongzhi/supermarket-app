"use client";
import { Navbar } from '@/components/Navbar';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { getOrderById } from '@/lib/api/orders';
import { notify } from '@/lib/notice';

export const dynamic = 'force-dynamic';

function OrderSuccessContent() {
  const params = useSearchParams();
  const orderId = params.get('orderId') || '';
  const sessionId = params.get('session_id') || '';
  const [message, setMessage] = useState<string>('Finalizing your order...');
  const [order, setOrder] = useState<any | null>(null);
  const [loadingOrder, setLoadingOrder] = useState<boolean>(true);
  const [cancelled, setCancelled] = useState<boolean>(false);

  useEffect(() => {
    async function confirm() {
      try {
        if (!orderId) return;
        const userId = (typeof window !== 'undefined' && (localStorage.getItem('userId') || 'user')) || 'user';
        const res = await fetch('/api/orchestrator/webhook/payment-success', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, paymentId: sessionId || 'pm_demo_123', userId, totalAmount: 0, status: 'succeeded' }),
        });
        if (!res.ok) {
          const t = await res.text();
          throw new Error(`Webhook failed (${res.status}): ${t}`);
        }
        setMessage('Payment confirmed.');
        notify('Order confirmed', 'success');
        // Load order details for display
        try {
          const data = await getOrderById(orderId);
          setOrder(data);
          try {
            // Ensure user remains "logged in" after first redirect by restoring minimal auth
            if (data?.userId) {
              localStorage.setItem('userId', String(data.userId));
              // Set a minimal user/role so UI treats user as logged-in without another login
              const minimalUser = { userId: String(data.userId) } as any;
              localStorage.setItem('user', JSON.stringify(minimalUser));
              localStorage.setItem('role', 'user');
            }
          } catch {}
        } catch (e: any) {
          setMessage((m) => m + ' (but failed to fetch order details)');
        } finally {
          setLoadingOrder(false);
        }
      } catch (e: any) {
        setMessage(e?.message || 'Failed to confirm payment');
        setLoadingOrder(false);
      }
    }
    confirm();
  }, [orderId, sessionId]);

  return (
    <div className="container mx-auto p-4 space-y-4">
      <div className="hero bg-base-200 rounded-xl">
        <div className="hero-content text-center">
          <div className="max-w-2xl">
            <div className="flex justify-center mb-2">
              <div className="text-success">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-16 h-16"><path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53-1.57-1.57a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.756-5.304Z" clipRule="evenodd" /></svg>
              </div>
            </div>
            <h1 className="text-3xl font-bold">Thank you! Your order is confirmed.</h1>
            <p className="py-2">{orderId ? `Your order ID is ${orderId}.` : ''}</p>
            <div className="alert"><span>{message}</span></div>
          </div>
        </div>
      </div>
      <div className="card bg-base-100 shadow">
        <div className="card-body">
          <h2 className="card-title">Summary</h2>
          {loadingOrder && <div className="loading loading-spinner" />}
          {!loadingOrder && order && (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Unit</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items?.map((it: any, idx: number) => (
                    <tr key={idx}>
                      <td>{it.itemName}</td>
                      <td>{it.quantity}</td>
                      <td>${Number(it.price).toFixed(2)}</td>
                      <td>${(Number(it.price) * Number(it.quantity)).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-end font-semibold mt-2">
                <span>Total: ${Number(order.totalAmount ?? 0).toFixed(2)}</span>
              </div>
            </div>
          )}
          <div className="card-actions justify-end mt-2 gap-2">
            <button
              className={`btn ${cancelled ? 'btn-disabled' : 'btn-error'}`}
              disabled={cancelled}
              onClick={async () => {
                try {
                  const res = await fetch(`/api/orchestrator/cancel/${encodeURIComponent(orderId)}`, { method: 'POST' });
                  if (!res.ok) {
                    const t = await res.text();
                    throw new Error(`Cancel failed (${res.status}): ${t}`);
                  }
                  setMessage('Order cancelled.');
                  notify('Order cancelled', 'warning');
                  setCancelled(true);
                } catch (e: any) {
                  setMessage(e?.message || 'Cancel failed');
                }
              }}
            >
              {cancelled ? 'Cancelled' : 'Cancel This Order'}
            </button>
            <Link href="/order" className="btn">View All My Orders</Link>
            <Link href="/home" className="btn btn-ghost">Continue Shopping</Link>
          </div>
        </div>
      </div>
      {/* Notification moved to global TopNotice */}
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <main className="min-h-screen">
      <Navbar />
      <Suspense fallback={<div className="max-w-7xl mx-auto p-4">Loading...</div>}>
        <OrderSuccessContent />
      </Suspense>
    </main>
  );
}
