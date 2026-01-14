'use client';
import Image from 'next/image';
import React, { useState } from 'react';
import type { InventoryItem } from '@/lib/types';
import { publicImageUrl } from '@/lib/img';
import { QuantitySelector } from './QuantitySelector';
import { useCart } from '@/lib/cart-context';
import { useMutation } from '@tanstack/react-query';
import { requestRestockNotification } from '@/lib/api/notification';
import { DEFAULT_NOTIFY_EMAIL } from '@/lib/config';
import { useAuth } from '@/lib/auth-context';
import { notify } from '@/lib/notice';

type Props = { item: InventoryItem };

export function ProductCard({ item }: Props) {
	const { add, cart } = useCart();
	const { user } = useAuth();
	const [qty, setQty] = useState(1);
	// Prefer provided image, but fall back to a local placeholder when fetch fails
    const [imgSrc, setImgSrc] = useState<string>(publicImageUrl(item.imageUrl) || '/next.svg');
    const inCart = cart.find((i) => String(i.itemId) === String(item.itemId))?.quantity ?? 0;
    const totalAvailable = item.quantity ?? 0;
    const remain = Math.max(0, totalAvailable - inCart);
    const trulyOutOfStock = totalAvailable <= 0;

	const email = user?.email || DEFAULT_NOTIFY_EMAIL;
    const notifyMutation = useMutation({
        mutationFn: () => requestRestockNotification(email, String(item.itemId)),
        onSuccess: () => notify(`We will notify ${email}`, 'success'),
        onError: () => notify('Failed to subscribe for notification', 'error'),
    });

    return (
        <div className="card bg-base-100 shadow-md hover:shadow-xl border border-base-200 hover:border-base-300 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.01]">
            <figure className="aspect-square relative rounded-xl overflow-hidden">
                <Image
                    unoptimized
                    src={imgSrc}
                    alt={item.itemName}
                    fill
                    className="object-cover"
                    onError={() => setImgSrc('/next.svg')}
                />
					{trulyOutOfStock && (
						<div className="absolute inset-0 bg-black/30 flex items-end">
							<span className="m-3 badge badge-neutral">Out Of Stock</span>
						</div>
					)}
			</figure>
            <div className="card-body">
                <h2 className="card-title leading-tight line-clamp-2 min-h-[3.2rem]">{item.itemName}</h2>
                <p className="text-sm opacity-70">${item.price.toFixed(2)}</p>
                <div className="card-actions justify-between items-center mt-2">
                    <QuantitySelector
                      value={trulyOutOfStock ? 0 : qty}
                      max={remain}
                      onChange={(newQty) => {
                        if (!trulyOutOfStock) setQty(newQty);
                      }}
                    />
                    {trulyOutOfStock ? (
                        <button
                            className={`btn btn-sm ${notifyMutation.isSuccess ? 'btn-success' : 'btn-outline'}`}
                            disabled={notifyMutation.isPending || notifyMutation.isSuccess}
                            onClick={() => notifyMutation.mutate()}
                        >
                            {notifyMutation.isPending ? 'Requesting…' : notifyMutation.isSuccess ? 'We will notify you' : 'Notify me'}
                        </button>
                    ) : (
                    <button className={`btn btn-sm ${remain <= 0 ? 'btn-disabled' : 'btn-primary'}`} onClick={() => { add(item.itemId, Math.min(qty, remain)); notify('Item added to cart', 'success'); }} disabled={remain <= 0}>
                        {remain <= 0 ? 'Max reached' : 'Add to Cart'}
                    </button>
                )}
            </div>
            {notifyMutation.isError && (
                <div className="mt-2 text-error text-sm">Failed to request notification.</div>
            )}
        </div>
        </div>
    );
}


