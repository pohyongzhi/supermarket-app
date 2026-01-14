"use client";
import { Navbar } from '@/components/Navbar';
import { CartItemRow } from '@/components/CartItemRow';
import { useCart } from '@/lib/cart-context';
import Link from 'next/link';

export default function CartPage() {
    return (
        <main className="min-h-screen">
            <Navbar />
            <div className="max-w-7xl mx-auto p-4">
                <CartContent />
            </div>
        </main>
    );
}

function CartContent() {
	const { cart, subtotal, isLoading, isError, errorMsg } = useCart();
    if (isLoading) return (
        <div className="space-y-4">
            <div className="skeleton h-6 w-40" />
            <div className="skeleton h-32 w-full" />
        </div>
    );
	if (isError) return <div className="alert alert-error"><span>{errorMsg}</span></div>;

	const Header = (
		<div className="mb-4">
			<nav className="text-sm breadcrumbs"><ul><li><Link href="/home">Home</Link></li><li>Cart</li></ul></nav>
		</div>
	);

	if (!cart || cart.length === 0) {
		return (
			<>
				{Header}
				<div className="max-w-lg mx-auto">
					<div className="card bg-base-100 shadow">
						<div className="card-body items-center text-center">
							<h2 className="card-title">Your cart is empty</h2>
							<p className="opacity-70">Browse products and add items to your cart.</p>
							<Link href="/home" className="btn btn-primary">Shop now</Link>
						</div>
					</div>
				</div>
			</>
		);
	}

    return (
        <>
            {Header}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
                <div className="overflow-x-auto">
                    <table className="table">
						<thead>
							<tr>
								<th>Product</th>
								<th>Qty</th>
								<th>Total</th>
								<th></th>
							</tr>
						</thead>
						<tbody>
							{cart.map((i) => (
								<CartItemRow key={i.itemId} {...i} />
							))}
						</tbody>
					</table>
				</div>
            </div>
            <div className="space-y-3 lg:sticky lg:top-24 h-fit">
                <div className="card bg-base-100 shadow">
                    <div className="card-body">
                        <div className="flex justify-between"><span>Subtotal</span><span>${subtotal.toFixed(2)}</span></div>
                        <Link href="/checkout" className="btn btn-primary w-full">Proceed to Checkout</Link>
                    </div>
                </div>
            </div>
            </div>
        </>
    );
}


