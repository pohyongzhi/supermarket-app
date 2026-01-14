"use client";
export const dynamic = 'force-dynamic';
import { Navbar } from '@/components/Navbar';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cancelOrder as orchestratorCancel } from '@/lib/api/orchestrator';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { getOrderById } from '@/lib/api/orders';
import React from 'react';
import { notify } from '@/lib/notice';

export default function OrderDetailsPage() {
  return (
    <main className="min-h-screen">
      <Navbar />
      <div className="container mx-auto p-4">
        <OrderDetailsContent />
      </div>
    </main>
  );
}

function OrderDetailsContent() {
  const params = useParams<{ orderId: string }>();
  const orderId = params?.orderId || '';
  const qc = useQueryClient();
  const { data: order, isLoading, isError, error } = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => getOrderById(orderId),
    enabled: !!orderId,
  });

  // Do not force re-login here; rely on client auth UI

  const { mutateAsync: cancel, isPending: cancelling } = useMutation({
    mutationFn: async () => orchestratorCancel(orderId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['order', orderId] });
      notify('Order cancelled', 'warning');
    }
  });

  if (!orderId) {
    return <div className="alert alert-warning">Missing orderId.</div>;
  }
  if (isLoading) return <div className="loading loading-spinner" />;
  if (isError) return <div className="alert alert-error"><span>{(error as Error)?.message || 'Failed to load order'}</span></div>;

  return (
    <div className="space-y-6">
      <div className="mb-1">
        <nav className="text-sm breadcrumbs">
          <ul>
            <li><Link href="/home">Home</Link></li>
            <li><Link href="/order">Orders</Link></li>
            <li>Order {order?.orderId}</li>
          </ul>
        </nav>
      </div>

      <h1 className="text-2xl font-bold">Order {order?.orderId}</h1>
      <div className="text-sm text-base-content/70">Status: {order?.status}</div>

      <div className="divider" />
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
            {order?.items?.map((it, idx) => (
              <tr key={idx}>
                <td>{it.itemName}</td>
                <td>{it.quantity}</td>
                <td>${it.price.toFixed(2)}</td>
                <td>${(it.price * it.quantity).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between font-semibold">
        <span>Total</span>
        <span>${order?.totalAmount?.toFixed(2)}</span>
      </div>

      <div className="card-actions justify-between mt-4">
        <button
          className={`btn btn-error ${
            order?.status === 'cancelled' ? 'btn-disabled opacity-50 cursor-not-allowed' : ''
          }`}
          disabled={cancelling || order?.status === 'cancelled'}
          onClick={async () => { await cancel(); }}
        >
          {order?.status === 'cancelled'
            ? 'Order Cancelled'
            : cancelling
            ? 'Cancelling...'
            : 'Cancel This Order'}
        </button>
        <Link className="btn" href="/order">View all my orders</Link>
      </div>
      {/* Notification moved to global TopNotice */}
    </div>
  );
}
