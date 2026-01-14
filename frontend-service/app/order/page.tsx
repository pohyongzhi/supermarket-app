"use client";
import { Navbar } from '@/components/Navbar';
import { useQuery } from '@tanstack/react-query';
import { getOrdersByUser } from '@/lib/api/orders';
import type { Order } from '@/lib/types';
import { useAuth } from '@/lib/auth-context';
// Cancel moved to individual order page
import Link from 'next/link';

export default function OrdersPage() {
  return (
    <main className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto p-4">
        <OrdersContent />
      </div>
    </main>
  );
}

function OrdersContent() {
  // const qc = useQueryClient();
  const { user, role } = useAuth();
  const userId = user?.userId || (typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '');

  // Do not force re-login on this page; rely on client hydration/auth UI

  const { data: orders, isLoading, isError, error } = useQuery({
    queryKey: ['orders', userId],
    queryFn: () => (userId ? getOrdersByUser(userId) : Promise.resolve([] as Order[])),
    enabled: !!userId,
  });

  // Cancellation handled on order details page

  // Do not force login; if no userId yet, show neutral state

  return (
    <div className="space-y-6">
      <div className="mb-1">
        <nav className="text-sm breadcrumbs">
          <ul>
            <li><Link href="/home">Home</Link></li>
            <li>Orders</li>
          </ul>
        </nav>
      </div>
      <h1 className="text-3xl font-bold">My Orders</h1>

      <section className="space-y-3">
        {isLoading && <div className="loading loading-spinner" />}
        {isError && <div className="alert alert-error"><span>{(error as Error)?.message || 'Failed to load orders'}</span></div>}
        {!isLoading && (orders?.length ?? 0) === 0 && <div className="text-base-content/70">No orders found.</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {orders?.map((o) => {
            return (
              <div key={o.orderId} className="card bg-base-100 shadow border">
                <div className="card-body">
                  <h3 className="card-title text-base">Order {o.orderId}</h3>
                  <div className="text-sm text-base-content/70">Status: <span className={`badge ${o.status === 'succeeded' || o.status === 'completed' ? 'badge-success' : o.status === 'pending' ? 'badge-warning' : 'badge-neutral'}`}>{o.status}</span></div>
                  <div className="divider my-2" />
                  <ul className="space-y-1 text-sm">
                    {o.items.map((it, idx) => (
                      <li key={idx} className="flex justify-between">
                        <span>{it.itemName} × {it.quantity}</span>
                        <span>${(it.price * it.quantity).toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="divider my-2" />
                  <div className="flex justify-between font-semibold">
                    <span>Total</span>
                    <span>${o.totalAmount.toFixed(2)}</span>
                  </div>
                  <div className="card-actions justify-end mt-2">
                    <Link href={`/order/${o.orderId}`} className="btn">View Details</Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
