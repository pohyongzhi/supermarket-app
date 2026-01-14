'use client';
import { useCart } from '@/lib/cart-context';
import Image from 'next/image';
import { publicImageUrl } from '@/lib/img';
import type { CartItem } from '@/lib/types';

export function CheckoutSummary({ shippingCost, cartOverride, subtotalOverride }: { shippingCost?: number; cartOverride?: CartItem[]; subtotalOverride?: number }) {
	const { cart: ctxCart, subtotal: ctxSubtotal } = useCart();
	const cart = cartOverride ?? ctxCart;
	const subtotal = subtotalOverride ?? ctxSubtotal;
	const shipping = shippingCost != null ? shippingCost : (subtotal > 0 ? 5 : 0);
	const total = subtotal + shipping;
	return (
		<div className="card bg-base-100 shadow">
			<div className="card-body">
				<h2 className="card-title">Order Summary</h2>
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
							{cart.map((i) => (
								<tr key={i.itemId}>
									<td>
										<div className="flex items-center gap-3">
											<div className="avatar">
												<div className="w-12 h-12 rounded">
												<Image src={publicImageUrl(i.imageUrl) || '/next.svg'} alt={i.itemName} width={48} height={48} unoptimized />
												</div>
											</div>
											<div>
												<div className="font-medium">{i.itemName}</div>
											</div>
										</div>
									</td>
									<td>{i.quantity}</td>
									<td>${i.price.toFixed(2)}</td>
									<td>${(i.price * i.quantity).toFixed(2)}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
				<div className="divider" />
				<div className="flex justify-between"><span>Subtotal</span><span>${subtotal.toFixed(2)}</span></div>
				<div className="flex justify-between"><span>Shipping</span><span>${shipping.toFixed(2)}</span></div>
				<div className="flex justify-between font-bold"><span>Total</span><span>${total.toFixed(2)}</span></div>
			</div>
		</div>
	);
}
