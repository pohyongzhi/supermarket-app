import { InventoryItem, CartItem } from './types';

// Simulated network delay
const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

let inventory: InventoryItem[] = [
	{ itemId: 'A1', itemName: 'Product A', price: 9.99, quantity: 10, imageUrl: 'https://via.placeholder.com/150' },
	{ itemId: 'B2', itemName: 'Product B', price: 19.99, quantity: 0, imageUrl: 'https://via.placeholder.com/150' }
];

let cart: CartItem[] = [
	{ itemId: 'A1', itemName: 'Product A', price: 9.99, quantity: 2, imageUrl: 'https://via.placeholder.com/150' }
];

export async function fetchInventory(): Promise<InventoryItem[]> {
	await delay(300);
	return JSON.parse(JSON.stringify(inventory));
}

export async function fetchCart(): Promise<CartItem[]> {
	await delay(200);
	return JSON.parse(JSON.stringify(cart));
}

export async function addToCart(itemId: string, quantity: number): Promise<CartItem[]> {
	await delay(200);
	const item = inventory.find((i) => i.itemId === itemId);
	if (!item) throw new Error('Item not found');
	const existing = cart.find((c) => c.itemId === itemId);
	if (existing) existing.quantity += quantity;
	else cart.push({ itemId: item.itemId, itemName: item.itemName, price: item.price, quantity, imageUrl: item.imageUrl });
	return JSON.parse(JSON.stringify(cart));
}

export async function updateCartItem(itemId: string, quantity: number): Promise<CartItem[]> {
	await delay(150);
	cart = cart
		.map((c) => (c.itemId === itemId ? { ...c, quantity } : c))
		.filter((c) => c.quantity > 0);
	return JSON.parse(JSON.stringify(cart));
}

export async function removeCartItem(itemId: string): Promise<CartItem[]> {
	await delay(150);
	cart = cart.filter((c) => c.itemId !== itemId);
	return JSON.parse(JSON.stringify(cart));
}

export async function checkoutCart(): Promise<{ success: boolean; orderId: string }> {
	await delay(500);
	const total = cart.reduce((sum, c) => sum + c.price * c.quantity, 0);
	if (total <= 0) throw new Error('Cart is empty');
	const orderId = 'ORD-' + Math.random().toString(36).slice(2, 8).toUpperCase();
	cart = [];
	return { success: true, orderId };
}

// Admin ops
export async function adminCreateProduct(newItem: Omit<InventoryItem, 'itemId'> & { itemId?: string }): Promise<InventoryItem> {
	await delay(200);
	const itemId = newItem.itemId ?? Math.random().toString(36).slice(2, 6).toUpperCase();
	const created: InventoryItem = { ...newItem, itemId } as InventoryItem;
	inventory.push(created);
	return JSON.parse(JSON.stringify(created));
}

export async function adminUpdateQuantity(itemId: string, quantity: number): Promise<InventoryItem> {
	await delay(200);
	const idx = inventory.findIndex((i) => i.itemId === itemId);
	if (idx === -1) throw new Error('Item not found');
	inventory[idx] = { ...inventory[idx], quantity };
	return JSON.parse(JSON.stringify(inventory[idx]));
}

export async function adminDeleteProduct(itemId: string): Promise<void> {
	await delay(200);
	inventory = inventory.filter((i) => i.itemId !== itemId);
}


