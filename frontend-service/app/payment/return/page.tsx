"use client";
import { Navbar } from '@/components/Navbar';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense } from 'react';

export const dynamic = 'force-dynamic';

export default function PaymentReturnPage() {
  return (
    <main className="min-h-screen">
      <Navbar />
      <div className="container mx-auto p-4">
        <Suspense fallback={<div className="alert">Confirming your payment...</div>}>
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
  const sessionId = params.get('session_id') || '';
  const [state, setState] = React.useState<'pending'|'ok'|'err'>('pending');
  const [message, setMessage] = React.useState<string>('Confirming your payment...');

  React.useEffect(() => {
    async function run() {
      try {
        const userId = (typeof window !== 'undefined' && (localStorage.getItem('userId') || 'user')) || 'user';
        if (!orderId) throw new Error('Missing orderId');
        const res = await fetch('/api/orchestrator/webhook/payment-success', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId,
            paymentId: sessionId || 'pm_demo_123',
            userId,
            totalAmount: 0,
            status: 'succeeded',
          }),
        });
        if (!res.ok) {
          const t = await res.text();
          throw new Error(`Webhook failed (${res.status}): ${t}`);
        }
        setState('ok');
        setMessage('Payment confirmed. Redirecting to your order...');
        setTimeout(() => router.push(`/order/${encodeURIComponent(orderId)}`), 600);
      } catch (e: any) {
        setState('err');
        setMessage(e?.message || 'Failed to confirm payment');
      }
    }
    run();
  }, [orderId, sessionId, router]);

  return (
    <div className="max-w-xl mx-auto">
      <div className={`alert ${state==='err' ? 'alert-error' : 'alert-info'}`}>
        <span>{message}</span>
      </div>
    </div>
  );
}
