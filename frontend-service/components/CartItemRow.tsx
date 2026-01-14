'use client';
import Image from 'next/image';
import { QuantitySelector } from './QuantitySelector';
import { publicImageUrl } from '@/lib/img';
import { useCart } from '@/lib/cart-context';
import React from 'react';

export function CartItemRow({ itemId, itemName, price, quantity, imageUrl }: { itemId: string; itemName: string; price: number; quantity: number; imageUrl: string; }) {
    const { update, remove } = useCart();
    const [confirmOpen, setConfirmOpen] = React.useState(false);
    return (
        <tr>
			<td>
				<div className="flex items-center gap-3">
					<div className="avatar">
						<div className="mask mask-squircle w-12 h-12 relative">
							<Image src={publicImageUrl(imageUrl) || '/next.svg'} alt={itemName} fill className="object-cover" />
						</div>
					</div>
					<div>
						<div className="font-bold">{itemName}</div>
						<div className="text-sm opacity-50">${price.toFixed(2)}</div>
					</div>
				</div>
			</td>
			<td>
				<QuantitySelector value={quantity} min={0} onChange={(v) => (v === 0 ? remove(itemId) : update(itemId, v))} />
			</td>
			<td>${(price * quantity).toFixed(2)}</td>
            <td>
                <button className="btn btn-ghost btn-xs" onClick={() => setConfirmOpen(true)}>Remove</button>
                <input type="checkbox" className="modal-toggle" checked={confirmOpen} onChange={() => setConfirmOpen(!confirmOpen)} />
                <div className="modal">
                    <div className="modal-box">
                        <h3 className="font-bold text-lg">Remove item</h3>
                        <p className="py-2">Remove "{itemName}" from your cart?</p>
                        <div className="modal-action">
                            <button className="btn" onClick={() => setConfirmOpen(false)}>Cancel</button>
                            <button className="btn btn-error" onClick={() => { remove(itemId); setConfirmOpen(false); }}>Remove</button>
                        </div>
                    </div>
                </div>
            </td>
        </tr>
    );
}


