"use client";
import { Navbar } from '@/components/Navbar';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense } from 'react';

export const dynamic = 'force-dynamic';

export default function PaymentCancelPage() {
  return (
    <main className="min-h-screen">
      <Navbar />
      <div className="container mx-auto p-4">
        <Suspense fallback={<div className="alert">Cancelling your payment...</div>}>
          <Content />
        </Suspense>
      </div>
    </main>
  );
}

function Content() {
  const router = useRouter();
  const params = useSearchParams();
  const orderId = params.get('orderId') || '';
  const [state, setState] = React.useState<'pending'|'ok'|'err'>('pending');
  const [message, setMessage] = React.useState<string>('Cancelling your payment...');

  React.useEffect(() => {
    async function run() {
      try {
        const userId = (typeof window !== 'undefined' && (localStorage.getItem('userId') || 'user')) || 'user';
        if (!orderId) throw new Error('Missing orderId');
        const res = await fetch('/api/orchestrator/webhook/payment-failed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, userId, paymentId: 'pm_demo_123', status: 'failed' }),
        });
        if (!res.ok) {
          const t = await res.text();
          throw new Error(`Webhook failed (${res.status}): ${t}`);
        }
        setState('ok');
        setMessage('Payment cancelled. Redirecting to your cart...');
        setTimeout(() => router.push('/cart'), 800);
      } catch (e: any) {
        setState('err');
        setMessage(e?.message || 'Failed to cancel payment');
      }
    }
    run();
  }, [orderId, router]);

  return (
    <div className="max-w-xl mx-auto">
      <div className={`alert ${state==='err' ? 'alert-error' : 'alert-info'}`}>
        <span>{message}</span>
      </div>
    </div>
  );
}
