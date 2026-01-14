"use client";
import { Navbar } from '@/components/Navbar';
import { CheckoutSummary } from '@/components/CheckoutSummary';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { checkout as orchestratorCheckout } from '@/lib/api/orchestrator';
import { useAuth } from '@/lib/auth-context';
import React from 'react';
import { useCart } from '@/lib/cart-context';

export default function CheckoutPage() {
    return (
        <main className="min-h-screen">
            <Navbar />
            <div className="max-w-7xl mx-auto p-4">
                <CheckoutContent />
            </div>
        </main>
    );
}

function CheckoutContent() {
    const router = useRouter();
    const qc = useQueryClient();
    const { user, role } = useAuth();
    const userId = user?.userId || (typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '');
    const { cart, subtotal } = useCart();
    const [locked, setLocked] = React.useState(false);
    const [summaryCart, setSummaryCart] = React.useState<typeof cart>([]);
    const [summarySubtotal, setSummarySubtotal] = React.useState<number>(0);

    // Mock shipping address + method
    const [addr, setAddr] = React.useState({
        name: '',
        line1: '',
        line2: '',
        city: '',
        postal: '',
        country: 'SG'
    });
    const [method, setMethod] = React.useState<'standard' | 'express' | 'pickup'>('standard');
    const shippingCost = method === 'standard' ? 5 : method === 'express' ? 15 : 0;

    const { mutateAsync, isPending, isError, error } = useMutation({
        mutationFn: async () => {
            if (!userId && role !== 'admin') throw new Error('No userId available for checkout');
            // For now, we do not send address/method to backend; purely UI-level mock.
            return orchestratorCheckout(userId || 'admin');
        },
        onSuccess: async (res) => {
            try {
                if (res?.stripeCheckoutUrl) {
                    // Redirect immediately to avoid empty summary flash
                    window.location.assign(res.stripeCheckoutUrl);
                }
                if (userId) await qc.invalidateQueries({ queryKey: ['cart', userId] });
            } catch {}
            // Persist orderId so we can reference it after redirection
            if (res?.orderId) {
                try { localStorage.setItem('lastOrderId', res.orderId); } catch {}
            }
            if (!res?.stripeCheckoutUrl) {
                router.push('/order');
            }
        }
    });

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
            <div className="lg:col-span-2 space-y-6">
                <div className="mb-1">
                    <nav className="text-sm breadcrumbs"><ul><li><Link href="/home">Home</Link></li><li><Link href="/cart">Cart</Link></li><li>Checkout</li></ul></nav>
                </div>
                <h1 className="text-3xl font-bold">Checkout</h1>
                <ul className="steps steps-horizontal w-full">
                    <li className="step step-primary">Review Cart</li>
                    <li className="step step-primary">Shipping</li>
                    <li className="step">Payment</li>
                </ul>
                <section className="space-y-4">
                    <h2 className="text-lg font-semibold">Shipping Details</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input className="input input-bordered w-full" placeholder="Full Name" value={addr.name} onChange={(e) => setAddr({ ...addr, name: e.target.value })} />
                        <input className="input input-bordered w-full" placeholder="Address Line 1" value={addr.line1} onChange={(e) => setAddr({ ...addr, line1: e.target.value })} />
                        <input className="input input-bordered w-full" placeholder="Address Line 2 (optional)" value={addr.line2} onChange={(e) => setAddr({ ...addr, line2: e.target.value })} />
                        <input className="input input-bordered w-full" placeholder="City" value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} />
                        <input className="input input-bordered w-full" placeholder="Postal Code" value={addr.postal} onChange={(e) => setAddr({ ...addr, postal: e.target.value })} />
                        <input className="input input-bordered w-full" placeholder="Country" value={addr.country} onChange={(e) => setAddr({ ...addr, country: e.target.value })} />
                    </div>

                    <div className="mt-4">
                        <div className="font-semibold mb-2">Shipping Method</div>
                        <div className="join join-vertical md:join-horizontal">
                            <button className={`btn join-item ${method==='standard' ? 'btn-active' : ''}`} onClick={() => setMethod('standard')}>Standard (SGD 5)</button>
                            <button className={`btn join-item ${method==='express' ? 'btn-active' : ''}`} onClick={() => setMethod('express')}>Express (SGD 15)</button>
                            <button className={`btn join-item ${method==='pickup' ? 'btn-active' : ''}`} onClick={() => setMethod('pickup')}>Store Pickup (Free)</button>
                        </div>
                    </div>

                    <button
                        className="btn btn-primary w-60"
                        onClick={() => {
                            // Freeze summary with a snapshot to avoid flicker on redirect
                            setSummaryCart(cart);
                            setSummarySubtotal(subtotal);
                            setLocked(true);
                            mutateAsync();
                        }}
                        disabled={isPending}
                    >
                        {isPending ? 'Placing your Order...' : 'Place Order'}
                    </button>
                    {isError && <div className="alert alert-error"><span>{(error as Error).message}</span></div>}
                </section>
            </div>
            <div className="lg:sticky lg:top-24 h-fit">
                <CheckoutSummary
                    shippingCost={shippingCost}
                    cartOverride={locked ? summaryCart : undefined}
                    subtotalOverride={locked ? summarySubtotal : undefined}
                />
            </div>
        </div>
    );
}


